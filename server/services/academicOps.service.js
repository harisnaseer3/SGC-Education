const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const TeacherAllocation = require('../models/TeacherAllocation');
const TimetableEntry = require('../models/TimetableEntry');
const Class = require('../models/Class');
const Section = require('../models/Section');
const User = require('../models/User');
const Institution = require('../models/Institution');
const { ApiError } = require('../middleware/error.middleware');
const { getInstitutionId, extractInstitutionId } = require('../utils/userUtils');

const DAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const parseTimeMinutes = (timeStr) => {
  if (!timeStr || !/^\d{1,2}:\d{2}$/.test(String(timeStr).trim())) return null;
  const [h, m] = String(timeStr).trim().split(':').map(Number);
  return h * 60 + m;
};

class AcademicOpsService {
  /**
   * Resolve institution ID respecting role-based scoping
   */
  async resolveInstitutionId(requestedInstitution, currentUser) {
    if (currentUser.role === 'super_admin') {
      const instId = extractInstitutionId(requestedInstitution);
      if (!instId) throw new ApiError(400, 'Please select an institution.');
      if (!mongoose.Types.ObjectId.isValid(instId)) throw new ApiError(400, 'Invalid institution ID.');
      return new mongoose.Types.ObjectId(instId);
    }

    if (currentUser.role === 'organization_admin') {
      const orgId = currentUser.organization?._id || currentUser.organization;
      if (!orgId) throw new ApiError(403, 'Organization is not assigned to your account.');
      const orgInstitutions = await Institution.find({ organization: orgId }).select('_id').lean();
      const allowedIds = orgInstitutions.map(i => i._id.toString());
      const instId = extractInstitutionId(requestedInstitution);
      if (instId) {
        if (!allowedIds.includes(instId.toString())) {
          throw new ApiError(403, 'Access denied to the requested campus.');
        }
        return new mongoose.Types.ObjectId(instId);
      }
      if (allowedIds.length === 0) throw new ApiError(404, 'No campuses found under your organization.');
      return orgInstitutions[0]._id;
    }

    const userInstId = getInstitutionId(currentUser);
    if (!userInstId) throw new ApiError(403, 'No institution associated with your account.');
    return new mongoose.Types.ObjectId(userInstId);
  }

  /**
   * Shared metadata for Subjects / Teacher Allocation / Timetable pages
   */
  async getMetadata(filters = {}, currentUser) {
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
    let subjects = [];
    let teachers = [];

    if (resolvedInstId) {
      [classes, sections, subjects, teachers] = await Promise.all([
        Class.find({ institution: resolvedInstId, isActive: { $ne: false } })
          .select('_id name code level academicYear')
          .sort({ level: 1, name: 1 })
          .lean(),
        Section.find({ institution: resolvedInstId, isActive: { $ne: false } })
          .select('_id name code class academicYear')
          .sort({ name: 1 })
          .lean(),
        Subject.find({ institution: resolvedInstId, isActive: { $ne: false } })
          .select('_id name code type classes totalMarks passingMarks')
          .sort({ name: 1 })
          .lean(),
        User.find({ institution: resolvedInstId, role: { $in: ['teacher', 'admin'] }, isActive: { $ne: false } })
          .select('_id name email role phone')
          .sort({ name: 1 })
          .lean()
      ]);
    }

    return {
      institutions,
      selectedInstitutionId: resolvedInstId ? resolvedInstId.toString() : null,
      classes,
      sections,
      subjects,
      teachers
    };
  }

  // ==================== SUBJECTS ====================

  async getSubjects(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const query = { institution: institutionId };

    if (filters.classId && mongoose.Types.ObjectId.isValid(filters.classId)) {
      query.classes = new mongoose.Types.ObjectId(filters.classId);
    }
    if (filters.type) query.type = filters.type;
    if (filters.isActive !== undefined && filters.isActive !== '') {
      query.isActive = filters.isActive === 'true' || filters.isActive === true;
    }
    if (filters.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: 'i' } },
        { code: { $regex: filters.search, $options: 'i' } }
      ];
    }

    return Subject.find(query)
      .populate('classes', 'name code')
      .populate('createdBy', 'name')
      .sort({ name: 1 })
      .lean();
  }

  async createSubject(data, currentUser) {
    const institutionId = await this.resolveInstitutionId(data.institution, currentUser);
    const code = String(data.code || '').trim().toUpperCase();
    const name = String(data.name || '').trim();

    if (!name || !code) {
      throw new ApiError(400, 'Subject name and code are required.');
    }

    const exists = await Subject.findOne({ institution: institutionId, code });
    if (exists) {
      throw new ApiError(400, `Subject with code "${code}" already exists in this campus.`);
    }

    const totalMarks = Number(data.totalMarks ?? 100);
    const passingMarks = Number(data.passingMarks ?? 33);
    if (passingMarks > totalMarks) {
      throw new ApiError(400, 'Passing marks cannot exceed total marks.');
    }

    const subject = await Subject.create({
      institution: institutionId,
      name,
      code,
      type: data.type || 'core',
      classes: Array.isArray(data.classes) ? data.classes.filter(id => mongoose.Types.ObjectId.isValid(id)) : [],
      totalMarks,
      passingMarks,
      description: data.description || '',
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      createdBy: currentUser._id || currentUser.id,
      updatedBy: currentUser._id || currentUser.id
    });

    return Subject.findById(subject._id)
      .populate('classes', 'name code')
      .populate('createdBy', 'name')
      .lean();
  }

  async updateSubject(id, data, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Subject not found');
    const subject = await Subject.findById(id);
    if (!subject) throw new ApiError(404, 'Subject not found');

    await this.resolveInstitutionId(subject.institution, currentUser);

    if (data.code) {
      const nextCode = String(data.code).trim().toUpperCase();
      const dup = await Subject.findOne({
        institution: subject.institution,
        code: nextCode,
        _id: { $ne: subject._id }
      });
      if (dup) throw new ApiError(400, `Subject code "${nextCode}" already exists in this campus.`);
      subject.code = nextCode;
    }

    if (data.name !== undefined) subject.name = String(data.name).trim();
    if (data.type !== undefined) subject.type = data.type;
    if (data.description !== undefined) subject.description = data.description;
    if (data.isActive !== undefined) subject.isActive = Boolean(data.isActive);
    if (Array.isArray(data.classes)) {
      subject.classes = data.classes.filter(cId => mongoose.Types.ObjectId.isValid(cId));
    }

    const nextTotal = data.totalMarks !== undefined ? Number(data.totalMarks) : subject.totalMarks;
    const nextPass = data.passingMarks !== undefined ? Number(data.passingMarks) : subject.passingMarks;
    if (nextPass > nextTotal) {
      throw new ApiError(400, 'Passing marks cannot exceed total marks.');
    }
    subject.totalMarks = nextTotal;
    subject.passingMarks = nextPass;
    subject.updatedBy = currentUser._id || currentUser.id;

    await subject.save();

    return Subject.findById(subject._id)
      .populate('classes', 'name code')
      .populate('createdBy', 'name')
      .lean();
  }

  async deleteSubject(id, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Subject not found');
    const subject = await Subject.findById(id);
    if (!subject) throw new ApiError(404, 'Subject not found');

    await this.resolveInstitutionId(subject.institution, currentUser);

    const [allocCount, ttCount] = await Promise.all([
      TeacherAllocation.countDocuments({ subject: subject._id }),
      TimetableEntry.countDocuments({ subject: subject._id })
    ]);
    if (allocCount > 0 || ttCount > 0) {
      throw new ApiError(400, 'Cannot delete subject because it is used in teacher allocations or timetable entries. Deactivate it instead.');
    }

    await Subject.findByIdAndDelete(id);
    return { message: 'Subject deleted successfully' };
  }

  // ==================== TEACHER ALLOCATIONS ====================

  async getAllocations(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const query = { institution: institutionId };

    if (filters.classId && filters.classId !== 'all' && mongoose.Types.ObjectId.isValid(filters.classId)) {
      query.class = new mongoose.Types.ObjectId(filters.classId);
    }
    if (filters.sectionId && filters.sectionId !== 'all') {
      if (filters.sectionId === 'unassigned') query.section = null;
      else if (mongoose.Types.ObjectId.isValid(filters.sectionId)) {
        query.section = new mongoose.Types.ObjectId(filters.sectionId);
      }
    }
    if (filters.teacherId && filters.teacherId !== 'all' && mongoose.Types.ObjectId.isValid(filters.teacherId)) {
      query.teacher = new mongoose.Types.ObjectId(filters.teacherId);
    }
    if (filters.subjectId && filters.subjectId !== 'all' && mongoose.Types.ObjectId.isValid(filters.subjectId)) {
      query.subject = new mongoose.Types.ObjectId(filters.subjectId);
    }

    return TeacherAllocation.find(query)
      .populate('teacher', 'name email phone role')
      .populate('class', 'name code level')
      .populate('section', 'name code')
      .populate('subject', 'name code type')
      .sort({ createdAt: -1 })
      .lean();
  }

  async createAllocation(data, currentUser) {
    const institutionId = await this.resolveInstitutionId(data.institution, currentUser);
    const { teacher, classId, sectionId, subject, academicYear = 'All', isClassTeacher = false, weeklyPeriods = 5, remarks = '' } = data;

    if (!teacher || !mongoose.Types.ObjectId.isValid(teacher)) {
      throw new ApiError(400, 'Please select a valid teacher.');
    }
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
      throw new ApiError(400, 'Please select a valid class.');
    }
    if (!subject || !mongoose.Types.ObjectId.isValid(subject)) {
      throw new ApiError(400, 'Please select a valid subject.');
    }

    const resolvedSection = sectionId && sectionId !== 'all' && sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(sectionId)
      ? new mongoose.Types.ObjectId(sectionId)
      : null;

    const existing = await TeacherAllocation.findOne({
      institution: institutionId,
      teacher,
      class: classId,
      section: resolvedSection,
      subject,
      academicYear
    });

    if (existing) {
      throw new ApiError(400, 'This teacher is already allocated to this class/section and subject.');
    }

    const allocation = await TeacherAllocation.create({
      institution: institutionId,
      academicYear,
      teacher,
      class: classId,
      section: resolvedSection,
      subject,
      isClassTeacher: Boolean(isClassTeacher),
      weeklyPeriods: Number(weeklyPeriods) || 0,
      remarks,
      createdBy: currentUser._id || currentUser.id,
      updatedBy: currentUser._id || currentUser.id
    });

    return TeacherAllocation.findById(allocation._id)
      .populate('teacher', 'name email phone role')
      .populate('class', 'name code level')
      .populate('section', 'name code')
      .populate('subject', 'name code type')
      .lean();
  }

  async updateAllocation(id, data, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Allocation not found');
    const allocation = await TeacherAllocation.findById(id);
    if (!allocation) throw new ApiError(404, 'Allocation not found');

    await this.resolveInstitutionId(allocation.institution, currentUser);

    if (data.teacher && mongoose.Types.ObjectId.isValid(data.teacher)) allocation.teacher = data.teacher;
    if (data.classId && mongoose.Types.ObjectId.isValid(data.classId)) allocation.class = data.classId;
    if (data.sectionId !== undefined) {
      allocation.section = data.sectionId && data.sectionId !== 'all' && data.sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(data.sectionId)
        ? new mongoose.Types.ObjectId(data.sectionId)
        : null;
    }
    if (data.subject && mongoose.Types.ObjectId.isValid(data.subject)) allocation.subject = data.subject;
    if (data.isClassTeacher !== undefined) allocation.isClassTeacher = Boolean(data.isClassTeacher);
    if (data.weeklyPeriods !== undefined) allocation.weeklyPeriods = Number(data.weeklyPeriods) || 0;
    if (data.remarks !== undefined) allocation.remarks = data.remarks;
    if (data.isActive !== undefined) allocation.isActive = Boolean(data.isActive);
    allocation.updatedBy = currentUser._id || currentUser.id;

    try {
      await allocation.save();
    } catch (err) {
      if (err.code === 11000) {
        throw new ApiError(400, 'A matching teacher allocation already exists.');
      }
      throw err;
    }

    return TeacherAllocation.findById(allocation._id)
      .populate('teacher', 'name email phone role')
      .populate('class', 'name code level')
      .populate('section', 'name code')
      .populate('subject', 'name code type')
      .lean();
  }

  async deleteAllocation(id, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Allocation not found');
    const allocation = await TeacherAllocation.findById(id);
    if (!allocation) throw new ApiError(404, 'Allocation not found');

    await this.resolveInstitutionId(allocation.institution, currentUser);
    await TeacherAllocation.findByIdAndDelete(id);
    return { message: 'Teacher allocation removed successfully' };
  }

  // ==================== TIMETABLE ====================

  async getTimetable(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const query = { institution: institutionId, isActive: true };

    if (filters.classId && filters.classId !== 'all' && mongoose.Types.ObjectId.isValid(filters.classId)) {
      query.class = new mongoose.Types.ObjectId(filters.classId);
    }
    if (filters.sectionId && filters.sectionId !== 'all') {
      if (filters.sectionId === 'unassigned') query.section = null;
      else if (mongoose.Types.ObjectId.isValid(filters.sectionId)) {
        query.section = new mongoose.Types.ObjectId(filters.sectionId);
      }
    }
    if (filters.teacherId && filters.teacherId !== 'all' && mongoose.Types.ObjectId.isValid(filters.teacherId)) {
      query.teacher = new mongoose.Types.ObjectId(filters.teacherId);
    }

    const entries = await TimetableEntry.find(query)
      .populate('class', 'name code level')
      .populate('section', 'name code')
      .populate('subject', 'name code type')
      .populate('teacher', 'name email')
      .sort({ periodNumber: 1, startTime: 1 })
      .lean();

    // Sort deterministically by dayOfWeek order then periodNumber
    entries.sort((a, b) => {
      const pDiff = (a.periodNumber || 0) - (b.periodNumber || 0);
      if (pDiff !== 0) return pDiff;
      return DAYS_ORDER.indexOf(a.dayOfWeek) - DAYS_ORDER.indexOf(b.dayOfWeek);
    });

    return {
      days: DAYS_ORDER,
      entries
    };
  }

  /**
   * Check whether a teacher already has an overlapping class slot on the same day
   */
  async assertNoTeacherConflict({ institutionId, teacherId, dayOfWeek, startTime, endTime, periodNumber, excludeEntryId = null }) {
    if (!teacherId) return;

    const candidates = await TimetableEntry.find({
      institution: institutionId,
      teacher: teacherId,
      dayOfWeek,
      slotType: 'class',
      isActive: true,
      ...(excludeEntryId ? { _id: { $ne: excludeEntryId } } : {})
    })
      .populate('class', 'name')
      .populate('section', 'name')
      .lean();

    const newStart = parseTimeMinutes(startTime);
    const newEnd = parseTimeMinutes(endTime);

    for (const c of candidates) {
      const cStart = parseTimeMinutes(c.startTime);
      const cEnd = parseTimeMinutes(c.endTime);

      const timeOverlaps = (newStart !== null && newEnd !== null && cStart !== null && cEnd !== null)
        ? (newStart < cEnd && newEnd > cStart)
        : (Number(c.periodNumber) === Number(periodNumber));

      if (timeOverlaps) {
        const clsLabel = `${c.class?.name || 'another class'}${c.section?.name ? ` - ${c.section.name}` : ''}`;
        throw new ApiError(
          400,
          `Teacher conflict: This teacher is already scheduled for ${clsLabel} on ${dayOfWeek} (Period ${c.periodNumber}, ${c.startTime}-${c.endTime}).`
        );
      }
    }
  }

  async saveTimetableEntry(data, currentUser) {
    const institutionId = await this.resolveInstitutionId(data.institution, currentUser);
    const {
      id,
      classId,
      sectionId,
      dayOfWeek,
      periodNumber,
      startTime,
      endTime,
      slotType = 'class',
      subject,
      teacher,
      room = '',
      academicYear = 'All'
    } = data;

    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
      throw new ApiError(400, 'Please select a valid class.');
    }
    if (!DAYS_ORDER.includes(dayOfWeek)) {
      throw new ApiError(400, 'Please select a valid day of week.');
    }
    const periodNum = Number(periodNumber);
    if (!periodNum || periodNum < 1 || periodNum > 15) {
      throw new ApiError(400, 'Period number must be between 1 and 15.');
    }
    if (!startTime || !endTime) {
      throw new ApiError(400, 'Start time and end time are required.');
    }
    const sMin = parseTimeMinutes(startTime);
    const eMin = parseTimeMinutes(endTime);
    if (sMin !== null && eMin !== null && eMin <= sMin) {
      throw new ApiError(400, 'End time must be after start time.');
    }

    const resolvedSection = sectionId && sectionId !== 'all' && sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(sectionId)
      ? new mongoose.Types.ObjectId(sectionId)
      : null;

    const resolvedSubject = slotType === 'class' && subject && mongoose.Types.ObjectId.isValid(subject)
      ? new mongoose.Types.ObjectId(subject)
      : null;
    const resolvedTeacher = slotType === 'class' && teacher && mongoose.Types.ObjectId.isValid(teacher)
      ? new mongoose.Types.ObjectId(teacher)
      : null;

    if (slotType === 'class' && !resolvedSubject) {
      throw new ApiError(400, 'Please select a subject for a class period.');
    }

    // Check existing entry by id or by slot key
    let existing = null;
    if (id && mongoose.Types.ObjectId.isValid(id)) {
      existing = await TimetableEntry.findById(id);
    } else {
      existing = await TimetableEntry.findOne({
        institution: institutionId,
        class: classId,
        section: resolvedSection,
        dayOfWeek,
        periodNumber: periodNum,
        academicYear
      });
    }

    if (resolvedTeacher) {
      await this.assertNoTeacherConflict({
        institutionId,
        teacherId: resolvedTeacher,
        dayOfWeek,
        startTime,
        endTime,
        periodNumber: periodNum,
        excludeEntryId: existing?._id || null
      });
    }

    const userId = currentUser._id || currentUser.id;
    let saved;
    if (existing) {
      existing.class = classId;
      existing.section = resolvedSection;
      existing.dayOfWeek = dayOfWeek;
      existing.periodNumber = periodNum;
      existing.startTime = startTime;
      existing.endTime = endTime;
      existing.slotType = slotType;
      existing.subject = resolvedSubject;
      existing.teacher = resolvedTeacher;
      existing.room = room;
      existing.updatedBy = userId;
      saved = await existing.save();
    } else {
      saved = await TimetableEntry.create({
        institution: institutionId,
        academicYear,
        class: classId,
        section: resolvedSection,
        dayOfWeek,
        periodNumber: periodNum,
        startTime,
        endTime,
        slotType,
        subject: resolvedSubject,
        teacher: resolvedTeacher,
        room,
        createdBy: userId,
        updatedBy: userId
      });
    }

    return TimetableEntry.findById(saved._id)
      .populate('class', 'name code level')
      .populate('section', 'name code')
      .populate('subject', 'name code type')
      .populate('teacher', 'name email')
      .lean();
  }

  async deleteTimetableEntry(id, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Timetable slot not found');
    const entry = await TimetableEntry.findById(id);
    if (!entry) throw new ApiError(404, 'Timetable slot not found');

    await this.resolveInstitutionId(entry.institution, currentUser);
    await TimetableEntry.findByIdAndDelete(id);
    return { message: 'Timetable slot deleted successfully' };
  }
}

module.exports = new AcademicOpsService();
