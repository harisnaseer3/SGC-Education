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
    [PERMISSIONS.TIMETABLE.VIEW, PERMISSIONS.TIMETABLE.MANAGE],
    [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]
  ),
  academicOpsController.getMetadata
);

router.get(
  '/',
  hasGranularPermission(PERMISSIONS.TIMETABLE.VIEW, [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]),
  academicOpsController.getTimetable
);

router.post(
  '/',
  hasGranularPermission(PERMISSIONS.TIMETABLE.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.saveTimetableEntry
);

router.delete(
  '/:id',
  hasGranularPermission(PERMISSIONS.TIMETABLE.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.deleteTimetableEntry
);

module.exports = router;
