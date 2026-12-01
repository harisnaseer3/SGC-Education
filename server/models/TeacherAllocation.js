const mongoose = require('mongoose');

const teacherAllocationSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: [true, 'Please provide institution']
  },
  academicYear: {
    type: String,
    default: 'All',
    trim: true
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Please provide teacher']
  },
  class: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Class',
    required: [true, 'Please provide class']
  },
  section: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Section',
    default: null
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: [true, 'Please provide subject']
  },
  isClassTeacher: {
    type: Boolean,
    default: false
  },
  weeklyPeriods: {
    type: Number,
    default: 5,
    min: 0
  },
  remarks: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

teacherAllocationSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

teacherAllocationSchema.index(
  { institution: 1, teacher: 1, class: 1, section: 1, subject: 1, academicYear: 1 },
  { unique: true }
);
teacherAllocationSchema.index({ institution: 1, class: 1, section: 1 });
teacherAllocationSchema.index({ institution: 1, teacher: 1 });

module.exports = mongoose.model('TeacherAllocation', teacherAllocationSchema);
