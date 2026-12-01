const portalService = require('../services/portal.service');
const { HTTP_STATUS } = require('../utils/constants');

const sendSuccess = (res, data) =>
  res.status(HTTP_STATUS.OK).json({ success: true, data });

exports.getLinkedStudents = async (req, res, next) => {
  try {
    const data = await portalService.getLinkedStudents(req.user, req.query.studentId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getOverview = async (req, res, next) => {
  try {
    const data = await portalService.getOverview(req.user, req.query.studentId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getAttendance = async (req, res, next) => {
  try {
    const data = await portalService.getAttendance(req.user, req.query.studentId, {
      month: req.query.month,
      year: req.query.year,
    });
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getFees = async (req, res, next) => {
  try {
    const data = await portalService.getFees(req.user, req.query.studentId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getResults = async (req, res, next) => {
  try {
    const data = await portalService.getResults(req.user, req.query.studentId, req.query.examId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getTimetable = async (req, res, next) => {
  try {
    const data = await portalService.getTimetable(req.user, req.query.studentId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const data = await portalService.getProfile(req.user, req.query.studentId);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
