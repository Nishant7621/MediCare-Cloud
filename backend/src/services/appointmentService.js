const crypto = require('crypto');
const appointmentDao = require('../dao/appointmentDao');
const auditDao = require('../dao/auditDao');
const realtimeService = require('./realtimeService');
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
    const appointment = await appointmentDao.bookSlotTransaction({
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

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'APPOINTMENT_BOOKED',
        entityType: 'APPOINTMENT',
        entityId: appointmentId,
        details: { doctorId: slot.doctorId, date: slot.date, startTime: slot.startTime }
      }),
      realtimeService.notifyUserRealtime({
        userId: slot.doctorId,
        title: 'New Appointment Booked',
        message: `${actor.fullName || actor.email} booked ${slot.date} at ${slot.startTime}.`,
        type: 'APPOINTMENT_BOOKED',
        entityId: appointmentId,
        eventPayload: { appointmentId, status: 'PENDING', date: slot.date },
        sendEmailAlert: false
      }),
      realtimeService.notifyUserRealtime({
        userId: actor.userId,
        email: actor.email,
        title: 'Appointment Request Received',
        message: `Your appointment with ${slot.doctorName} on ${slot.date} at ${slot.startTime} is pending confirmation.`,
        type: 'APPOINTMENT_BOOKED',
        entityId: appointmentId,
        eventPayload: { appointmentId, status: 'PENDING', date: slot.date }
      })
    ]);

    return appointment;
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

    const updated = await appointmentDao.updateStatusTransaction({
      appointmentId,
      doctorId: appointment.doctorId,
      date: appointment.date,
      status,
      notes
    });

    const recipientUserId = actor.role === 'PATIENT' ? appointment.doctorId : appointment.patientId;
    const recipientEmail = actor.role === 'PATIENT' ? null : appointment.patientEmail;

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'APPOINTMENT_STATUS_UPDATED',
        entityType: 'APPOINTMENT',
        entityId: appointmentId,
        details: { previousStatus: appointment.status, newStatus: status }
      }),
      realtimeService.notifyUserRealtime({
        userId: recipientUserId,
        email: recipientEmail,
        title: `Appointment ${status}`,
        message: `Appointment ${appointmentId} on ${appointment.date} is now ${status}.`,
        type: 'APPOINTMENT_STATUS_UPDATED',
        entityId: appointmentId,
        eventPayload: { appointmentId, status, date: appointment.date },
        sendEmailAlert: Boolean(recipientEmail)
      })
    ]);

    return updated;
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

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'PRESCRIPTION_ISSUED',
        entityType: 'PRESCRIPTION',
        entityId: appointmentId,
        details: { patientId: appointment.patientId, diagnosis: payload.diagnosis }
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.patientId,
        email: appointment.patientEmail,
        title: 'Digital Prescription Ready',
        message: `Dr. ${appointment.doctorName || 'Your doctor'} issued your prescription for appointment ${appointmentId}.`,
        type: 'PRESCRIPTION_ISSUED',
        entityId: appointmentId,
        eventPayload: { appointmentId, status: 'COMPLETED' },
        sendEmailAlert: Boolean(appointment.patientEmail)
      })
    ]);

    return prescription;
  }
};

module.exports = appointmentService;
