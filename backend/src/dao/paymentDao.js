const {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand
} = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');
const { ConflictError } = require('../utils/errors');

const paymentDao = {
  createPaymentRecord: async ({
    paymentId,
    appointmentId,
    patientId,
    doctorId,
    razorpayOrderId,
    amountPaise,
    feeAmount,
    currency = 'INR'
  }) => {
    const now = new Date().toISOString();
    const item = {
      PK: `APPT#${appointmentId}`,
      SK: `PAYMENT#${paymentId}`,
      GSI1PK: 'PAYMENT_STATUS#CREATED',
      GSI1SK: `${now}#${paymentId}`,
      GSI2PK: `RAZORPAY#${razorpayOrderId}`,
      GSI2SK: paymentId,
      entityType: 'PAYMENT',
      paymentId,
      appointmentId,
      patientId,
      doctorId,
      razorpayOrderId,
      amountPaise,
      feeAmount,
      currency,
      status: 'CREATED',
      createdAt: now,
      updatedAt: now
    };

    await docClient.send(
      new PutCommand({
        TableName: config.dynamoTableName,
        Item: item
      })
    );

    return item;
  },

  getPaymentById: async (appointmentId, paymentId) => {
    const res = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: `PAYMENT#${paymentId}`
        }
      })
    );
    return res.Item || null;
  },

  getPaymentByOrderId: async (razorpayOrderId) => {
    const res = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `RAZORPAY#${razorpayOrderId}`
        },
        Limit: 1
      })
    );
    return (res.Items && res.Items[0]) || null;
  },

  listPaymentsByAppointment: async (appointmentId) => {
    const res = await docClient.send(
      new QueryCommand({
        TableName: config.dynamoTableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `APPT#${appointmentId}`,
          ':prefix': 'PAYMENT#'
        },
        ScanIndexForward: false
      })
    );
    return res.Items || [];
  },

  markPaymentPaidTransaction: async ({
    appointmentId,
    paymentId,
    doctorId,
    date,
    razorpayPaymentId,
    razorpaySignature
  }) => {
    const now = new Date().toISOString();
    try {
      await docClient.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `APPT#${appointmentId}`,
                  SK: `PAYMENT#${paymentId}`
                },
                UpdateExpression:
                  'SET #status = :paid, GSI1PK = :gsiPk, razorpayPaymentId = :rpId, razorpaySignature = :sig, paidAt = :now, updatedAt = :now',
                ConditionExpression: 'attribute_exists(PK) AND #status <> :paid',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: {
                  ':paid': 'PAID',
                  ':gsiPk': 'PAYMENT_STATUS#PAID',
                  ':rpId': razorpayPaymentId,
                  ':sig': razorpaySignature,
                  ':now': now
                }
              }
            },
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `APPT#${appointmentId}`,
                  SK: 'META'
                },
                UpdateExpression: 'SET paymentStatus = :paid, updatedAt = :now',
                ExpressionAttributeValues: {
                  ':paid': 'PAID',
                  ':now': now
                }
              }
            },
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `DOCTOR#${doctorId}`,
                  SK: `APPT#${date}#${appointmentId}`
                },
                UpdateExpression: 'SET paymentStatus = :paid, updatedAt = :now',
                ExpressionAttributeValues: {
                  ':paid': 'PAID',
                  ':now': now
                }
              }
            }
          ]
        })
      );
      return {
        paymentId,
        appointmentId,
        razorpayPaymentId,
        status: 'PAID',
        paidAt: now
      };
    } catch (err) {
      if (err.name === 'TransactionCanceledException') {
        throw new ConflictError('Payment has already been completed');
      }
      throw err;
    }
  },

  markPaymentFailed: async ({
    appointmentId,
    paymentId,
    errorCode = 'PAYMENT_FAILED',
    errorDescription = 'Payment authorization failed'
  }) => {
    const now = new Date().toISOString();
    await docClient.send(
      new UpdateCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: `PAYMENT#${paymentId}`
        },
        UpdateExpression:
          'SET #status = :failed, GSI1PK = :gsiPk, errorCode = :code, errorDescription = :desc, updatedAt = :now',
        ConditionExpression: 'attribute_exists(PK) AND #status <> :paid',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':failed': 'FAILED',
          ':paid': 'PAID',
          ':gsiPk': 'PAYMENT_STATUS#FAILED',
          ':code': errorCode,
          ':desc': errorDescription,
          ':now': now
        }
      })
    );

    await docClient.send(
      new UpdateCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: 'META'
        },
        UpdateExpression: 'SET paymentStatus = :failed, updatedAt = :now',
        ExpressionAttributeValues: {
          ':failed': 'FAILED',
          ':now': now
        }
      })
    );

    return {
      paymentId,
      appointmentId,
      status: 'FAILED',
      errorCode,
      errorDescription,
      updatedAt: now
    };
  },

  markPaymentRefundedTransaction: async ({
    appointmentId,
    paymentId,
    doctorId,
    date,
    refundId,
    refundReason = 'Cancelled appointment refund'
  }) => {
    const now = new Date().toISOString();
    try {
      await docClient.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `APPT#${appointmentId}`,
                  SK: `PAYMENT#${paymentId}`
                },
                UpdateExpression:
                  'SET #status = :refunded, GSI1PK = :gsiPk, refundId = :refundId, refundReason = :reason, refundedAt = :now, updatedAt = :now',
                ConditionExpression: '#status = :paid',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: {
                  ':refunded': 'REFUNDED',
                  ':paid': 'PAID',
                  ':gsiPk': 'PAYMENT_STATUS#REFUNDED',
                  ':refundId': refundId,
                  ':reason': refundReason,
                  ':now': now
                }
              }
            },
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `APPT#${appointmentId}`,
                  SK: 'META'
                },
                UpdateExpression: 'SET paymentStatus = :refunded, updatedAt = :now',
                ExpressionAttributeValues: {
                  ':refunded': 'REFUNDED',
                  ':now': now
                }
              }
            },
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `DOCTOR#${doctorId}`,
                  SK: `APPT#${date}#${appointmentId}`
                },
                UpdateExpression: 'SET paymentStatus = :refunded, updatedAt = :now',
                ExpressionAttributeValues: {
                  ':refunded': 'REFUNDED',
                  ':now': now
                }
              }
            }
          ]
        })
      );

      return {
        paymentId,
        appointmentId,
        refundId,
        refundReason,
        status: 'REFUNDED',
        refundedAt: now
      };
    } catch (err) {
      if (err.name === 'TransactionCanceledException') {
        throw new ConflictError('Only PAID payments can be refunded');
      }
      throw err;
    }
  }
};

module.exports = paymentDao;
