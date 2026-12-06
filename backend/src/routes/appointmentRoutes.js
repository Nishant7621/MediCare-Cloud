const express = require('express');
const appointmentController = require('../controllers/appointmentController');
const reportController = require('../controllers/reportController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/rbacMiddleware');
const { validateBody } = require('../middlewares/validateMiddleware');
const { uploadSingleReport } = require('../middlewares/uploadMiddleware');
const {
  createSlotSchema,
  bookAppointmentSchema,
  updateStatusSchema,
  addPrescriptionSchema
} = require('../models/appointmentSchemas');

const router = express.Router();

router.use(authMiddleware);

router.get('/slots', appointmentController.listSlots);
router.post(
  '/slots',
  requireRole('DOCTOR', 'ADMIN'),
  validateBody(createSlotSchema),
  appointmentController.createSlot
);

router.get('/', appointmentController.listAppointments);
router.post(
  '/',
  requireRole('PATIENT'),
  validateBody(bookAppointmentSchema),
  appointmentController.bookAppointment
);

router.get('/:id', appointmentController.getAppointmentDetails);
router.patch(
  '/:id/status',
  requireRole('PATIENT', 'DOCTOR', 'ADMIN'),
  validateBody(updateStatusSchema),
  appointmentController.updateStatus
);

router.post(
  '/:id/prescription',
  requireRole('DOCTOR', 'ADMIN'),
  validateBody(addPrescriptionSchema),
  appointmentController.addPrescription
);

router.post(
  '/:id/reports',
  requireRole('PATIENT', 'ADMIN'),
  uploadSingleReport,
  reportController.uploadReport
);
router.get('/:id/reports', reportController.listReports);
router.get('/:id/reports/:reportId/download', reportController.getDownloadUrl);

module.exports = router;
