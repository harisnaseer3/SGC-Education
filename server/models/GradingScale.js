const mongoose = require('mongoose');

const gradingRuleSchema = new mongoose.Schema({
  grade: { type: String, required: true, trim: true },
  minPercentage: { type: Number, required: true, min: 0, max: 100 },
  maxPercentage: { type: Number, required: true, min: 0, max: 100 },
  gpa: { type: Number, default: 0, min: 0, max: 4 },
  remarks: { type: String, trim: true, default: '' },
  isPass: { type: Boolean, default: true }
}, { _id: false });

const gradingScaleSchema = new mongoose.Schema({
  institution: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institution',
    required: true
  },
  name: {
    type: String,
    default: 'Standard Grading Scale',
    trim: true
  },
  rules: {
    type: [gradingRuleSchema],
    default: []
  },
  isDefault: {
    type: Boolean,
    default: true
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

gradingScaleSchema.pre('save', function() {
  this.updatedAt = Date.now();
});

gradingScaleSchema.index({ institution: 1 }, { unique: true });

module.exports = mongoose.model('GradingScale', gradingScaleSchema);
