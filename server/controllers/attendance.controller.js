const attendanceService = require('../services/attendance.service');
const { asyncHandler } = require('../middleware/error.middleware');

/**
 * Attendance Controller - Handles HTTP requests for student attendance management
 */

/**
 * @route   GET /api/v1/attendance/filters
 * @desc    Get institutions, classes, and sections for attendance filters
 * @access  Private
 */
const getFilterOptions = asyncHandler(async (req, res) => {
  const data = await attendanceService.getFilterOptions(req.query, req.user);
  res.json({
    success: true,
    data
  });
});

/**
 * @route   GET /api/v1/attendance/sheet
 * @desc    Get daily attendance sheet for a class/section/date
 * @access  Private
 */
const getAttendanceSheet = asyncHandler(async (req, res) => {
  const data = await attendanceService.getAttendanceSheet(req.query, req.user);
  res.json({
    success: true,
    data
  });
});

/**
 * @route   POST /api/v1/attendance/mark
 * @desc    Bulk mark/update attendance for a class/section/date
 * @access  Private (Teacher, Admin, Super Admin)
 */
const markBulkAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.markBulkAttendance(req.body, req.user);
  res.json({
    success: true,
    message: 'Attendance saved successfully',
    data
  });
});

/**
 * @route   DELETE /api/v1/attendance/sheet
 * @desc    Clear attendance records for a class/section/date
 * @access  Private (Teacher, Admin, Super Admin)
 */
const deleteAttendanceSheet = asyncHandler(async (req, res) => {
  const data = await attendanceService.deleteAttendanceSheet(req.query, req.user);
  res.json({
    success: true,
    message: `Cleared ${data.deletedCount} attendance record(s) for ${data.dateKey}`,
    data
  });
});

/**
 * @route   GET /api/v1/attendance/register
 * @desc    Get monthly attendance register matrix & low-attendance list
 * @access  Private
 */
const getMonthlyRegister = asyncHandler(async (req, res) => {
  const data = await attendanceService.getMonthlyRegister(req.query, req.user);
  res.json({
    success: true,
    data
  });
});

/**
 * @route   GET /api/v1/attendance/overview
 * @desc    Get campus-wide daily attendance overview
 * @access  Private
 */
const getDailyOverview = asyncHandler(async (req, res) => {
  const data = await attendanceService.getDailyOverview(req.query, req.user);
  res.json({
    success: true,
    data
  });
});

/**
 * @route   GET /api/v1/attendance/student/:studentId
 * @desc    Get attendance history and summary for a single student
 * @access  Private
 */
const getStudentAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.getStudentAttendance(req.params.studentId, req.query, req.user);
  res.json({
    success: true,
    data
  });
});

module.exports = {
  getFilterOptions,
  getAttendanceSheet,
  markBulkAttendance,
  deleteAttendanceSheet,
  getMonthlyRegister,
  getDailyOverview,
  getStudentAttendance
};
