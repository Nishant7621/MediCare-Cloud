const crypto = require('crypto');
const { PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');
const { encodeCursor, decodeCursor } = require('./appointmentDao');

const auditDao = {
  recordAuditLog: async ({
    actorId,
    actorRole,
    actorEmail = '',
    action,
    entityType,
    entityId,
    details = {}
  }) => {
    const timestamp = new Date().toISOString();
    const day = timestamp.slice(0, 10);
    const logId = `AUD-${crypto.randomUUID().slice(0, 8)}`;

    const item = {
      PK: `AUDIT#${day}`,
      SK: `LOG#${timestamp}#${logId}`,
      GSI1PK: `AUDIT_ACTOR#${actorId}`,
      GSI1SK: `${timestamp}#${logId}`,
      GSI2PK: 'ENTITY#AUDIT',
      GSI2SK: `${timestamp}#${logId}`,
      entityType: 'AUDIT_LOG',
      logId,
      actorId,
      actorRole,
      actorEmail,
      action,
      targetEntityType: entityType,
      entityId,
      details,
      timestamp
    };

    await docClient.send(
      new PutCommand({
        TableName: config.dynamoTableName,
        Item: item
      })
    );
    return item;
  },

  listAuditLogs: async ({ date, actorId, limit = 25, cursor } = {}) => {
    const exclusiveStartKey = decodeCursor(cursor);
    let params;

    if (actorId) {
      params = {
        TableName: config.dynamoTableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': `AUDIT_ACTOR#${actorId}` },
        ScanIndexForward: false
      };
    } else if (date) {
      params = {
        TableName: config.dynamoTableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': `AUDIT#${date}`, ':prefix': 'LOG#' },
        ScanIndexForward: false
      };
    } else {
      params = {
        TableName: config.dynamoTableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': 'ENTITY#AUDIT' },
        ScanIndexForward: false
      };
    }

    params.Limit = limit;
    if (exclusiveStartKey) {
      params.ExclusiveStartKey = exclusiveStartKey;
    }

    const res = await docClient.send(new QueryCommand(params));
    return {
      items: res.Items || [],
      nextCursor: encodeCursor(res.LastEvaluatedKey)
    };
  }
};

module.exports = auditDao;
