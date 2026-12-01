const express = require('express');
const router = express.Router();
const academicOpsController = require('../../controllers/academicOps.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasGranularPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

router.use(authenticate);

router.get(
  '/metadata',
  hasGranularPermission(
    [PERMISSIONS.TEACHER_ALLOCATION.VIEW, PERMISSIONS.TEACHER_ALLOCATION.MANAGE],
    [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]
  ),
  academicOpsController.getMetadata
);

router.get(
  '/',
  hasGranularPermission(PERMISSIONS.TEACHER_ALLOCATION.VIEW, [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]),
  academicOpsController.getAllocations
);

router.post(
  '/',
  hasGranularPermission(PERMISSIONS.TEACHER_ALLOCATION.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.createAllocation
);

router.put(
  '/:id',
  hasGranularPermission(PERMISSIONS.TEACHER_ALLOCATION.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.updateAllocation
);

router.delete(
  '/:id',
  hasGranularPermission(PERMISSIONS.TEACHER_ALLOCATION.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.deleteAllocation
);

module.exports = router;
