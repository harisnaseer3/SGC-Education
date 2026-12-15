const mongoose = require('mongoose');

const erpCancelledVoucherSchema = new mongoose.Schema(
  {
    voucherId: { type: String, required: true, unique: true, index: true },
    voucherNumber: { type: String, required: true, index: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, default: '' },
    institution: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', index: true },
    campusCode: { type: String, default: '' },
    issueDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    feeMonth: { type: String, required: true },
    feeHeads: {
      type: [
        {
          feeHeadId: String,
          code: String,
          head: String,
          amount: Number,
        },
      ],
      default: [],
    },
    discount: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    arrears: { type: Number, default: 0 },
    cancelledAt: { type: Date, default: Date.now },
    cancelReason: { type: String, default: 'Voucher cancelled' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ErpCancelledVoucher', erpCancelledVoucherSchema);
