const { PutCommand, GetCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');

const reportDao = {
  saveReportMeta: async ({
    reportId,
    appointmentId,
    patientId,
    doctorId,
    fileName,
    mimeType,
    sizeBytes,
    s3Key
  }) => {
    const createdAt = new Date().toISOString();
    const item = {
      PK: `APPT#${appointmentId}`,
      SK: `REPORT#${reportId}`,
      GSI1PK: `PATIENT_REPORT#${patientId}`,
      GSI1SK: `${createdAt}#${reportId}`,
      GSI2PK: 'ENTITY#REPORT',
      GSI2SK: `${createdAt}#${reportId}`,
      entityType: 'MEDICAL_REPORT',
      reportId,
      appointmentId,
      patientId,
      doctorId,
      fileName,
      mimeType,
      sizeBytes,
      s3Key,
      storageVisibility: 'PRIVATE',
      createdAt
    };

    await docClient.send(
      new PutCommand({
        TableName: config.dynamoTableName,
        Item: item
      })
    );
    return item;
  },

  listReportsByAppointment: async (appointmentId) => {
    const res = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: {
          ':pk': `APPT#${appointmentId}`,
          ':skPrefix': 'REPORT#'
        },
        ScanIndexForward: false
      })
    );
    return res.Items || [];
  },

  getReportById: async (appointmentId, reportId) => {
    const res = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: `REPORT#${reportId}`
        }
      })
    );
    return res.Item || null;
  }
};

module.exports = reportDao;
