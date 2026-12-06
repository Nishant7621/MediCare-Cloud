const appointmentService = require('../services/appointmentService');
const { listQuerySchema } = require('../models/appointmentSchemas');
const { BadRequestError } = require('../utils/errors');

const appointmentController = {
  createSlot: async (req, res, next) => {
    try {
      const slot = await appointmentService.createSlot(req.user, req.body);
      return res.status(201).json({ success: true, data: slot });
    } catch (err) {
      return next(err);
    }
  },

  listSlots: async (req, res, next) => {
    try {
      const parsed = listQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return next(new BadRequestError('Invalid slot query parameters'));
      }
      const result = await appointmentService.listSlots({
        ...parsed.data,
        specialization: typeof req.query.specialization === 'string' ? req.query.specialization : undefined
      });
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  bookAppointment: async (req, res, next) => {
    try {
      const appt = await appointmentService.bookAppointment(req.user, req.body);
      return res.status(201).json({ success: true, data: appt });
    } catch (err) {
      return next(err);
    }
  },

  listAppointments: async (req, res, next) => {
    try {
      const parsed = listQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return next(new BadRequestError('Invalid appointment query parameters'));
      }
      const result = await appointmentService.listAppointments(req.user, parsed.data);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  getAppointmentDetails: async (req, res, next) => {
    try {
      const result = await appointmentService.getAppointmentDetails(req.user, req.params.id);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  updateStatus: async (req, res, next) => {
    try {
      const result = await appointmentService.updateAppointmentStatus(
        req.user,
        req.params.id,
        req.body
      );
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  addPrescription: async (req, res, next) => {
    try {
      const result = await appointmentService.addPrescription(req.user, req.params.id, req.body);
      return res.status(201).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = appointmentController;
