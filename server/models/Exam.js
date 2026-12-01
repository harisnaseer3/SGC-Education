const mongoose = require('mongoose');

const dateSheetItemSchema = new mongoose.Schema({
  class: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Class',
    required: true
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: true
  },
  examDate: {
    type: Date,
    required: true
  },
  startTime: {
    type: String,
    trim: true,
    default: '09:00'
  },
  endTime: {
    type: String,
    trim: true,
    default: '12:00'
  },
  room: {
    type: String,
    trim: true,
    default: ''
  },
  totalMarks: {
    type: Number,
    default: 100,
    min: 1
  },
  passingMarks: {
    type: Number,
    default: 33,
    min: 0
  }
}, { _id: true });

const examSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: [true, 'Please provide institution']
  },
  name: {
    type: String,
    required: [true, 'Please provide exam name'],
    trim: true
  },
  examType: {
    type: String,
    enum: ['monthly_test', 'midterm', 'final', 'annual', 'quiz', 'practical', 'other'],
    default: 'midterm'
  },
  academicYear: {
    type: String,
    required: [true, 'Please provide academic year'],
    trim: true
  },
  startDate: { type: Date },
  endDate: { type: Date },
  classes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Class'
  }],
  status: {
    type: String,
    enum: ['draft', 'scheduled', 'completed', 'published'],
    default: 'scheduled'
  },
  description: {
    type: String,
    trim: true
  },
  dateSheet: {
    type: [dateSheetItemSchema],
    default: []
  },
  publishedAt: { type: Date },
  publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

examSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

examSchema.index({ institution: 1, academicYear: 1, status: 1 });
examSchema.index({ institution: 1, startDate: -1 });

module.exports = mongoose.model('Exam', examSchema);
