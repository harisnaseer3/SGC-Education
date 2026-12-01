const express = require('express');
const router = express.Router();
const {
  processStudentOperation,
  getStudentPromotionHistory,
  getAllPromotions
} = require('../../controllers/studentPromotion.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasGranularPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

// All routes require authentication
router.use(authenticate);

// Require granular student promotion permission (fallback to academic:manage for non-custom roles)
router.use(
  hasGranularPermission(PERMISSIONS.EXAMINATIONS.PROMOTE_STUDENTS, [PERMISSIONS.ACADEMIC.MANAGE])
);

router.post('/', processStudentOperation);
router.get('/', getAllPromotions);
router.get('/student/:studentId', getStudentPromotionHistory);

module.exports = router;

