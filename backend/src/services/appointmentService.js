const crypto = require('crypto');
const appointmentDao = require('../dao/appointmentDao');
const { ForbiddenError, NotFoundError, BadRequestError } = require('../utils/errors');

const appointmentService = {
  createSlot: async (actor, payload) => {
    const slotId = `SLT-${crypto.randomUUID().slice(0, 8)}`;
    return appointmentDao.createSlot({
      slotId,
      doctorId: actor.userId,
      doctorName: actor.fullName || actor.email,
      specialization: actor.specialization || 'General Medicine',
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      consultationFee: payload.consultationFee
    });
  },

  listSlots: async (query) => {
    return appointmentDao.listAvailableSlots(query);
  },

  bookAppointment: async (actor, payload) => {
    const slot = await appointmentDao.getSlotById(payload.doctorId, payload.date, payload.slotId);
    if (!slot) {
      throw new NotFoundError('Doctor slot not found');
    }

    const appointmentId = `APT-${crypto.randomUUID().slice(0, 8)}`;
    return appointmentDao.bookSlotTransaction({
      appointmentId,
      patientId: actor.userId,
      patientName: actor.fullName || actor.email,
      patientEmail: actor.email,
      doctorId: slot.doctorId,
      doctorName: slot.doctorName,
      specialization: slot.specialization,
      slotId: slot.slotId,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      reason: payload.reason,
      feeAmount: slot.consultationFee || 500
    });
  },

  listAppointments: async (actor, query) => {
    return appointmentDao.listAppointments({
      role: actor.role,
      userId: actor.userId,
      status: query.status,
      date: query.date,
      search: query.search,
      limit: query.limit,
      cursor: query.cursor
    });
  },

  getAppointmentDetails: async (actor, appointmentId) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }

    const isOwner =
      actor.role === 'ADMIN' ||
      appointment.patientId === actor.userId ||
      appointment.doctorId === actor.userId;
    if (!isOwner) {
      throw new ForbiddenError('You are not authorized to view this appointment');
    }

    const prescription = await appointmentDao.getPrescription(appointmentId);
    return { appointment, prescription };
  },

  updateAppointmentStatus: async (actor, appointmentId, { status, notes }) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }

    if (actor.role === 'PATIENT') {
      if (appointment.patientId !== actor.userId) {
        throw new ForbiddenError('Patients can only cancel their own appointments');
      }
      if (status !== 'CANCELLED') {
        throw new ForbiddenError('Patients may only cancel appointments');
      }
    } else if (actor.role === 'DOCTOR') {
      if (appointment.doctorId !== actor.userId) {
        throw new ForbiddenError('Doctors can only update appointments assigned to them');
      }
    }

    if (appointment.status === 'COMPLETED' && status === 'CANCELLED') {
      throw new BadRequestError('Completed appointments cannot be cancelled');
    }

    return appointmentDao.updateStatusTransaction({
      appointmentId,
      doctorId: appointment.doctorId,
      date: appointment.date,
      status,
      notes
    });
  },

  addPrescription: async (actor, appointmentId, payload) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    if (appointment.doctorId !== actor.userId && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Only the assigned doctor can prescribe for this appointment');
    }

    const prescription = await appointmentDao.savePrescription({
      appointmentId,
      doctorId: appointment.doctorId,
      patientId: appointment.patientId,
      diagnosis: payload.diagnosis,
      medications: payload.medications,
      instructions: payload.instructions
    });

    if (appointment.status !== 'COMPLETED') {
      await appointmentDao.updateStatusTransaction({
        appointmentId,
        doctorId: appointment.doctorId,
        date: appointment.date,
        status: 'COMPLETED',
        notes: 'Prescription issued'
      });
    }

    return prescription;
  }
};

module.exports = appointmentService;
