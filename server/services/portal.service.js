const mongoose = require('mongoose');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const FeeVoucher = require('../models/FeeVoucher');
const StudentFee = require('../models/StudentFee');
const FeePayment = require('../models/FeePayment');
const Exam = require('../models/Exam');
const ExamMark = require('../models/ExamMark');
const GradingScale = require('../models/GradingScale');
const TimetableEntry = require('../models/TimetableEntry');
const AcademicCalendar = require('../models/AcademicCalendar');
const Institution = require('../models/Institution');
const Role = require('../models/Role');
const { ApiError } = require('../middleware/error.middleware');
const { ROLE_PERMISSIONS } = require('../utils/constants');
const { getInstitutionId, extractInstitutionId } = require('../utils/userUtils');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIMETABLE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_GRADING_RULES = [
  { grade: 'A+', minPercentage: 90, maxPercentage: 100, gpa: 4.0, remarks: 'Outstanding', isPass: true },
  { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gpa: 3.7, remarks: 'Excellent', isPass: true },
  { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gpa: 3.3, remarks: 'Very Good', isPass: true },
  { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gpa: 3.0, remarks: 'Good', isPass: true },
  { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gpa: 2.3, remarks: 'Satisfactory', isPass: true },
  { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gpa: 1.5, remarks: 'Pass', isPass: true },
  { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gpa: 0.0, remarks: 'Needs Improvement', isPass: false },
];

const resolveGradeFromRules = (percentage, rules) => {
  const sorted = [...(rules?.length ? rules : DEFAULT_GRADING_RULES)].sort(
    (a, b) => Number(b.minPercentage) - Number(a.minPercentage)
  );
  const pct = Number(percentage) || 0;
  for (const rule of sorted) {
    if (pct >= Number(rule.minPercentage)) {
      return rule;
    }
  }
  return sorted[sorted.length - 1] || DEFAULT_GRADING_RULES[DEFAULT_GRADING_RULES.length - 1];
};

const STAFF_PORTAL_PREVIEW_ROLES = new Set([
  'super_admin',
  'admin',
  'organization_admin',
  'admission_officer',
  'finance_manager',
  'teacher',
]);

class PortalService {
  async getEffectivePermissions(currentUser) {
    if (currentUser.useCustomPermissions && Array.isArray(currentUser.customPermissions)) {
      return currentUser.customPermissions;
    }
    const roleDoc = await Role.findOne({ name: currentUser.role, isActive: true }).lean();
    return roleDoc ? roleDoc.permissions : (ROLE_PERMISSIONS[currentUser.role] || []);
  }

  hasRight(perms, code) {
    return perms.includes('*') || perms.includes(code);
  }

  /**
   * Resolve student records accessible by the logged-in user.
   * Students/parents strictly see only their explicitly linked or email/phone-matched records.
   */
  async resolvePortalStudents(currentUser, requestedStudentId = null) {
    const isStaff = STAFF_PORTAL_PREVIEW_ROLES.has(currentUser.role);
    const populateFields = [
      { path: 'institution', select: 'name code type address phone email logo' },
      {
        path: 'class',
        select: 'name code group',
        populate: { path: 'group', select: 'name code' },
      },
      { path: 'section', select: 'name code' },
    ];

    let accessible = [];

    if (isStaff) {
      if (requestedStudentId && mongoose.Types.ObjectId.isValid(requestedStudentId)) {
        const student = await Student.findById(requestedStudentId).populate(populateFields).lean();
        if (!student) throw new ApiError(404, 'Student not found.');
        if (currentUser.role !== 'super_admin' && currentUser.role !== 'organization_admin') {
          const userInstId = getInstitutionId(currentUser);
          const studentInstId = extractInstitutionId(student.institution);
          if (userInstId && studentInstId && userInstId !== studentInstId) {
            throw new ApiError(403, 'Access denied for student from another campus.');
          }
        }
        accessible = [student];
      } else {
        const query = { isActive: true, status: { $in: ['enrolled', 'active', 'passout'] } };
        if (currentUser.role === 'organization_admin' || currentUser.role === 'finance_manager') {
          const orgId = currentUser.organization?._id || currentUser.organization;
          if (orgId) {
            const instIds = await Institution.find({ organization: orgId }).distinct('_id');
            query.institution = { $in: instIds };
          }
        } else if (currentUser.role !== 'super_admin') {
          const userInstId = getInstitutionId(currentUser);
          if (userInstId) query.institution = userInstId;
        }
        accessible = await Student.find(query)
          .populate(populateFields)
          .sort({ updatedAt: -1 })
          .limit(40)
          .lean();
      }
    } else {
      const orConditions = [];
      const linkedIds = Array.isArray(currentUser.linkedStudents)
        ? currentUser.linkedStudents.filter((id) => mongoose.Types.ObjectId.isValid(id))
        : [];
      if (linkedIds.length > 0) {
        orConditions.push({ _id: { $in: linkedIds } });
      }

      const email = String(currentUser.email || '').trim().toLowerCase();
      if (email && !email.endsWith('@no-email.system')) {
        const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');
        orConditions.push({ 'contactDetails.email': emailRegex });
        orConditions.push({ 'guardianInfo.guardianEmail': emailRegex });
      }

      const rawPhone = String(currentUser.phone || '').replace(/\D/g, '');
      if (rawPhone.length >= 7) {
        const tail = rawPhone.slice(-10);
        const phoneRegex = new RegExp(`${tail}$`);
        orConditions.push({ 'contactDetails.phone': phoneRegex });
        orConditions.push({ 'guardianInfo.fatherPhone': phoneRegex });
        orConditions.push({ 'guardianInfo.motherPhone': phoneRegex });
        orConditions.push({ 'guardianInfo.guardianPhone': phoneRegex });
      }

      if (orConditions.length > 0) {
        const query = { isActive: true, $or: orConditions };
        const userInstId = getInstitutionId(currentUser);
        if (userInstId && linkedIds.length === 0) {
          query.institution = userInstId;
        }
        accessible = await Student.find(query)
          .populate(populateFields)
          .sort({ status: 1, createdAt: -1 })
          .lean();
      }

      if (requestedStudentId) {
        const match = accessible.find((s) => s._id.toString() === requestedStudentId.toString());
        if (!match) {
          throw new ApiError(403, 'You do not have access to this student record.');
        }
        return { students: accessible, activeStudent: match };
      }
    }

    const activeStudent = requestedStudentId
      ? accessible.find((s) => s._id.toString() === requestedStudentId.toString()) || accessible[0] || null
      : accessible[0] || null;

    return { students: accessible, activeStudent };
  }

  formatStudentCard(s) {
    if (!s) return null;
    return {
      _id: s._id,
      name: s.personalDetails?.name || 'Unnamed Student',
      photo: s.personalDetails?.photo || null,
      rollNumber: s.rollNumber || '-',
      enrollmentNumber: s.enrollmentNumber || '-',
      applicationNumber: s.applicationNumber || '-',
      academicYear: s.academicYear || '',
      status: s.status || 'enrolled',
      class: s.class ? { _id: s.class._id, name: s.class.name, code: s.class.code } : null,
      section: s.section ? { _id: s.section._id, name: s.section.name, code: s.section.code } : null,
      group: s.class?.group ? { _id: s.class.group._id, name: s.class.group.name } : null,
      institution: s.institution
        ? {
            _id: s.institution._id,
            name: s.institution.name,
            code: s.institution.code,
            type: s.institution.type,
            address: s.institution.address,
            phone: s.institution.phone,
            email: s.institution.email,
            logo: s.institution.logo,
          }
        : null,
      fatherName: s.guardianInfo?.fatherName || '',
    };
  }

  async getLinkedStudents(currentUser, requestedStudentId) {
    const { students, activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    return {
      students: students.map((s) => this.formatStudentCard(s)),
      activeStudent: this.formatStudentCard(activeStudent),
    };
  }

  async getOverview(currentUser, requestedStudentId) {
    const perms = await this.getEffectivePermissions(currentUser);
    const { students, activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);

    if (!activeStudent) {
      return {
        students: [],
        activeStudent: null,
        overview: null,
      };
    }

    const instId = extractInstitutionId(activeStudent.institution);
    const studentId = activeStudent._id;
    const overview = {};

    if (this.hasRight(perms, 'portal:attendance')) {
      const attRecords = await Attendance.find({ student: studentId }).select('status dateKey').lean();
      const totalMarked = attRecords.length;
      const present = attRecords.filter((a) => a.status === 'present').length;
      const late = attRecords.filter((a) => a.status === 'late').length;
      const absent = attRecords.filter((a) => a.status === 'absent').length;
      const halfDay = attRecords.filter((a) => a.status === 'half_day').length;
      const effective = present + late + halfDay * 0.5;
      overview.attendance = {
        totalMarked,
        present,
        absent,
        late,
        percentage: totalMarked > 0 ? Math.round((effective / totalMarked) * 1000) / 10 : null,
      };
    }

    if (this.hasRight(perms, 'portal:fees')) {
      const vouchers = await FeeVoucher.find({ student: studentId })
        .sort({ year: -1, month: -1 })
        .lean();
      const payments = await FeePayment.find({ student: studentId, status: 'completed' })
        .select('amount paymentDate receiptNumber')
        .sort({ paymentDate: -1 })
        .lean();

      const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const latestVoucher = vouchers[0] || null;
      const pendingBalance = latestVoucher ? Number(latestVoucher.remainingAmount || 0) : 0;
      const unpaidCount = vouchers.filter((v) => v.status !== 'paid').length;

      overview.fees = {
        pendingBalance,
        totalPaid,
        unpaidVouchersCount: unpaidCount,
        totalVouchersCount: vouchers.length,
        latestVoucher: latestVoucher
          ? {
              voucherNumber: latestVoucher.voucherNumber,
              month: latestVoucher.month,
              year: latestVoucher.year,
              totalDue: latestVoucher.totalDue,
              paidAmount: latestVoucher.paidAmount,
              remainingAmount: latestVoucher.remainingAmount,
              dueDate: latestVoucher.dueDate,
              status: latestVoucher.status,
            }
          : null,
        lastPayment: payments[0] || null,
      };
    }

    if (this.hasRight(perms, 'portal:results')) {
      const latestMark = await ExamMark.findOne({ student: studentId })
        .sort({ updatedAt: -1 })
        .select('exam')
        .lean();
      if (latestMark?.exam) {
        const [exam, marks] = await Promise.all([
          Exam.findById(latestMark.exam).select('name examType academicYear status').lean(),
          ExamMark.find({ student: studentId, exam: latestMark.exam }).lean(),
        ]);
        const grandTotal = marks.reduce((s, m) => s + Number(m.totalMarks || 0), 0);
        const grandObtained = marks.reduce((s, m) => s + (m.isAbsent ? 0 : Number(m.obtainedMarks || 0)), 0);
        const pct = grandTotal > 0 ? Math.round((grandObtained / grandTotal) * 1000) / 10 : null;
        overview.latestExam = exam
          ? {
              examId: exam._id,
              name: exam.name,
              academicYear: exam.academicYear,
              subjectsCount: marks.length,
              percentage: pct,
            }
          : null;
      } else {
        overview.latestExam = null;
      }
    }

    if (this.hasRight(perms, 'portal:timetable') && activeStudent.class?._id) {
      const todayName = DAY_NAMES[new Date().getDay()];
      const sectionId = activeStudent.section?._id || null;
      const todayQuery = {
        institution: instId,
        class: activeStudent.class._id,
        dayOfWeek: todayName,
        isActive: true,
        ...(sectionId ? { $or: [{ section: sectionId }, { section: null }] } : {}),
      };
      const [todaySlots, totalSlots] = await Promise.all([
        TimetableEntry.find(todayQuery)
          .populate('subject', 'name code')
          .populate('teacher', 'name')
          .sort({ periodNumber: 1 })
          .lean(),
        TimetableEntry.countDocuments({
          institution: instId,
          class: activeStudent.class._id,
          isActive: true,
          ...(sectionId ? { $or: [{ section: sectionId }, { section: null }] } : {}),
        }),
      ]);
      overview.timetable = {
        todayName,
        todaySlots,
        weeklySlotsCount: totalSlots,
      };
    }

    if (this.hasRight(perms, 'portal:profile')) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const events = await AcademicCalendar.find({
        institution: instId,
        endDate: { $gte: today },
      })
        .sort({ startDate: 1 })
        .limit(5)
        .select('title eventType startDate endDate location color')
        .lean();
      overview.upcomingEvents = events;
    }

    return {
      students: students.map((s) => this.formatStudentCard(s)),
      activeStudent: this.formatStudentCard(activeStudent),
      overview,
    };
  }

  async getAttendance(currentUser, requestedStudentId, filters = {}) {
    const { activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    if (!activeStudent) {
      return { summary: null, records: [] };
    }

    const query = { student: activeStudent._id };
    if (filters.month && filters.year && filters.month !== 'all') {
      const mm = String(filters.month).padStart(2, '0');
      query.dateKey = { $regex: `^${filters.year}-${mm}-` };
    } else if (filters.year && filters.year !== 'all') {
      query.dateKey = { $regex: `^${filters.year}-` };
    }

    const records = await Attendance.find(query)
      .sort({ dateKey: -1 })
      .populate('markedBy', 'name')
      .lean();

    const totalMarked = records.length;
    const present = records.filter((r) => r.status === 'present').length;
    const absent = records.filter((r) => r.status === 'absent').length;
    const late = records.filter((r) => r.status === 'late').length;
    const leave = records.filter((r) => r.status === 'leave').length;
    const halfDay = records.filter((r) => r.status === 'half_day').length;
    const effective = present + late + halfDay * 0.5;
    const percentage = totalMarked > 0 ? Math.round((effective / totalMarked) * 1000) / 10 : null;

    return {
      summary: { totalMarked, present, absent, late, leave, halfDay, percentage },
      records,
    };
  }

  async getFees(currentUser, requestedStudentId) {
    const { activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    if (!activeStudent) {
      return { summary: null, vouchers: [], receipts: [], assignedFeeHeads: [] };
    }

    const studentId = activeStudent._id;
    const [vouchers, receipts, assignedFeeHeads] = await Promise.all([
      FeeVoucher.find({ student: studentId })
        .populate('items.feeHead', 'name code')
        .populate('institution', 'name code address phone email logo')
        .sort({ year: -1, month: -1 })
        .lean(),
      FeePayment.find({ student: studentId, status: { $ne: 'failed' } })
        .populate('bankAccount', 'bankName accountTitle accountNumber')
        .populate('collectedBy', 'name')
        .populate({ path: 'studentFee', populate: { path: 'feeHead', select: 'name code' } })
        .sort({ paymentDate: -1 })
        .lean(),
      StudentFee.find({ student: studentId, isActive: true })
        .populate('feeHead', 'name code')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const totalBilled = vouchers.reduce((s, v) => s + Number(v.currentMonthAmount || 0), 0);
    const totalPaid = receipts
      .filter((r) => r.status === 'completed')
      .reduce((s, r) => s + Number(r.amount || 0), 0);
    const latestVoucher = vouchers[0] || null;
    const currentPendingBalance = latestVoucher
      ? Number(latestVoucher.remainingAmount || 0)
      : assignedFeeHeads.reduce((s, f) => s + Number(f.remainingAmount || 0), 0);

    return {
      summary: {
        totalBilled,
        totalPaid,
        currentPendingBalance,
        voucherCount: vouchers.length,
        paidVouchersCount: vouchers.filter((v) => v.status === 'paid').length,
        unpaidVouchersCount: vouchers.filter((v) => v.status !== 'paid').length,
      },
      vouchers,
      receipts,
      assignedFeeHeads,
    };
  }

  async getResults(currentUser, requestedStudentId, examId = null) {
    const { activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    if (!activeStudent) {
      return { exams: [], selectedExam: null, gradingRules: DEFAULT_GRADING_RULES, reportCard: null, dateSheet: [] };
    }

    const instId = extractInstitutionId(activeStudent.institution);
    const classId = activeStudent.class?._id || activeStudent.class;

    const [gradingScale, allExams, studentMarks] = await Promise.all([
      GradingScale.findOne({ institution: instId }).lean(),
      Exam.find({
        institution: instId,
        status: { $in: ['scheduled', 'completed', 'published'] },
      })
        .populate('dateSheet.subject', 'name code')
        .populate('dateSheet.class', 'name code')
        .sort({ startDate: -1, createdAt: -1 })
        .lean(),
      ExamMark.find({ student: activeStudent._id }).select('exam').lean(),
    ]);

    const examsWithMarksSet = new Set(studentMarks.map((m) => m.exam?.toString()).filter(Boolean));
    const exams = allExams.filter((ex) => {
      if (examsWithMarksSet.has(ex._id.toString())) return true;
      if (!ex.classes || ex.classes.length === 0) return true;
      return classId && ex.classes.some((c) => c.toString() === classId.toString());
    });

    const rules = gradingScale?.rules?.length ? gradingScale.rules : DEFAULT_GRADING_RULES;
    let selectedExam = null;
    if (examId) {
      selectedExam = exams.find((e) => e._id.toString() === examId.toString()) || null;
    } else {
      selectedExam =
        exams.find((e) => examsWithMarksSet.has(e._id.toString())) || exams[0] || null;
    }

    if (!selectedExam) {
      return { exams: [], selectedExam: null, gradingRules: rules, reportCard: null, dateSheet: [] };
    }

    const dateSheet = (selectedExam.dateSheet || [])
      .filter((item) => {
        const itemClassId = item.class?._id || item.class;
        return classId && itemClassId && itemClassId.toString() === classId.toString();
      })
      .sort((a, b) => new Date(a.examDate) - new Date(b.examDate));

    const marks = await ExamMark.find({
      institution: instId,
      exam: selectedExam._id,
      student: activeStudent._id,
    })
      .populate('subject', 'name code type totalMarks passingMarks')
      .lean();

    let grandTotal = 0;
    let grandObtained = 0;
    let failedSubjects = 0;

    const subjectResults = marks
      .map((m) => {
        const totalMarks = Number(m.totalMarks || m.subject?.totalMarks || 100);
        const passingMarks = Number(m.passingMarks ?? m.subject?.passingMarks ?? 33);
        const obtainedMarks = m.isAbsent ? 0 : Number(m.obtainedMarks || 0);
        grandTotal += totalMarks;
        grandObtained += obtainedMarks;
        const pct = !m.isAbsent && totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 1000) / 10 : 0;
        const gradeObj = m.isAbsent
          ? { grade: 'AB', gpa: 0, isPass: false, remarks: 'Absent' }
          : resolveGradeFromRules(pct, rules);
        const isPass = !m.isAbsent && obtainedMarks >= passingMarks && gradeObj.isPass !== false;
        if (!isPass) failedSubjects++;

        return {
          subjectId: m.subject?._id,
          subjectName: m.subject?.name || 'Subject',
          subjectCode: m.subject?.code || '',
          obtainedMarks,
          totalMarks,
          passingMarks,
          isAbsent: Boolean(m.isAbsent),
          percentage: pct,
          grade: m.isAbsent ? 'AB' : gradeObj.grade,
          gpa: gradeObj.gpa ?? 0,
          isPass,
          remarks: m.remarks || gradeObj.remarks || '',
        };
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));

    const overallPercentage =
      grandTotal > 0 ? Math.round((grandObtained / grandTotal) * 1000) / 10 : null;
    const overallGradeObj =
      overallPercentage !== null ? resolveGradeFromRules(overallPercentage, rules) : null;
    const overallPassed =
      subjectResults.length > 0 && failedSubjects === 0 && overallGradeObj?.isPass !== false;

    // Compute class rank if marks exist
    let rank = null;
    if (subjectResults.length > 0 && classId) {
      const classMarks = await ExamMark.find({
        institution: instId,
        exam: selectedExam._id,
        class: classId,
      })
        .select('student obtainedMarks totalMarks isAbsent')
        .lean();

      const totalsByStudent = new Map();
      classMarks.forEach((cm) => {
        const sKey = cm.student?.toString();
        if (!sKey) return;
        const prev = totalsByStudent.get(sKey) || { obt: 0, tot: 0 };
        prev.tot += Number(cm.totalMarks || 0);
        prev.obt += cm.isAbsent ? 0 : Number(cm.obtainedMarks || 0);
        totalsByStudent.set(sKey, prev);
      });

      const leaderboard = Array.from(totalsByStudent.entries())
        .map(([sId, val]) => ({
          sId,
          pct: val.tot > 0 ? Math.round((val.obt / val.tot) * 1000) / 10 : 0,
          obt: val.obt,
        }))
        .sort((a, b) => (b.pct !== a.pct ? b.pct - a.pct : b.obt - a.obt));

      let currentRank = 0;
      let prevPct = null;
      let prevObt = null;
      for (let idx = 0; idx < leaderboard.length; idx++) {
        const row = leaderboard[idx];
        if (row.pct !== prevPct || row.obt !== prevObt) {
          currentRank = idx + 1;
          prevPct = row.pct;
          prevObt = row.obt;
        }
        if (row.sId === activeStudent._id.toString()) {
          rank = currentRank;
          break;
        }
      }
    }

    return {
      exams: exams.map((e) => ({
        _id: e._id,
        name: e.name,
        examType: e.examType,
        academicYear: e.academicYear,
        status: e.status,
        startDate: e.startDate,
        endDate: e.endDate,
        hasMarks: examsWithMarksSet.has(e._id.toString()),
      })),
      selectedExam: {
        _id: selectedExam._id,
        name: selectedExam.name,
        examType: selectedExam.examType,
        academicYear: selectedExam.academicYear,
        status: selectedExam.status,
        startDate: selectedExam.startDate,
        endDate: selectedExam.endDate,
      },
      gradingRules: rules,
      dateSheet,
      reportCard: {
        subjectsCount: subjectResults.length,
        subjectResults,
        grandObtained,
        grandTotal,
        overallPercentage,
        overallGrade: overallGradeObj?.grade || '-',
        overallGpa: overallGradeObj?.gpa ?? 0,
        overallRemarks: overallGradeObj?.remarks || '',
        resultStatus:
          subjectResults.length === 0 ? 'Pending' : overallPassed ? 'Pass' : 'Fail',
        rank,
      },
    };
  }

  async getTimetable(currentUser, requestedStudentId) {
    const { activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    if (!activeStudent || !activeStudent.class?._id) {
      return { days: TIMETABLE_DAYS, entries: [] };
    }

    const instId = extractInstitutionId(activeStudent.institution);
    const sectionId = activeStudent.section?._id || null;

    const entries = await TimetableEntry.find({
      institution: instId,
      class: activeStudent.class._id,
      isActive: true,
      ...(sectionId ? { $or: [{ section: sectionId }, { section: null }] } : {}),
    })
      .populate('subject', 'name code')
      .populate('teacher', 'name email')
      .sort({ periodNumber: 1 })
      .lean();

    return {
      days: TIMETABLE_DAYS,
      entries,
    };
  }

  async getProfile(currentUser, requestedStudentId) {
    const { activeStudent } = await this.resolvePortalStudents(currentUser, requestedStudentId);
    if (!activeStudent) {
      return { profile: null, events: [] };
    }

    const instId = extractInstitutionId(activeStudent.institution);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const events = await AcademicCalendar.find({
      institution: instId,
      endDate: { $gte: today },
    })
      .sort({ startDate: 1 })
      .limit(15)
      .select('title description eventType startDate endDate location color isAllDay')
      .lean();

    return {
      profile: {
        _id: activeStudent._id,
        applicationNumber: activeStudent.applicationNumber,
        enrollmentNumber: activeStudent.enrollmentNumber,
        rollNumber: activeStudent.rollNumber,
        academicYear: activeStudent.academicYear,
        program: activeStudent.program,
        admissionDate: activeStudent.admissionDate,
        status: activeStudent.status,
        institution: activeStudent.institution,
        class: activeStudent.class,
        section: activeStudent.section,
        group: activeStudent.class?.group || null,
        personalDetails: activeStudent.personalDetails,
        contactDetails: activeStudent.contactDetails,
        guardianInfo: activeStudent.guardianInfo,
        academicBackground: activeStudent.academicBackground,
      },
      events,
    };
  }
}

module.exports = new PortalService();
