const express = require('express');
const router = express.Router();
const feeHeadController = require('../../controllers/feeHead.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasAnyPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

/**
 * Fee Head Routes - API v1
 * Base path: /api/v1/fee-heads
 */

// All routes require authentication
router.use(authenticate);

// Routes accessible by users with fee view permission
router.get('/', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS, PERMISSIONS.FEES.PAGE_FEE_STRUCTURE, PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE), feeHeadController.getFeeHeads);
router.get('/priorities/available', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.getAvailablePriorities);
router.get('/:id', hasAnyPermission(PERMISSIONS.FEES.VIEW, PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.getFeeHeadById);

// Admin/finance manager routes - requiring fee manage permission
router.post('/', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.createFeeHead);
router.put('/:id', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.updateFeeHead);
router.put('/:id/reactivate', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.reactivateFeeHead);
router.delete('/:id', hasAnyPermission(PERMISSIONS.FEES.MANAGE, PERMISSIONS.FEES.PAGE_FEE_HEADS), feeHeadController.deleteFeeHead);

module.exports = router;
