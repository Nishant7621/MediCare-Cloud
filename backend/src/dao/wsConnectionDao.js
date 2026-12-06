const { PutCommand, DeleteCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');

const CONNECTION_TTL_SECONDS = 7200; // 2 hours

const wsConnectionDao = {
  saveConnection: async ({ connectionId, userId, role = 'PATIENT' }) => {
    const ttl = Math.floor(Date.now() / 1000) + CONNECTION_TTL_SECONDS;
    const item = {
      PK: `WSCONN#${connectionId}`,
      SK: 'META',
      GSI1PK: `WS_USER#${userId}`,
      GSI1SK: connectionId,
      entityType: 'WS_CONNECTION',
      connectionId,
      userId,
      role,
      ttl,
      connectedAt: new Date().toISOString()
    };

    await docClient.send(
      new PutCommand({
        TableName: config.dynamoTableName,
        Item: item
      })
    );
    return item;
  },

  removeConnection: async (connectionId) => {
    await docClient.send(
      new DeleteCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `WSCONN#${connectionId}`,
          SK: 'META'
        }
      })
    );
  },

  listUserConnections: async (userId) => {
    const res = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `WS_USER#${userId}`
        }
      })
    );
    return res.Items || [];
  }
};

module.exports = wsConnectionDao;
