const mongoose = require('mongoose');

const timetableEntrySchema = new mongoose.Schema({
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
  dayOfWeek: {
    type: String,
    enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    required: [true, 'Please provide day of week']
  },
  periodNumber: {
    type: Number,
    required: [true, 'Please provide period number'],
    min: 1,
    max: 15
  },
  startTime: {
    type: String,
    required: [true, 'Please provide start time'],
    trim: true
  },
  endTime: {
    type: String,
    required: [true, 'Please provide end time'],
    trim: true
  },
  slotType: {
    type: String,
    enum: ['class', 'break', 'assembly'],
    default: 'class'
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    default: null
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  room: {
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

timetableEntrySchema.pre('save', function() {
  this.updatedAt = Date.now();
});

timetableEntrySchema.index(
  { institution: 1, class: 1, section: 1, dayOfWeek: 1, periodNumber: 1, academicYear: 1 },
  { unique: true }
);
timetableEntrySchema.index({ institution: 1, teacher: 1, dayOfWeek: 1 });

module.exports = mongoose.model('TimetableEntry', timetableEntrySchema);
