const express = require('express');
const router = express.Router();
const attendanceController = require('../../controllers/attendance.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasGranularPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

/**
 * Attendance Routes - API v1
 * Base path: /api/v1/attendance
 */

router.use(authenticate);

// Filter dropdowns
router.get(
  '/filters',
  hasGranularPermission(
    [
      PERMISSIONS.ATTENDANCE.VIEW,
      PERMISSIONS.ATTENDANCE.MARK,
      PERMISSIONS.ATTENDANCE.REGISTER,
      PERMISSIONS.ATTENDANCE.OVERVIEW
    ],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.getFilterOptions
);

// Daily attendance sheet
router.get(
  '/sheet',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.getAttendanceSheet
);

// Monthly register & low attendance report
router.get(
  '/register',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.REGISTER],
    [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.getMonthlyRegister
);

// Campus-wide daily overview
router.get(
  '/overview',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.OVERVIEW],
    [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.getDailyOverview
);

// Individual student attendance history
router.get(
  '/student/:studentId',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.REGISTER, PERMISSIONS.ADMISSIONS.VIEW],
    [PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.getStudentAttendance
);

// Mark / update attendance
router.post(
  '/mark',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.MARK],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.markBulkAttendance
);

// Clear attendance sheet
router.delete(
  '/sheet',
  hasGranularPermission(
    [PERMISSIONS.ATTENDANCE.DELETE],
    [PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]
  ),
  attendanceController.deleteAttendanceSheet
);

module.exports = router;
