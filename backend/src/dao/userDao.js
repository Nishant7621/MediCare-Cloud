const { PutCommand, GetCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');

const userDao = {
  createUser: async ({ userId, email, fullName, role, specialization = null, verified = false }) => {
    const createdAt = new Date().toISOString();
    const item = {
      PK: `USER#${userId}`,
      SK: 'PROFILE',
      GSI1PK: `ROLE#${role}`,
      GSI1SK: `USER#${createdAt}#${userId}`,
      GSI2PK: `EMAIL#${email.toLowerCase()}`,
      GSI2SK: `USER#${userId}`,
      entityType: 'USER',
      userId,
      email: email.toLowerCase(),
      fullName,
      role,
      specialization,
      verified,
      createdAt,
      updatedAt: createdAt
    };

    await docClient.send(
      new PutCommand({
        TableName: config.dynamoTableName,
        Item: item
      })
    );

    return item;
  },

  findById: async (userId) => {
    const result = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `USER#${userId}`,
          SK: 'PROFILE'
        }
      })
    );
    return result.Item || null;
  },

  findByEmail: async (email) => {
    const result = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :emailKey',
        ExpressionAttributeValues: {
          ':emailKey': `EMAIL#${email.toLowerCase()}`
        },
        Limit: 1
      })
    );
    return result.Items && result.Items.length > 0 ? result.Items[0] : null;
  },

  markEmailVerified: async (userId) => {
    const updatedAt = new Date().toISOString();
    const result = await docClient.send(
      new UpdateCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `USER#${userId}`,
          SK: 'PROFILE'
        },
        UpdateExpression: 'SET verified = :v, updatedAt = :u',
        ExpressionAttributeValues: {
          ':v': true,
          ':u': updatedAt
        },
        ReturnValues: 'ALL_NEW'
      })
    );
    return result.Attributes || null;
  },

  listByRole: async (role, limit = 20, exclusiveStartKey = undefined) => {
    const result = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :roleKey',
        ExpressionAttributeValues: {
          ':roleKey': `ROLE#${role}`
        },
        Limit: limit,
        ExclusiveStartKey: exclusiveStartKey
      })
    );
    return {
      items: result.Items || [],
      lastKey: result.LastEvaluatedKey || null
    };
  }
};

module.exports = userDao;
