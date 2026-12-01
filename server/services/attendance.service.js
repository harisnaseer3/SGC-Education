const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const Class = require('../models/Class');
const Section = require('../models/Section');
const Institution = require('../models/Institution');
const { ApiError } = require('../middleware/error.middleware');
const { getInstitutionId, extractInstitutionId } = require('../utils/userUtils');

const VALID_STATUSES = ['present', 'absent', 'late', 'leave', 'half_day'];

/**
 * Normalize and validate YYYY-MM-DD date string
 */
const normalizeDateKey = (dateInput) => {
  if (!dateInput) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(dateInput).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new ApiError(400, 'Invalid date format. Expected YYYY-MM-DD.');
  }
  const parsed = new Date(`${str}T00:00:00.000Z`);
  if (isNaN(parsed.getTime())) {
    throw new ApiError(400, 'Invalid calendar date.');
  }
  return str;
};

/**
 * Normalize and validate YYYY-MM month string
 */
const normalizeMonthKey = (monthInput) => {
  if (!monthInput) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const str = String(monthInput).trim().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(str)) {
    throw new ApiError(400, 'Invalid month format. Expected YYYY-MM.');
  }
  const [y, m] = str.split('-').map(Number);
  if (m < 1 || m > 12 || y < 2000 || y > 2100) {
    throw new ApiError(400, 'Invalid month value.');
  }
  return str;
};

/**
 * Sort students naturally by rollNumber (numeric first), then by name
 */
const sortStudents = (students) => {
  return [...students].sort((a, b) => {
    const rA = parseInt(a.rollNumber, 10);
    const rB = parseInt(b.rollNumber, 10);
    if (!isNaN(rA) && !isNaN(rB) && rA !== rB) return rA - rB;
    const rawA = String(a.rollNumber || '');
    const rawB = String(b.rollNumber || '');
    if (rawA !== rawB) return rawA.localeCompare(rawB);
    const nameA = String(a.personalDetails?.name || '');
    const nameB = String(b.personalDetails?.name || '');
    return nameA.localeCompare(nameB);
  });
};

class AttendanceService {
  /**
   * Resolve institution ID respecting role-based scoping
   */
  async resolveInstitutionId(requestedInstitution, currentUser) {
    if (currentUser.role === 'super_admin') {
      const instId = extractInstitutionId(requestedInstitution);
      if (!instId) {
        throw new ApiError(400, 'Please select an institution.');
      }
      if (!mongoose.Types.ObjectId.isValid(instId)) {
        throw new ApiError(400, 'Invalid institution ID.');
      }
      return new mongoose.Types.ObjectId(instId);
    }

    if (currentUser.role === 'organization_admin') {
      const orgId = currentUser.organization?._id || currentUser.organization;
      if (!orgId) {
        throw new ApiError(403, 'Organization is not assigned to your account.');
      }
      const orgInstitutions = await Institution.find({ organization: orgId }).select('_id').lean();
      const allowedIds = orgInstitutions.map(i => i._id.toString());
      const instId = extractInstitutionId(requestedInstitution);
      if (instId) {
        if (!allowedIds.includes(instId.toString())) {
          throw new ApiError(403, 'Access denied to the requested campus.');
        }
        return new mongoose.Types.ObjectId(instId);
      }
      if (allowedIds.length === 0) {
        throw new ApiError(404, 'No campuses found under your organization.');
      }
      return orgInstitutions[0]._id;
    }

    const userInstId = getInstitutionId(currentUser);
    if (!userInstId) {
      throw new ApiError(403, 'No institution associated with your account.');
    }
    return new mongoose.Types.ObjectId(userInstId);
  }

  /**
   * Build student filter for class & optional section
   */
  buildStudentFilter(institutionId, classId, sectionId) {
    const query = {
      institution: institutionId,
      status: 'enrolled',
      isActive: { $ne: false }
    };

    if (classId && classId !== 'all') {
      if (!mongoose.Types.ObjectId.isValid(classId)) {
        throw new ApiError(400, 'Invalid class ID.');
      }
      query.class = new mongoose.Types.ObjectId(classId);
    }

    if (sectionId && sectionId !== 'all') {
      if (sectionId === 'unassigned') {
        query.$or = [{ section: null }, { section: { $exists: false } }];
      } else {
        if (!mongoose.Types.ObjectId.isValid(sectionId)) {
          throw new ApiError(400, 'Invalid section ID.');
        }
        query.section = new mongoose.Types.ObjectId(sectionId);
      }
    }

    return query;
  }

  /**
   * Get available campuses (for super_admin / org_admin), classes, and sections
   */
  async getFilterOptions(filters = {}, currentUser) {
    let institutions = [];
    if (currentUser.role === 'super_admin') {
      institutions = await Institution.find({ isActive: { $ne: false } })
        .select('_id name code type')
        .sort({ name: 1 })
        .lean();
    } else if (currentUser.role === 'organization_admin') {
      const orgId = currentUser.organization?._id || currentUser.organization;
      institutions = await Institution.find({ organization: orgId, isActive: { $ne: false } })
        .select('_id name code type')
        .sort({ name: 1 })
        .lean();
    } else {
      const userInstId = getInstitutionId(currentUser);
      if (userInstId) {
        institutions = await Institution.find({ _id: userInstId })
          .select('_id name code type')
          .lean();
      }
    }

    let resolvedInstId = null;
    if (filters.institution) {
      resolvedInstId = await this.resolveInstitutionId(filters.institution, currentUser);
    } else if (institutions.length > 0 && currentUser.role !== 'super_admin') {
      resolvedInstId = await this.resolveInstitutionId(null, currentUser);
    }

    let classes = [];
    let sections = [];
    if (resolvedInstId) {
      [classes, sections] = await Promise.all([
        Class.find({ institution: resolvedInstId, isActive: { $ne: false } })
          .select('_id name code level academicYear')
          .sort({ level: 1, name: 1 })
          .lean(),
        Section.find({ institution: resolvedInstId, isActive: { $ne: false } })
          .select('_id name code class academicYear')
          .sort({ name: 1 })
          .lean()
      ]);
    }

    return {
      institutions,
      selectedInstitutionId: resolvedInstId ? resolvedInstId.toString() : null,
      classes,
      sections
    };
  }

  /**
   * Get daily attendance sheet for a class & section on a specific date
   */
  async getAttendanceSheet(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const { classId, sectionId } = filters;

    if (!classId || classId === 'all') {
      throw new ApiError(400, 'Please select a class.');
    }

    const dateKey = normalizeDateKey(filters.date);
    const studentQuery = this.buildStudentFilter(institutionId, classId, sectionId);

    const students = await Student.find(studentQuery)
      .select('_id enrollmentNumber applicationNumber rollNumber academicYear class section personalDetails.name personalDetails.gender guardianInfo.fatherName contactDetails.phone')
      .populate('class', 'name code')
      .populate('section', 'name code')
      .lean();

    const sortedStudents = sortStudents(students);
    const studentIds = sortedStudents.map(s => s._id);

    const existingRecords = studentIds.length > 0
      ? await Attendance.find({
          institution: institutionId,
          student: { $in: studentIds },
          dateKey
        })
          .populate('markedBy', 'name email')
          .populate('updatedBy', 'name email')
          .lean()
      : [];

    const recordMap = new Map();
    let markedAt = null;
    let markedByUser = null;

    existingRecords.forEach(rec => {
      recordMap.set(rec.student.toString(), rec);
      if (!markedAt || (rec.updatedAt && rec.updatedAt > markedAt)) {
        markedAt = rec.updatedAt || rec.createdAt;
        markedByUser = rec.updatedBy || rec.markedBy || null;
      }
    });

    const summary = {
      total: sortedStudents.length,
      marked: 0,
      unmarked: 0,
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      half_day: 0
    };

    const rows = sortedStudents.map(s => {
      const existing = recordMap.get(s._id.toString());
      if (existing) {
        summary.marked++;
        if (summary[existing.status] !== undefined) {
          summary[existing.status]++;
        }
      } else {
        summary.unmarked++;
      }

      return {
        studentId: s._id,
        rollNumber: s.rollNumber || '',
        enrollmentNumber: s.enrollmentNumber || '',
        applicationNumber: s.applicationNumber || '',
        studentName: s.personalDetails?.name || 'Unnamed',
        fatherName: s.guardianInfo?.fatherName || '',
        phone: s.contactDetails?.phone || '',
        className: s.class?.name || '',
        sectionName: s.section?.name || '',
        sectionId: s.section?._id || null,
        academicYear: s.academicYear || '',
        status: existing ? existing.status : null,
        remarks: existing ? (existing.remarks || '') : '',
        isMarked: Boolean(existing)
      };
    });

    return {
      dateKey,
      isMarked: existingRecords.length > 0,
      markedAt,
      markedBy: markedByUser ? { _id: markedByUser._id, name: markedByUser.name, email: markedByUser.email } : null,
      summary,
      rows
    };
  }

  /**
   * Bulk mark / update attendance for a class/section/date
   */
  async markBulkAttendance(payload = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(payload.institution, currentUser);
    const { classId, sectionId, records } = payload;

    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
      throw new ApiError(400, 'Please provide a valid class ID.');
    }

    if (!Array.isArray(records) || records.length === 0) {
      throw new ApiError(400, 'Please provide at least one student attendance record.');
    }

    const dateKey = normalizeDateKey(payload.date);
    const dateObj = new Date(`${dateKey}T00:00:00.000Z`);
    const userId = currentUser._id || currentUser.id;

    // Verify students belong to this institution & class
    const studentIds = records
      .map(r => r.studentId)
      .filter(id => id && mongoose.Types.ObjectId.isValid(id));

    if (studentIds.length === 0) {
      throw new ApiError(400, 'No valid student IDs provided.');
    }

    const validStudents = await Student.find({
      _id: { $in: studentIds },
      institution: institutionId,
      isActive: { $ne: false }
    })
      .select('_id class section academicYear')
      .lean();

    const studentMap = new Map();
    validStudents.forEach(s => studentMap.set(s._id.toString(), s));

    const ops = [];
    const now = new Date();
    const resolvedSectionId = sectionId && sectionId !== 'all' && sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(sectionId)
      ? new mongoose.Types.ObjectId(sectionId)
      : null;

    for (const rec of records) {
      const sDoc = studentMap.get(String(rec.studentId));
      if (!sDoc) continue;

      const status = String(rec.status || '').toLowerCase();
      if (!VALID_STATUSES.includes(status)) {
        throw new ApiError(400, `Invalid attendance status "${rec.status}". Must be one of: ${VALID_STATUSES.join(', ')}.`);
      }

      const remarks = rec.remarks ? String(rec.remarks).trim().slice(0, 300) : '';

      ops.push({
        updateOne: {
          filter: {
            institution: institutionId,
            student: sDoc._id,
            dateKey
          },
          update: {
            $set: {
              class: sDoc.class || new mongoose.Types.ObjectId(classId),
              section: sDoc.section || resolvedSectionId,
              academicYear: sDoc.academicYear || '',
              date: dateObj,
              status,
              remarks,
              updatedBy: userId,
              updatedAt: now
            },
            $setOnInsert: {
              markedBy: userId,
              createdAt: now
            }
          },
          upsert: true
        }
      });
    }

    if (ops.length === 0) {
      throw new ApiError(400, 'No valid students matched in this campus.');
    }

    await Attendance.bulkWrite(ops, { ordered: false });

    return this.getAttendanceSheet(
      { institution: institutionId, classId, sectionId, date: dateKey },
      currentUser
    );
  }

  /**
   * Clear attendance sheet for a class/section on a specific date
   */
  async deleteAttendanceSheet(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const { classId, sectionId } = filters;

    if (!classId || classId === 'all') {
      throw new ApiError(400, 'Please select a class.');
    }

    const dateKey = normalizeDateKey(filters.date);
    const studentQuery = this.buildStudentFilter(institutionId, classId, sectionId);
    const students = await Student.find(studentQuery).select('_id').lean();
    const studentIds = students.map(s => s._id);

    if (studentIds.length === 0) {
      return { deletedCount: 0, dateKey };
    }

    const result = await Attendance.deleteMany({
      institution: institutionId,
      student: { $in: studentIds },
      dateKey
    });

    return {
      deletedCount: result.deletedCount || 0,
      dateKey
    };
  }

  /**
   * Monthly attendance register matrix & low-attendance metrics
   */
  async getMonthlyRegister(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const monthKey = normalizeMonthKey(filters.month);
    const { classId, sectionId } = filters;
    const threshold = Number(filters.threshold) > 0 ? Number(filters.threshold) : 75;

    const [yearNum, monthNum] = monthKey.split('-').map(Number);
    const daysCount = new Date(yearNum, monthNum, 0).getDate();
    const startKey = `${monthKey}-01`;
    const endKey = `${monthKey}-${String(daysCount).padStart(2, '0')}`;

    const days = [];
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let d = 1; d <= daysCount; d++) {
      const dateKey = `${monthKey}-${String(d).padStart(2, '0')}`;
      const dayOfWeek = new Date(yearNum, monthNum - 1, d).getDay();
      days.push({
        day: d,
        dateKey,
        weekday: weekdayNames[dayOfWeek],
        isSunday: dayOfWeek === 0
      });
    }

    const studentQuery = this.buildStudentFilter(institutionId, classId, sectionId);
    const students = await Student.find(studentQuery)
      .select('_id rollNumber enrollmentNumber applicationNumber class section personalDetails.name guardianInfo.fatherName contactDetails.phone')
      .populate('class', 'name code')
      .populate('section', 'name code')
      .lean();

    const sortedStudents = sortStudents(students);
    const studentIds = sortedStudents.map(s => s._id);

    const records = studentIds.length > 0
      ? await Attendance.find({
          institution: institutionId,
          student: { $in: studentIds },
          dateKey: { $gte: startKey, $lte: endKey }
        })
          .select('student dateKey status remarks')
          .lean()
      : [];

    const recByStudent = new Map();
    const markedDatesSet = new Set();

    records.forEach(r => {
      const sId = r.student.toString();
      if (!recByStudent.has(sId)) recByStudent.set(sId, {});
      recByStudent.get(sId)[r.dateKey] = r.status;
      markedDatesSet.add(r.dateKey);
    });

    const studentRows = sortedStudents.map(s => {
      const daily = recByStudent.get(s._id.toString()) || {};
      let present = 0;
      let absent = 0;
      let late = 0;
      let leave = 0;
      let halfDay = 0;

      Object.values(daily).forEach(st => {
        if (st === 'present') present++;
        else if (st === 'absent') absent++;
        else if (st === 'late') late++;
        else if (st === 'leave') leave++;
        else if (st === 'half_day') halfDay++;
      });

      const markedDays = present + absent + late + leave + halfDay;
      // Late counts as attended; half_day counts as 0.5 attended
      const effectivePresent = present + late + (halfDay * 0.5);
      const percentage = markedDays > 0
        ? Math.round((effectivePresent / markedDays) * 1000) / 10
        : null;

      return {
        studentId: s._id,
        rollNumber: s.rollNumber || '',
        enrollmentNumber: s.enrollmentNumber || '',
        studentName: s.personalDetails?.name || 'Unnamed',
        fatherName: s.guardianInfo?.fatherName || '',
        phone: s.contactDetails?.phone || '',
        className: s.class?.name || '',
        sectionName: s.section?.name || '',
        daily,
        summary: {
          present,
          absent,
          late,
          leave,
          half_day: halfDay,
          markedDays,
          percentage
        }
      };
    });

    const lowAttendanceStudents = studentRows
      .filter(r => r.summary.percentage !== null && r.summary.percentage < threshold)
      .sort((a, b) => a.summary.percentage - b.summary.percentage);

    const markedStudentsWithPct = studentRows.filter(r => r.summary.percentage !== null);
    const averagePercentage = markedStudentsWithPct.length > 0
      ? Math.round(
          (markedStudentsWithPct.reduce((sum, r) => sum + r.summary.percentage, 0) / markedStudentsWithPct.length) * 10
        ) / 10
      : 0;

    return {
      monthKey,
      days,
      workingDaysCount: markedDatesSet.size,
      threshold,
      summary: {
        totalStudents: studentRows.length,
        workingDays: markedDatesSet.size,
        averagePercentage,
        lowAttendanceCount: lowAttendanceStudents.length
      },
      students: studentRows,
      lowAttendanceStudents
    };
  }

  /**
   * Campus-wide daily attendance overview across all classes & sections
   */
  async getDailyOverview(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const dateKey = normalizeDateKey(filters.date);

    const [classes, sections, studentCounts, attendanceCounts] = await Promise.all([
      Class.find({ institution: institutionId, isActive: { $ne: false } })
        .select('_id name code level')
        .sort({ level: 1, name: 1 })
        .lean(),
      Section.find({ institution: institutionId, isActive: { $ne: false } })
        .select('_id name code class')
        .sort({ name: 1 })
        .lean(),
      Student.aggregate([
        {
          $match: {
            institution: institutionId,
            status: 'enrolled',
            isActive: { $ne: false }
          }
        },
        {
          $group: {
            _id: { class: '$class', section: '$section' },
            count: { $sum: 1 }
          }
        }
      ]),
      Attendance.aggregate([
        {
          $match: {
            institution: institutionId,
            dateKey
          }
        },
        {
          $group: {
            _id: { class: '$class', section: '$section', status: '$status' },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const studentMap = new Map();
    studentCounts.forEach(item => {
      const cId = item._id?.class ? item._id.class.toString() : 'none';
      const sId = item._id?.section ? item._id.section.toString() : 'unassigned';
      studentMap.set(`${cId}_${sId}`, item.count);
    });

    const attMap = new Map();
    attendanceCounts.forEach(item => {
      const cId = item._id?.class ? item._id.class.toString() : 'none';
      const sId = item._id?.section ? item._id.section.toString() : 'unassigned';
      const key = `${cId}_${sId}`;
      if (!attMap.has(key)) {
        attMap.set(key, { present: 0, absent: 0, late: 0, leave: 0, half_day: 0, marked: 0 });
      }
      const bucket = attMap.get(key);
      const st = item._id?.status;
      if (bucket[st] !== undefined) bucket[st] += item.count;
      bucket.marked += item.count;
    });

    const sectionsByClass = new Map();
    sections.forEach(sec => {
      const cId = sec.class?.toString();
      if (!cId) return;
      if (!sectionsByClass.has(cId)) sectionsByClass.set(cId, []);
      sectionsByClass.get(cId).push(sec);
    });

    const rows = [];
    const totals = {
      totalClasses: 0,
      markedClasses: 0,
      pendingClasses: 0,
      totalStudents: 0,
      markedStudents: 0,
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      half_day: 0
    };

    const pushRow = (cls, secObj) => {
      const cId = cls._id.toString();
      const sId = secObj ? secObj._id.toString() : 'unassigned';
      const key = `${cId}_${sId}`;
      const totalStudents = studentMap.get(key) || 0;
      const att = attMap.get(key) || { present: 0, absent: 0, late: 0, leave: 0, half_day: 0, marked: 0 };

      // Skip unassigned row if there are 0 students in unassigned and class already has sections
      if (!secObj && totalStudents === 0 && (sectionsByClass.get(cId)?.length || 0) > 0) {
        return;
      }

      const isMarked = att.marked > 0;
      const presentPct = att.marked > 0
        ? Math.round(((att.present + att.late + att.half_day * 0.5) / att.marked) * 1000) / 10
        : 0;

      rows.push({
        classId: cls._id,
        className: cls.name,
        classCode: cls.code,
        sectionId: secObj ? secObj._id : 'unassigned',
        sectionName: secObj ? secObj.name : 'Unassigned',
        totalStudents,
        marked: att.marked,
        unmarked: Math.max(0, totalStudents - att.marked),
        present: att.present,
        absent: att.absent,
        late: att.late,
        leave: att.leave,
        half_day: att.half_day,
        isMarked,
        presentPercentage: presentPct
      });

      if (totalStudents > 0 || isMarked) {
        totals.totalClasses++;
        if (isMarked) totals.markedClasses++;
        else totals.pendingClasses++;
      }
      totals.totalStudents += totalStudents;
      totals.markedStudents += att.marked;
      totals.present += att.present;
      totals.absent += att.absent;
      totals.late += att.late;
      totals.leave += att.leave;
      totals.half_day += att.half_day;
    };

    classes.forEach(cls => {
      const classSections = sectionsByClass.get(cls._id.toString()) || [];
      classSections.forEach(sec => pushRow(cls, sec));
      pushRow(cls, null);
    });

    totals.overallPercentage = totals.markedStudents > 0
      ? Math.round(((totals.present + totals.late + totals.half_day * 0.5) / totals.markedStudents) * 1000) / 10
      : 0;

    return {
      dateKey,
      totals,
      rows
    };
  }

  /**
   * Individual student attendance history & summary
   */
  async getStudentAttendance(studentId, filters = {}, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new ApiError(400, 'Invalid student ID.');
    }

    const student = await Student.findById(studentId)
      .select('_id institution enrollmentNumber rollNumber class section personalDetails.name guardianInfo.fatherName')
      .populate('class', 'name code')
      .populate('section', 'name code')
      .lean();

    if (!student) {
      throw new ApiError(404, 'Student not found.');
    }

    // Enforce institution scope
    await this.resolveInstitutionId(student.institution, currentUser);

    const query = {
      institution: student.institution,
      student: student._id
    };

    if (filters.month) {
      const monthKey = normalizeMonthKey(filters.month);
      const [y, m] = monthKey.split('-').map(Number);
      const daysCount = new Date(y, m, 0).getDate();
      query.dateKey = {
        $gte: `${monthKey}-01`,
        $lte: `${monthKey}-${String(daysCount).padStart(2, '0')}`
      };
    } else if (filters.startDate || filters.endDate) {
      query.dateKey = {};
      if (filters.startDate) query.dateKey.$gte = normalizeDateKey(filters.startDate);
      if (filters.endDate) query.dateKey.$lte = normalizeDateKey(filters.endDate);
    }

    const records = await Attendance.find(query)
      .populate('markedBy', 'name')
      .sort({ dateKey: -1 })
      .lean();

    const summary = {
      totalMarked: records.length,
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      half_day: 0,
      percentage: 0
    };

    records.forEach(r => {
      if (summary[r.status] !== undefined) summary[r.status]++;
    });

    if (summary.totalMarked > 0) {
      const eff = summary.present + summary.late + summary.half_day * 0.5;
      summary.percentage = Math.round((eff / summary.totalMarked) * 1000) / 10;
    }

    return {
      student: {
        _id: student._id,
        name: student.personalDetails?.name || '',
        fatherName: student.guardianInfo?.fatherName || '',
        rollNumber: student.rollNumber || '',
        enrollmentNumber: student.enrollmentNumber || '',
        className: student.class?.name || '',
        sectionName: student.section?.name || ''
      },
      summary,
      records
    };
  }
}

module.exports = new AttendanceService();
