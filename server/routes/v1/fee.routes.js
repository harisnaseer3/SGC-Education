const express = require('express');
const router = express.Router();
const feeController = require('../../controllers/fee.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { isAdmin, hasPermission, hasAnyPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure uploads directory exists
const reconDir = 'public/uploads/reconciliations';
if (!fs.existsSync(reconDir)) {
  fs.mkdirSync(reconDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, reconDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'recon-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

/**
 * Fee Routes - API v1
 * Base path: /api/v1/fees
 */

// All routes require authentication
router.use(authenticate);

// Fee structure routes
router.get('/structures/matrix', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_STRUCTURE, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeController.getFeeStructureMatrix);
router.get('/structures/class/:classId', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_STRUCTURE, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.getFeeStructureByClass);
router.post('/structures/bulk-save', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_STRUCTURE), feeController.bulkSaveFeeStructure);
router.post('/bulk-update', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.EDIT_VOUCHER, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.bulkUpdateStudentFees);

// Student fee assignment routes
router.get('/students/without-fee-structure', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.getStudentsWithoutFeeStructure);
router.post('/assign-structure', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.EDIT_VOUCHER, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.assignFeeStructure);
router.put('/update-structure', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.EDIT_VOUCHER, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.updateFeeStructure);
router.get('/student-fees', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.VIEW_VOUCHER, PERMISSIONS.FEES.PRINT_VOUCHER, PERMISSIONS.FEES.PAGE_PRINT_VOUCHER, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT, PERMISSIONS.FEES.PAGE_RECEIPT, PERMISSIONS.FEES.PAGE_REPORTS, PERMISSIONS.FEES.PAGE_VOUCHER_GENERATION, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeController.getStudentFees);
router.get('/student-ledger/:studentId', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.VIEW_VOUCHER, PERMISSIONS.FEES.PRINT_VOUCHER, PERMISSIONS.FEES.PAGE_PRINT_VOUCHER, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT, PERMISSIONS.FEES.PAGE_RECEIPT, PERMISSIONS.FEES.PAGE_REPORTS), feeController.getStudentLedger);
router.post('/generate-vouchers', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.GENERATE_VOUCHER, PERMISSIONS.FEES.PAGE_VOUCHER_GENERATION), feeController.generateVouchers);

// Payment routes
router.get('/check-transaction', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.SUBMIT_VOUCHER, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT), feeController.checkTransactionId);
router.get('/check-transaction/:transactionId', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.SUBMIT_VOUCHER, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT), feeController.checkTransactionId);
router.post('/record-payment', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.SUBMIT_VOUCHER, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT), feeController.recordPayment);
router.get('/outstanding-balances', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_REPORTS, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT), feeController.getOutstandingBalances);
router.get('/payments', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_RECEIPT, PERMISSIONS.FEES.PAGE_REPORTS, PERMISSIONS.FEES.PAGE_FEE_DEPOSIT), feeController.getPayments);
router.delete('/payments/bulk', hasAnyPermission(PERMISSIONS.FEES.DELETE, PERMISSIONS.FEES.DELETE_VOUCHER), feeController.bulkReversePayments);
router.delete('/payments/:paymentId', hasAnyPermission(PERMISSIONS.FEES.DELETE, PERMISSIONS.FEES.DELETE_VOUCHER), feeController.reversePayment);

// Voucher routes
router.delete('/vouchers', hasAnyPermission(PERMISSIONS.FEES.DELETE, PERMISSIONS.FEES.DELETE_VOUCHER), feeController.deleteVoucher);
router.put('/vouchers/dates', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.UPDATE_VOUCHER_DATES), feeController.updateVoucherDates);

// Suspense management routes
router.get('/suspense', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_SUSPENSE), feeController.getSuspenseEntries);
router.post('/suspense', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_SUSPENSE), feeController.recordSuspenseEntry);
router.post('/suspense/reconcile', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_SUSPENSE), feeController.reconcileSuspenseEntry);
router.delete('/suspense/:id', hasAnyPermission(PERMISSIONS.FEES.DELETE, PERMISSIONS.FEES.DELETE_VOUCHER), feeController.deleteSuspenseEntry);

// Monthly Reconciliation routes
router.get('/monthly-reconciliations', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_REPORTS), feeController.getMonthlyReconciliations);
router.post('/monthly-reconciliations', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_REPORTS), feeController.saveMonthlyReconciliation);
router.post('/monthly-reconciliations/:monthKey/attachment', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_REPORTS), upload.single('attachment'), feeController.uploadReconciliationAttachment);
router.delete('/monthly-reconciliations/:monthKey/attachment', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_REPORTS), feeController.removeReconciliationAttachment);

module.exports = router;
