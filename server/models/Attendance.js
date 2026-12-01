const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: [true, 'Please provide institution']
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
  academicYear: {
    type: String,
    trim: true
  },
  dateKey: {
    type: String,
    required: [true, 'Please provide attendance date (YYYY-MM-DD)'],
    match: [/^\d{4}-\d{2}-\d{2}$/, 'dateKey must be in YYYY-MM-DD format']
  },
  date: {
    type: Date,
    required: [true, 'Please provide attendance date']
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: [true, 'Please provide student']
  },
  status: {
    type: String,
    enum: ['present', 'absent', 'late', 'leave', 'half_day'],
    required: [true, 'Please provide attendance status'],
    default: 'present'
  },
  remarks: {
    type: String,
    trim: true,
    maxlength: 300
  },
  markedBy: {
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

attendanceSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

// Prevent duplicate attendance record for the same student on the same day
attendanceSchema.index({ institution: 1, student: 1, dateKey: 1 }, { unique: true });

// Fast lookup for class/section daily sheets & monthly registers
attendanceSchema.index({ institution: 1, class: 1, section: 1, dateKey: 1 });
attendanceSchema.index({ institution: 1, dateKey: 1 });
attendanceSchema.index({ student: 1, dateKey: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
