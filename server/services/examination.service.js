const mongoose = require('mongoose');
const Exam = require('../models/Exam');
const ExamMark = require('../models/ExamMark');
const GradingScale = require('../models/GradingScale');
const Subject = require('../models/Subject');
const Class = require('../models/Class');
const Section = require('../models/Section');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const Institution = require('../models/Institution');
const { ApiError } = require('../middleware/error.middleware');
const { getInstitutionId, extractInstitutionId } = require('../utils/userUtils');

const DEFAULT_GRADING_RULES = [
  { grade: 'A+', minPercentage: 90, maxPercentage: 100, gpa: 4.0, remarks: 'Outstanding', isPass: true },
  { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gpa: 3.7, remarks: 'Excellent', isPass: true },
  { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gpa: 3.3, remarks: 'Very Good', isPass: true },
  { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gpa: 3.0, remarks: 'Good', isPass: true },
  { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gpa: 2.3, remarks: 'Satisfactory', isPass: true },
  { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gpa: 1.5, remarks: 'Pass', isPass: true },
  { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gpa: 0.0, remarks: 'Needs Improvement', isPass: false }
];

const sortStudents = (students) => {
  return [...students].sort((a, b) => {
    const rA = parseInt(a.rollNumber, 10);
    const rB = parseInt(b.rollNumber, 10);
    if (!isNaN(rA) && !isNaN(rB) && rA !== rB) return rA - rB;
    const rawA = String(a.rollNumber || '');
    const rawB = String(b.rollNumber || '');
    if (rawA !== rawB) return rawA.localeCompare(rawB);
    return String(a.personalDetails?.name || '').localeCompare(String(b.personalDetails?.name || ''));
  });
};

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
  return sorted[sorted.length - 1] || { grade: 'F', gpa: 0, remarks: '', isPass: false };
};

class ExaminationService {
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

  async getMetadata(filters = {}, currentUser) {
    let institutions = [];
    if (currentUser.role === 'super_admin') {
      institutions = await Institution.find({ isActive: { $ne: false } })
        .select('_id name code type logo address')
        .sort({ name: 1 })
        .lean();
    } else if (currentUser.role === 'organization_admin') {
      const orgId = currentUser.organization?._id || currentUser.organization;
      institutions = await Institution.find({ organization: orgId, isActive: { $ne: false } })
        .select('_id name code type logo address')
        .sort({ name: 1 })
        .lean();
    } else {
      const userInstId = getInstitutionId(currentUser);
      if (userInstId) {
        institutions = await Institution.find({ _id: userInstId })
          .select('_id name code type logo address')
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
    let exams = [];
    let gradingScale = null;

    if (resolvedInstId) {
      [classes, sections, subjects, exams, gradingScale] = await Promise.all([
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
        Exam.find({ institution: resolvedInstId })
          .select('_id name examType academicYear status startDate endDate classes')
          .sort({ startDate: -1, createdAt: -1 })
          .lean(),
        GradingScale.findOne({ institution: resolvedInstId }).lean()
      ]);
    }

    return {
      institutions,
      selectedInstitutionId: resolvedInstId ? resolvedInstId.toString() : null,
      classes,
      sections,
      subjects,
      exams,
      gradingScale: gradingScale || { name: 'Standard Grading Scale', rules: DEFAULT_GRADING_RULES, isVirtualDefault: true }
    };
  }

  // ==================== GRADING SCALE ====================

  async getGradingScale(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const scale = await GradingScale.findOne({ institution: institutionId }).lean();
    return scale || {
      institution: institutionId,
      name: 'Standard Grading Scale',
      rules: DEFAULT_GRADING_RULES,
      isVirtualDefault: true
    };
  }

  async saveGradingScale(data, currentUser) {
    const institutionId = await this.resolveInstitutionId(data.institution, currentUser);
    if (!Array.isArray(data.rules) || data.rules.length === 0) {
      throw new ApiError(400, 'Please provide at least one grading rule.');
    }

    const sanitizedRules = data.rules.map(r => {
      if (!r.grade || !String(r.grade).trim()) {
        throw new ApiError(400, 'Each grading rule must have a grade label.');
      }
      const minP = Number(r.minPercentage);
      const maxP = Number(r.maxPercentage);
      if (isNaN(minP) || isNaN(maxP) || minP < 0 || maxP > 100 || minP > maxP) {
        throw new ApiError(400, `Invalid percentage range for grade ${r.grade}.`);
      }
      return {
        grade: String(r.grade).trim(),
        minPercentage: minP,
        maxPercentage: maxP,
        gpa: Number(r.gpa) || 0,
        remarks: r.remarks ? String(r.remarks).trim() : '',
        isPass: r.isPass !== undefined ? Boolean(r.isPass) : true
      };
    });

    const userId = currentUser._id || currentUser.id;
    const saved = await GradingScale.findOneAndUpdate(
      { institution: institutionId },
      {
        $set: {
          name: data.name || 'Campus Grading Scale',
          rules: sanitizedRules,
          updatedBy: userId,
          updatedAt: new Date()
        },
        $setOnInsert: {
          institution: institutionId,
          createdBy: userId,
          createdAt: new Date()
        }
      },
      { new: true, upsert: true }
    ).lean();

    return saved;
  }

  // ==================== EXAMS & DATE SHEETS ====================

  async getExams(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const query = { institution: institutionId };
    if (filters.status) query.status = filters.status;
    if (filters.academicYear) query.academicYear = filters.academicYear;

    return Exam.find(query)
      .populate('classes', 'name code')
      .populate('dateSheet.class', 'name code')
      .populate('dateSheet.subject', 'name code totalMarks passingMarks')
      .populate('createdBy', 'name')
      .sort({ startDate: -1, createdAt: -1 })
      .lean();
  }

  async createExam(data, currentUser) {
    const institutionId = await this.resolveInstitutionId(data.institution, currentUser);
    const name = String(data.name || '').trim();
    const academicYear = String(data.academicYear || new Date().getFullYear()).trim();

    if (!name) throw new ApiError(400, 'Exam name is required.');

    const userId = currentUser._id || currentUser.id;
    const exam = await Exam.create({
      institution: institutionId,
      name,
      examType: data.examType || 'midterm',
      academicYear,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate ? new Date(data.endDate) : undefined,
      classes: Array.isArray(data.classes) ? data.classes.filter(id => mongoose.Types.ObjectId.isValid(id)) : [],
      status: data.status || 'scheduled',
      description: data.description || '',
      createdBy: userId,
      updatedBy: userId
    });

    return Exam.findById(exam._id)
      .populate('classes', 'name code')
      .populate('dateSheet.class', 'name code')
      .populate('dateSheet.subject', 'name code')
      .lean();
  }

  async updateExam(id, data, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Exam not found');
    const exam = await Exam.findById(id);
    if (!exam) throw new ApiError(404, 'Exam not found');

    await this.resolveInstitutionId(exam.institution, currentUser);

    if (data.name !== undefined) exam.name = String(data.name).trim();
    if (data.examType !== undefined) exam.examType = data.examType;
    if (data.academicYear !== undefined) exam.academicYear = String(data.academicYear).trim();
    if (data.startDate !== undefined) exam.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.endDate !== undefined) exam.endDate = data.endDate ? new Date(data.endDate) : null;
    if (Array.isArray(data.classes)) {
      exam.classes = data.classes.filter(cId => mongoose.Types.ObjectId.isValid(cId));
    }
    if (data.description !== undefined) exam.description = data.description;
    if (data.status !== undefined) {
      exam.status = data.status;
      if (data.status === 'published' && !exam.publishedAt) {
        exam.publishedAt = new Date();
        exam.publishedBy = currentUser._id || currentUser.id;
      }
    }

    if (Array.isArray(data.dateSheet)) {
      exam.dateSheet = data.dateSheet
        .filter(item => item.class && item.subject && item.examDate)
        .map(item => ({
          class: item.class,
          subject: item.subject,
          examDate: new Date(item.examDate),
          startTime: item.startTime || '09:00',
          endTime: item.endTime || '12:00',
          room: item.room || '',
          totalMarks: Number(item.totalMarks) || 100,
          passingMarks: Number(item.passingMarks) ?? 33
        }));
    }

    exam.updatedBy = currentUser._id || currentUser.id;
    await exam.save();

    return Exam.findById(exam._id)
      .populate('classes', 'name code')
      .populate('dateSheet.class', 'name code')
      .populate('dateSheet.subject', 'name code totalMarks passingMarks')
      .lean();
  }

  async deleteExam(id, currentUser) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Exam not found');
    const exam = await Exam.findById(id);
    if (!exam) throw new ApiError(404, 'Exam not found');

    await this.resolveInstitutionId(exam.institution, currentUser);

    const marksCount = await ExamMark.countDocuments({ exam: exam._id });
    if (marksCount > 0) {
      throw new ApiError(400, 'Cannot delete exam because student marks have already been entered for it.');
    }

    await Exam.findByIdAndDelete(id);
    return { message: 'Exam deleted successfully' };
  }

  // ==================== BULK MARKS ENTRY ====================

  async getMarksSheet(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const { examId, classId, sectionId, subjectId } = filters;

    if (!examId || !mongoose.Types.ObjectId.isValid(examId)) throw new ApiError(400, 'Please select a valid exam.');
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) throw new ApiError(400, 'Please select a valid class.');
    if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) throw new ApiError(400, 'Please select a valid subject.');

    const [exam, subject, gradingScale] = await Promise.all([
      Exam.findOne({ _id: examId, institution: institutionId }).lean(),
      Subject.findOne({ _id: subjectId, institution: institutionId }).lean(),
      GradingScale.findOne({ institution: institutionId }).lean()
    ]);

    if (!exam) throw new ApiError(404, 'Exam not found.');
    if (!subject) throw new ApiError(404, 'Subject not found.');

    const studentQuery = {
      institution: institutionId,
      class: new mongoose.Types.ObjectId(classId),
      status: 'enrolled',
      isActive: { $ne: false }
    };
    if (sectionId && sectionId !== 'all') {
      if (sectionId === 'unassigned') {
        studentQuery.$or = [{ section: null }, { section: { $exists: false } }];
      } else if (mongoose.Types.ObjectId.isValid(sectionId)) {
        studentQuery.section = new mongoose.Types.ObjectId(sectionId);
      }
    }

    const students = await Student.find(studentQuery)
      .select('_id rollNumber enrollmentNumber class section personalDetails.name guardianInfo.fatherName')
      .populate('section', 'name code')
      .lean();

    const sortedStudents = sortStudents(students);
    const studentIds = sortedStudents.map(s => s._id);

    const existingMarks = studentIds.length > 0
      ? await ExamMark.find({
          institution: institutionId,
          exam: exam._id,
          subject: subject._id,
          student: { $in: studentIds }
        }).lean()
      : [];

    const markMap = new Map();
    existingMarks.forEach(m => markMap.set(m.student.toString(), m));

    const dsItem = (exam.dateSheet || []).find(
      d => d.class?.toString() === classId && d.subject?.toString() === subjectId
    );
    const defaultTotalMarks = existingMarks[0]?.totalMarks || dsItem?.totalMarks || subject.totalMarks || 100;
    const defaultPassingMarks = existingMarks[0]?.passingMarks ?? dsItem?.passingMarks ?? subject.passingMarks ?? 33;
    const rules = gradingScale?.rules?.length ? gradingScale.rules : DEFAULT_GRADING_RULES;

    const rows = sortedStudents.map(st => {
      const m = markMap.get(st._id.toString());
      const obtained = m ? m.obtainedMarks : '';
      const isAbsent = m ? Boolean(m.isAbsent) : false;
      const pct = m && !isAbsent && m.totalMarks > 0
        ? Math.round((m.obtainedMarks / m.totalMarks) * 1000) / 10
        : null;
      const gradeObj = pct !== null ? resolveGradeFromRules(pct, rules) : null;

      return {
        studentId: st._id,
        rollNumber: st.rollNumber || '',
        enrollmentNumber: st.enrollmentNumber || '',
        studentName: st.personalDetails?.name || 'Unnamed',
        fatherName: st.guardianInfo?.fatherName || '',
        sectionName: st.section?.name || 'Unassigned',
        sectionId: st.section?._id || null,
        obtainedMarks: obtained,
        isAbsent,
        remarks: m ? (m.remarks || '') : '',
        isEntered: Boolean(m),
        percentage: pct,
        grade: isAbsent ? 'AB' : (gradeObj?.grade || '-')
      };
    });

    return {
      exam: { _id: exam._id, name: exam.name, examType: exam.examType, academicYear: exam.academicYear, status: exam.status },
      subject: { _id: subject._id, name: subject.name, code: subject.code },
      totalMarks: defaultTotalMarks,
      passingMarks: defaultPassingMarks,
      gradingRules: rules,
      rows
    };
  }

  async saveMarksSheet(payload = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(payload.institution, currentUser);
    const { examId, classId, sectionId, subjectId, records } = payload;

    if (!examId || !mongoose.Types.ObjectId.isValid(examId)) throw new ApiError(400, 'Invalid exam ID.');
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) throw new ApiError(400, 'Invalid class ID.');
    if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) throw new ApiError(400, 'Invalid subject ID.');
    if (!Array.isArray(records) || records.length === 0) {
      throw new ApiError(400, 'Please provide at least one student mark record.');
    }

    const totalMarks = Number(payload.totalMarks);
    const passingMarks = Number(payload.passingMarks ?? 0);
    if (!totalMarks || totalMarks <= 0) throw new ApiError(400, 'Total marks must be greater than 0.');
    if (passingMarks < 0 || passingMarks > totalMarks) {
      throw new ApiError(400, 'Passing marks must be between 0 and total marks.');
    }

    const studentIds = records
      .map(r => r.studentId)
      .filter(id => id && mongoose.Types.ObjectId.isValid(id));

    const validStudents = await Student.find({
      _id: { $in: studentIds },
      institution: institutionId,
      isActive: { $ne: false }
    })
      .select('_id class section')
      .lean();

    const studentMap = new Map();
    validStudents.forEach(s => studentMap.set(s._id.toString(), s));

    const userId = currentUser._id || currentUser.id;
    const now = new Date();
    const ops = [];

    for (const rec of records) {
      const sDoc = studentMap.get(String(rec.studentId));
      if (!sDoc) continue;

      const isAbsent = Boolean(rec.isAbsent);
      let obtained = 0;
      if (!isAbsent) {
        if (rec.obtainedMarks === '' || rec.obtainedMarks === null || rec.obtainedMarks === undefined) {
          continue; // skip blank unmarked rows
        }
        obtained = Number(rec.obtainedMarks);
        if (isNaN(obtained) || obtained < 0 || obtained > totalMarks) {
          throw new ApiError(400, `Obtained marks must be between 0 and ${totalMarks}.`);
        }
      }

      ops.push({
        updateOne: {
          filter: {
            institution: institutionId,
            exam: new mongoose.Types.ObjectId(examId),
            subject: new mongoose.Types.ObjectId(subjectId),
            student: sDoc._id
          },
          update: {
            $set: {
              class: sDoc.class || new mongoose.Types.ObjectId(classId),
              section: sDoc.section || (sectionId && sectionId !== 'all' && sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(sectionId) ? new mongoose.Types.ObjectId(sectionId) : null),
              obtainedMarks: obtained,
              totalMarks,
              passingMarks,
              isAbsent,
              remarks: rec.remarks ? String(rec.remarks).trim().slice(0, 300) : '',
              updatedBy: userId,
              updatedAt: now
            },
            $setOnInsert: {
              enteredBy: userId,
              createdAt: now
            }
          },
          upsert: true
        }
      });
    }

    if (ops.length === 0) {
      throw new ApiError(400, 'Please enter marks (or mark absent) for at least one student.');
    }

    await ExamMark.bulkWrite(ops, { ordered: false });

    return this.getMarksSheet(
      { institution: institutionId, examId, classId, sectionId, subjectId },
      currentUser
    );
  }

  // ==================== CONSOLIDATED GAZETTE & REPORT CARDS (DMCs) ====================

  async getReportCards(filters = {}, currentUser) {
    const institutionId = await this.resolveInstitutionId(filters.institution, currentUser);
    const { examId, classId, sectionId } = filters;

    if (!examId || !mongoose.Types.ObjectId.isValid(examId)) throw new ApiError(400, 'Please select an exam.');
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) throw new ApiError(400, 'Please select a class.');

    const [institution, exam, classDoc, sectionDoc, gradingScale] = await Promise.all([
      Institution.findById(institutionId).select('_id name code logo address').lean(),
      Exam.findOne({ _id: examId, institution: institutionId })
        .populate('dateSheet.subject', 'name code totalMarks passingMarks')
        .lean(),
      Class.findById(classId).select('_id name code').lean(),
      sectionId && sectionId !== 'all' && sectionId !== 'unassigned' && mongoose.Types.ObjectId.isValid(sectionId)
        ? Section.findById(sectionId).select('_id name code').lean()
        : null,
      GradingScale.findOne({ institution: institutionId }).lean()
    ]);

    if (!exam) throw new ApiError(404, 'Exam not found.');

    const studentQuery = {
      institution: institutionId,
      class: new mongoose.Types.ObjectId(classId),
      status: 'enrolled',
      isActive: { $ne: false }
    };
    if (sectionId && sectionId !== 'all') {
      if (sectionId === 'unassigned') {
        studentQuery.$or = [{ section: null }, { section: { $exists: false } }];
      } else if (mongoose.Types.ObjectId.isValid(sectionId)) {
        studentQuery.section = new mongoose.Types.ObjectId(sectionId);
      }
    }

    const students = await Student.find(studentQuery)
      .select('_id rollNumber enrollmentNumber class section personalDetails.name personalDetails.dateOfBirth guardianInfo.fatherName')
      .populate('section', 'name code')
      .lean();

    const sortedStudents = sortStudents(students);
    const studentIds = sortedStudents.map(s => s._id);

    const [marks, attendanceAgg] = await Promise.all([
      studentIds.length > 0
        ? ExamMark.find({
            institution: institutionId,
            exam: exam._id,
            student: { $in: studentIds }
          })
            .populate('subject', 'name code')
            .lean()
        : [],
      studentIds.length > 0
        ? Attendance.aggregate([
            { $match: { institution: institutionId, student: { $in: studentIds } } },
            {
              $group: {
                _id: { student: '$student', status: '$status' },
                count: { $sum: 1 }
              }
            }
          ])
        : []
    ]);

    // Build Attendance Summary Map
    const attMap = new Map();
    attendanceAgg.forEach(item => {
      const sId = item._id.student.toString();
      if (!attMap.has(sId)) attMap.set(sId, { totalMarked: 0, present: 0, absent: 0, late: 0, leave: 0, half_day: 0 });
      const b = attMap.get(sId);
      if (b[item._id.status] !== undefined) b[item._id.status] += item.count;
      b.totalMarked += item.count;
    });

    // Collect distinct subjects appearing in marks or dateSheet for this class
    const subjectMap = new Map();
    marks.forEach(m => {
      if (m.subject && m.subject._id) {
        subjectMap.set(m.subject._id.toString(), {
          _id: m.subject._id.toString(),
          name: m.subject.name,
          code: m.subject.code,
          totalMarks: m.totalMarks,
          passingMarks: m.passingMarks
        });
      }
    });
    (exam.dateSheet || []).forEach(d => {
      if (d.class?.toString() === classId && d.subject && d.subject._id) {
        const sid = d.subject._id.toString();
        if (!subjectMap.has(sid)) {
          subjectMap.set(sid, {
            _id: sid,
            name: d.subject.name,
            code: d.subject.code,
            totalMarks: d.totalMarks || d.subject.totalMarks || 100,
            passingMarks: d.passingMarks ?? d.subject.passingMarks ?? 33
          });
        }
      }
    });

    const subjectsList = Array.from(subjectMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const marksByStudent = new Map();
    marks.forEach(m => {
      const sId = m.student.toString();
      if (!marksByStudent.has(sId)) marksByStudent.set(sId, new Map());
      marksByStudent.get(sId).set(m.subject._id.toString(), m);
    });

    const rules = gradingScale?.rules?.length ? gradingScale.rules : DEFAULT_GRADING_RULES;

    const studentReports = sortedStudents.map(st => {
      const sId = st._id.toString();
      const sMarksMap = marksByStudent.get(sId) || new Map();

      let grandObtained = 0;
      let grandTotal = 0;
      let subjectsEntered = 0;
      let failedSubjects = 0;

      const subjectResults = subjectsList.map(sub => {
        const m = sMarksMap.get(sub._id);
        if (!m) {
          return {
            subjectId: sub._id,
            subjectName: sub.name,
            subjectCode: sub.code,
            entered: false,
            obtainedMarks: null,
            totalMarks: sub.totalMarks,
            passingMarks: sub.passingMarks,
            isAbsent: false,
            percentage: null,
            grade: '-',
            isPass: null,
            remarks: ''
          };
        }

        subjectsEntered++;
        grandTotal += m.totalMarks;
        if (!m.isAbsent) {
          grandObtained += m.obtainedMarks;
        }
        const pct = !m.isAbsent && m.totalMarks > 0
          ? Math.round((m.obtainedMarks / m.totalMarks) * 1000) / 10
          : 0;
        const gradeObj = m.isAbsent
          ? { grade: 'AB', gpa: 0, isPass: false, remarks: 'Absent' }
          : resolveGradeFromRules(pct, rules);
        const isPass = !m.isAbsent && m.obtainedMarks >= (m.passingMarks ?? 0) && gradeObj.isPass !== false;
        if (!isPass) failedSubjects++;

        return {
          subjectId: sub._id,
          subjectName: sub.name,
          subjectCode: sub.code,
          entered: true,
          obtainedMarks: m.isAbsent ? 0 : m.obtainedMarks,
          totalMarks: m.totalMarks,
          passingMarks: m.passingMarks,
          isAbsent: Boolean(m.isAbsent),
          percentage: pct,
          grade: m.isAbsent ? 'AB' : gradeObj.grade,
          isPass,
          remarks: m.remarks || gradeObj.remarks || ''
        };
      });

      const overallPercentage = grandTotal > 0
        ? Math.round((grandObtained / grandTotal) * 1000) / 10
        : null;
      const overallGradeObj = overallPercentage !== null ? resolveGradeFromRules(overallPercentage, rules) : null;
      const overallPassed = subjectsEntered > 0 && failedSubjects === 0 && overallGradeObj?.isPass !== false;

      const att = attMap.get(sId);
      let attendanceSummary = null;
      if (att && att.totalMarked > 0) {
        const eff = att.present + att.late + att.half_day * 0.5;
        attendanceSummary = {
          present: att.present + att.late,
          totalDays: att.totalMarked,
          percentage: Math.round((eff / att.totalMarked) * 1000) / 10
        };
      }

      return {
        studentId: sId,
        rollNumber: st.rollNumber || '',
        enrollmentNumber: st.enrollmentNumber || '',
        studentName: st.personalDetails?.name || 'Unnamed',
        fatherName: st.guardianInfo?.fatherName || '',
        sectionName: st.section?.name || 'Unassigned',
        subjectResults,
        subjectsEntered,
        failedSubjects,
        grandObtained,
        grandTotal,
        overallPercentage,
        overallGrade: overallGradeObj?.grade || '-',
        overallGpa: overallGradeObj?.gpa ?? 0,
        overallRemarks: overallGradeObj?.remarks || '',
        resultStatus: subjectsEntered === 0 ? 'Pending' : (overallPassed ? 'Pass' : 'Fail'),
        attendance: attendanceSummary,
        rank: null
      };
    });

    // Compute Position / Rank for students with entered marks (ties share same rank)
    const rankedCandidates = studentReports
      .filter(r => r.subjectsEntered > 0 && r.overallPercentage !== null)
      .sort((a, b) => {
        if (b.overallPercentage !== a.overallPercentage) return b.overallPercentage - a.overallPercentage;
        return b.grandObtained - a.grandObtained;
      });

    let currentRank = 0;
    let prevPct = null;
    let prevObt = null;
    rankedCandidates.forEach((r, idx) => {
      if (prevPct !== r.overallPercentage || prevObt !== r.grandObtained) {
        currentRank = idx + 1;
        prevPct = r.overallPercentage;
        prevObt = r.grandObtained;
      }
      r.rank = currentRank;
    });

    const evaluated = studentReports.filter(r => r.subjectsEntered > 0);
    const passedCount = evaluated.filter(r => r.resultStatus === 'Pass').length;
    const avgPercentage = evaluated.length > 0
      ? Math.round((evaluated.reduce((sum, r) => sum + (r.overallPercentage || 0), 0) / evaluated.length) * 10) / 10
      : 0;

    return {
      institution,
      exam: {
        _id: exam._id,
        name: exam.name,
        examType: exam.examType,
        academicYear: exam.academicYear,
        status: exam.status
      },
      class: classDoc,
      section: sectionDoc,
      gradingRules: rules,
      subjects: subjectsList,
      students: studentReports,
      summary: {
        totalStudents: studentReports.length,
        evaluatedStudents: evaluated.length,
        passedCount,
        failedCount: evaluated.length - passedCount,
        passPercentage: evaluated.length > 0 ? Math.round((passedCount / evaluated.length) * 1000) / 10 : 0,
        averagePercentage: avgPercentage
      }
    };
  }
}

module.exports = new ExaminationService();
