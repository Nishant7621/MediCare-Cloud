const crypto = require('crypto');
const { PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { s3Client } = require('../config/aws');
const config = require('../config/env');
const appointmentDao = require('../dao/appointmentDao');
const reportDao = require('../dao/reportDao');
const auditDao = require('../dao/auditDao');
const realtimeService = require('./realtimeService');
const { validateUploadedFile } = require('../utils/fileValidator');
const { ForbiddenError, NotFoundError } = require('../utils/errors');

const PRESIGNED_TTL_SECONDS = 300;

const assertAppointmentAccess = (actor, appointment) => {
  const allowed =
    actor.role === 'ADMIN' ||
    appointment.patientId === actor.userId ||
    appointment.doctorId === actor.userId;

  if (!allowed) {
    throw new ForbiddenError('Access denied: you do not have permission for this appointment report');
  }
};

const reportService = {
  uploadReport: async (actor, appointmentId, file) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }

    if (actor.role !== 'ADMIN' && appointment.patientId !== actor.userId) {
      throw new ForbiddenError('Only the appointment patient can upload medical reports');
    }

    const validated = validateUploadedFile(file);
    const reportId = `RPT-${crypto.randomUUID().slice(0, 8)}`;
    const s3Key = `reports/${appointmentId}/${reportId}-${validated.safeName}`;

    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.s3BucketName,
        Key: s3Key,
        Body: file.buffer,
        ContentType: validated.mimeType,
        ServerSideEncryption: 'AES256',
        Metadata: {
          appointmentId,
          patientId: appointment.patientId
        }
      })
    );

    const report = await reportDao.saveReportMeta({
      reportId,
      appointmentId,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      fileName: validated.safeName,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      s3Key
    });

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'REPORT_UPLOADED',
        entityType: 'REPORT',
        entityId: reportId,
        details: { appointmentId, fileName: validated.safeName }
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.doctorId,
        title: 'New Medical Report Uploaded',
        message: `${validated.safeName} was uploaded for appointment ${appointmentId}.`,
        type: 'REPORT_UPLOADED',
        entityId: appointmentId,
        eventPayload: { appointmentId, reportId },
        sendEmailAlert: false
      })
    ]);

    return report;
  },

  listAppointmentReports: async (actor, appointmentId) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertAppointmentAccess(actor, appointment);
    return reportDao.listReportsByAppointment(appointmentId);
  },

  getPresignedDownloadUrl: async (actor, appointmentId, reportId) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertAppointmentAccess(actor, appointment);

    const report = await reportDao.getReportById(appointmentId, reportId);
    if (!report) {
      throw new NotFoundError('Medical report not found');
    }

    const command = new GetObjectCommand({
      Bucket: config.s3BucketName,
      Key: report.s3Key
    });

    const downloadUrl = await getSignedUrl(s3Client, command, {
      expiresIn: PRESIGNED_TTL_SECONDS
    });

    await auditDao.recordAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'REPORT_DOWNLOAD_URL_ISSUED',
      entityType: 'REPORT',
      entityId: report.reportId,
      details: { appointmentId, fileName: report.fileName }
    });

    return {
      reportId: report.reportId,
      fileName: report.fileName,
      mimeType: report.mimeType,
      downloadUrl,
      expiresInSeconds: PRESIGNED_TTL_SECONDS
    };
  }
};

module.exports = reportService;
