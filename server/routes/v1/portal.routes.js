const express = require('express');
const router = express.Router();
const portalController = require('../../controllers/portal.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasGranularPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

router.use(authenticate);

router.get('/students', hasGranularPermission(PERMISSIONS.PORTAL.VIEW), portalController.getLinkedStudents);
router.get('/overview', hasGranularPermission(PERMISSIONS.PORTAL.VIEW), portalController.getOverview);
router.get('/attendance', hasGranularPermission(PERMISSIONS.PORTAL.ATTENDANCE), portalController.getAttendance);
router.get('/fees', hasGranularPermission(PERMISSIONS.PORTAL.FEES), portalController.getFees);
router.get('/results', hasGranularPermission(PERMISSIONS.PORTAL.RESULTS), portalController.getResults);
router.get('/timetable', hasGranularPermission(PERMISSIONS.PORTAL.TIMETABLE), portalController.getTimetable);
router.get('/profile', hasGranularPermission(PERMISSIONS.PORTAL.PROFILE), portalController.getProfile);

module.exports = router;
