const express = require('express');
const router = express.Router();
const examinationController = require('../../controllers/examination.controller');
const { authenticate } = require('../../middleware/auth.middleware');
const { hasGranularPermission } = require('../../middleware/rbac.middleware');
const { PERMISSIONS } = require('../../utils/constants');

router.use(authenticate);

// Shared metadata
router.get(
  '/metadata',
  hasGranularPermission(
    [
      PERMISSIONS.EXAMINATIONS.VIEW_EXAMS,
      PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS,
      PERMISSIONS.EXAMINATIONS.ENTER_MARKS,
      PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS,
      PERMISSIONS.EXAMINATIONS.MANAGE_GRADES
    ],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.getMetadata
);

// Grading Scale
router.get(
  '/grading-scale',
  hasGranularPermission(
    [PERMISSIONS.EXAMINATIONS.MANAGE_GRADES, PERMISSIONS.EXAMINATIONS.VIEW_EXAMS, PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.getGradingScale
);

router.put(
  '/grading-scale',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.MANAGE_GRADES,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.saveGradingScale
);

// Exams & Date Sheets
router.get(
  '/exams',
  hasGranularPermission(
    [PERMISSIONS.EXAMINATIONS.VIEW_EXAMS, PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS, PERMISSIONS.EXAMINATIONS.ENTER_MARKS, PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.getExams
);

router.post(
  '/exams',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.createExam
);

router.put(
  '/exams/:id',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.updateExam
);

router.delete(
  '/exams/:id',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.deleteExam
);

// Bulk Marks Entry
router.get(
  '/marks-sheet',
  hasGranularPermission(
    [PERMISSIONS.EXAMINATIONS.ENTER_MARKS, PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS],
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.getMarksSheet
);

router.post(
  '/marks-sheet',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.ENTER_MARKS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.saveMarksSheet
);

// Report Cards & Class Gazette
router.get(
  '/report-cards',
  hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  ),
  examinationController.getReportCards
);

module.exports = router;
