const crypto = require('crypto');
const { PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');

const notificationDao = {
  createNotification: async ({ userId, title, message, type = 'INFO', entityId = null }) => {
    const createdAt = new Date().toISOString();
    const notificationId = `NTF-${crypto.randomUUID().slice(0, 8)}`;
    const sk = `NOTIF#${createdAt}#${notificationId}`;

    const item = {
      PK: `USER#${userId}`,
      SK: sk,
      entityType: 'NOTIFICATION',
      notificationId,
      userId,
      title,
      message,
      type,
      entityId,
      read: false,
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

  listUserNotifications: async (userId, limit = 20) => {
    const res = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#'
        },
        ScanIndexForward: false,
        Limit: limit
      })
    );
    return res.Items || [];
  },

  markAsRead: async (userId, sk) => {
    const res = await docClient.send(
      new UpdateCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `USER#${userId}`,
          SK: sk
        },
        UpdateExpression: 'SET #read = :r, readAt = :t',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: {
          ':r': true,
          ':t': new Date().toISOString()
        },
        ReturnValues: 'ALL_NEW'
      })
    );
    return res.Attributes || null;
  }
};

module.exports = notificationDao;
