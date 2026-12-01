const examinationService = require('../services/examination.service');
const { asyncHandler } = require('../middleware/error.middleware');

const getMetadata = asyncHandler(async (req, res) => {
  const data = await examinationService.getMetadata(req.query, req.user);
  res.json({ success: true, data });
});

const getGradingScale = asyncHandler(async (req, res) => {
  const data = await examinationService.getGradingScale(req.query, req.user);
  res.json({ success: true, data });
});

const saveGradingScale = asyncHandler(async (req, res) => {
  const data = await examinationService.saveGradingScale(req.body, req.user);
  res.json({ success: true, message: 'Grading scale saved successfully', data });
});

const getExams = asyncHandler(async (req, res) => {
  const data = await examinationService.getExams(req.query, req.user);
  res.json({ success: true, count: data.length, data });
});

const createExam = asyncHandler(async (req, res) => {
  const data = await examinationService.createExam(req.body, req.user);
  res.status(201).json({ success: true, message: 'Exam created successfully', data });
});

const updateExam = asyncHandler(async (req, res) => {
  const data = await examinationService.updateExam(req.params.id, req.body, req.user);
  res.json({ success: true, message: 'Exam updated successfully', data });
});

const deleteExam = asyncHandler(async (req, res) => {
  const result = await examinationService.deleteExam(req.params.id, req.user);
  res.json({ success: true, message: result.message });
});

const getMarksSheet = asyncHandler(async (req, res) => {
  const data = await examinationService.getMarksSheet(req.query, req.user);
  res.json({ success: true, data });
});

const saveMarksSheet = asyncHandler(async (req, res) => {
  const data = await examinationService.saveMarksSheet(req.body, req.user);
  res.json({ success: true, message: 'Marks saved successfully', data });
});

const getReportCards = asyncHandler(async (req, res) => {
  const data = await examinationService.getReportCards(req.query, req.user);
  res.json({ success: true, data });
});

module.exports = {
  getMetadata,
  getGradingScale,
  saveGradingScale,
  getExams,
  createExam,
  updateExam,
  deleteExam,
  getMarksSheet,
  saveMarksSheet,
  getReportCards
};
