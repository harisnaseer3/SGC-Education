const academicOpsService = require('../services/academicOps.service');
const { asyncHandler } = require('../middleware/error.middleware');

const getMetadata = asyncHandler(async (req, res) => {
  const data = await academicOpsService.getMetadata(req.query, req.user);
  res.json({ success: true, data });
});

// Subjects
const getSubjects = asyncHandler(async (req, res) => {
  const data = await academicOpsService.getSubjects(req.query, req.user);
  res.json({ success: true, count: data.length, data });
});

const createSubject = asyncHandler(async (req, res) => {
  const data = await academicOpsService.createSubject(req.body, req.user);
  res.status(201).json({ success: true, message: 'Subject created successfully', data });
});

const updateSubject = asyncHandler(async (req, res) => {
  const data = await academicOpsService.updateSubject(req.params.id, req.body, req.user);
  res.json({ success: true, message: 'Subject updated successfully', data });
});

const deleteSubject = asyncHandler(async (req, res) => {
  const result = await academicOpsService.deleteSubject(req.params.id, req.user);
  res.json({ success: true, message: result.message });
});

// Teacher Allocations
const getAllocations = asyncHandler(async (req, res) => {
  const data = await academicOpsService.getAllocations(req.query, req.user);
  res.json({ success: true, count: data.length, data });
});

const createAllocation = asyncHandler(async (req, res) => {
  const data = await academicOpsService.createAllocation(req.body, req.user);
  res.status(201).json({ success: true, message: 'Teacher allocated successfully', data });
});

const updateAllocation = asyncHandler(async (req, res) => {
  const data = await academicOpsService.updateAllocation(req.params.id, req.body, req.user);
  res.json({ success: true, message: 'Allocation updated successfully', data });
});

const deleteAllocation = asyncHandler(async (req, res) => {
  const result = await academicOpsService.deleteAllocation(req.params.id, req.user);
  res.json({ success: true, message: result.message });
});

// Timetable
const getTimetable = asyncHandler(async (req, res) => {
  const data = await academicOpsService.getTimetable(req.query, req.user);
  res.json({ success: true, data });
});

const saveTimetableEntry = asyncHandler(async (req, res) => {
  const data = await academicOpsService.saveTimetableEntry(req.body, req.user);
  res.json({ success: true, message: 'Timetable slot saved successfully', data });
});

const deleteTimetableEntry = asyncHandler(async (req, res) => {
  const result = await academicOpsService.deleteTimetableEntry(req.params.id, req.user);
  res.json({ success: true, message: result.message });
});

module.exports = {
  getMetadata,
  getSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getAllocations,
  createAllocation,
  updateAllocation,
  deleteAllocation,
  getTimetable,
  saveTimetableEntry,
  deleteTimetableEntry
};
