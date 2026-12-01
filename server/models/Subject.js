const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: [true, 'Please provide institution']
  },
  name: {
    type: String,
    required: [true, 'Please provide subject name'],
    trim: true
  },
  code: {
    type: String,
    required: [true, 'Please provide subject code'],
    uppercase: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['core', 'elective', 'practical', 'activity'],
    default: 'core'
  },
  classes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Class'
  }],
  totalMarks: {
    type: Number,
    default: 100,
    min: 0
  },
  passingMarks: {
    type: Number,
    default: 33,
    min: 0
  },
  description: {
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

subjectSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

subjectSchema.index({ institution: 1, code: 1 }, { unique: true });
subjectSchema.index({ institution: 1, isActive: 1 });

module.exports = mongoose.model('Subject', subjectSchema);
