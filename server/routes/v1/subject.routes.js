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
    [PERMISSIONS.SUBJECTS.VIEW, PERMISSIONS.SUBJECTS.CREATE, PERMISSIONS.SUBJECTS.EDIT],
    [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]
  ),
  academicOpsController.getMetadata
);

router.get(
  '/',
  hasGranularPermission(PERMISSIONS.SUBJECTS.VIEW, [PERMISSIONS.ACADEMIC.MANAGE, PERMISSIONS.ACADEMIC.VIEW]),
  academicOpsController.getSubjects
);

router.post(
  '/',
  hasGranularPermission(PERMISSIONS.SUBJECTS.CREATE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.createSubject
);

router.put(
  '/:id',
  hasGranularPermission(PERMISSIONS.SUBJECTS.EDIT, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.updateSubject
);

router.delete(
  '/:id',
  hasGranularPermission(PERMISSIONS.SUBJECTS.DELETE, [PERMISSIONS.ACADEMIC.MANAGE]),
  academicOpsController.deleteSubject
);

module.exports = router;
