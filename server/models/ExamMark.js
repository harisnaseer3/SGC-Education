const mongoose = require('mongoose');

const examMarkSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: true
  },
  exam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exam',
    required: true
  },
  class: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Class',
    required: true
  },
  section: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Section',
    default: null
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: true
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true
  },
  obtainedMarks: {
    type: Number,
    default: 0,
    min: 0
  },
  totalMarks: {
    type: Number,
    required: true,
    min: 1
  },
  passingMarks: {
    type: Number,
    default: 33,
    min: 0
  },
  isAbsent: {
    type: Boolean,
    default: false
  },
  remarks: {
    type: String,
    trim: true,
    maxlength: 300
  },
  enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

examMarkSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

examMarkSchema.index(
  { institution: 1, exam: 1, subject: 1, student: 1 },
  { unique: true }
);
examMarkSchema.index({ institution: 1, exam: 1, class: 1, section: 1 });

module.exports = mongoose.model('ExamMark', examMarkSchema);
