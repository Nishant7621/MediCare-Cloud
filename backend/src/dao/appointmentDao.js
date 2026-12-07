const {
  PutCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand
} = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');
const { BadRequestError, ConflictError } = require('../utils/errors');

const encodeCursor = (lastKey) => {
  if (!lastKey) return null;
  return Buffer.from(JSON.stringify(lastKey), 'utf8').toString('base64url');
};

const decodeCursor = (cursor) => {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.PK || !parsed.SK) {
      throw new Error('Malformed cursor keys');
    }
    return parsed;
  } catch {
    throw new BadRequestError('Invalid pagination cursor');
  }
};

const buildSearchFilter = ({ status, date, search, includeDate = true }) => {
  const clauses = [];
  const names = {};
  const values = {};

  if (status) {
    clauses.push('#status = :status');
    names['#status'] = 'status';
    values[':status'] = status;
  }
  if (includeDate && date) {
    clauses.push('#date = :date');
    names['#date'] = 'date';
    values[':date'] = date;
  }
  if (search) {
    clauses.push('contains(searchKey, :search)');
    values[':search'] = search.toLowerCase();
  }

  return {
    FilterExpression: clauses.length > 0 ? clauses.join(' AND ') : undefined,
    ExpressionAttributeNames: Object.keys(names).length > 0 ? names : undefined,
    ExpressionAttributeValues: values
  };
};

const appointmentDao = {
  encodeCursor,
  decodeCursor,

  createSlot: async ({
    slotId,
    doctorId,
    doctorName,
    specialization = 'General Medicine',
    date,
    startTime,
    endTime,
    consultationFee = 500
  }) => {
    const createdAt = new Date().toISOString();
    const item = {
      PK: `DOCTOR#${doctorId}`,
      SK: `SLOT#${date}#${slotId}`,
      GSI1PK: 'ENTITY#SLOT',
      GSI1SK: `${date}#AVAILABLE#${slotId}`,
      GSI2PK: 'ENTITY#SLOT_ALL',
      GSI2SK: `${date}#${slotId}`,
      entityType: 'DOCTOR_SLOT',
      slotId,
      doctorId,
      doctorName,
      specialization,
      date,
      startTime,
      endTime,
      consultationFee,
      status: 'AVAILABLE',
      searchKey: `${doctorName} ${specialization} ${date}`.toLowerCase(),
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

  getSlotById: async (doctorId, date, slotId) => {
    const res = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `DOCTOR#${doctorId}`,
          SK: `SLOT#${date}#${slotId}`
        }
      })
    );
    return res.Item || null;
  },

  listAvailableSlots: async ({ date, specialization, search, limit = 20, cursor } = {}) => {
    const exclusiveStartKey = decodeCursor(cursor);
    const clauses = ['#status = :avail'];
    const names = { '#status': 'status' };
    const values = { ':pk': 'ENTITY#SLOT', ':avail': 'AVAILABLE' };

    let keyCondition = 'GSI1PK = :pk';
    if (date) {
      keyCondition += ' AND begins_with(GSI1SK, :datePrefix)';
      values[':datePrefix'] = `${date}#`;
    }
    if (specialization) {
      clauses.push('contains(specialization, :spec)');
      values[':spec'] = specialization;
    }
    if (search) {
      clauses.push('contains(searchKey, :search)');
      values[':search'] = search.toLowerCase();
    }

    const fetchLimit = !cursor ? Math.max(limit, 250) : limit;
    let items = [];
    let lastKey = exclusiveStartKey;
    let page = 0;

    do {
      const res = await docClient.send(
        new QueryCommand({
          TableName: config.dynamoTableName,
          IndexName: 'GSI1',
          KeyConditionExpression: keyCondition,
          FilterExpression: clauses.join(' AND '),
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ScanIndexForward: false,
          Limit: fetchLimit,
          ExclusiveStartKey: lastKey
        })
      );
      items = items.concat(res.Items || []);
      lastKey = res.LastEvaluatedKey;
      page += 1;
    } while ((search || specialization) && items.length === 0 && lastKey && page < 5);

    if (!cursor) {
      items.sort((a, b) => {
        const aSeed = String(a.slotId || '').startsWith('SLT-SEED-') ? 1 : 0;
        const bSeed = String(b.slotId || '').startsWith('SLT-SEED-') ? 1 : 0;
        if (aSeed !== bSeed) return aSeed - bSeed;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
    }

    const sliced = items.slice(0, limit);
    return {
      items: sliced,
      nextCursor: encodeCursor(lastKey)
    };
  },

  bookSlotTransaction: async ({
    appointmentId,
    patientId,
    patientName,
    patientEmail,
    doctorId,
    doctorName,
    specialization,
    slotId,
    date,
    startTime,
    endTime,
    reason,
    feeAmount
  }) => {
    const createdAt = new Date().toISOString();
    const status = 'PENDING';
    const searchKey = `${appointmentId} ${patientName} ${doctorName} ${specialization || ''} ${reason}`.toLowerCase();

    const appointmentMeta = {
      PK: `APPT#${appointmentId}`,
      SK: 'META',
      GSI1PK: 'ENTITY#APPT',
      GSI1SK: `${date}#${status}#${appointmentId}`,
      GSI2PK: `PATIENT#${patientId}`,
      GSI2SK: `${date}#${appointmentId}`,
      entityType: 'APPOINTMENT',
      appointmentId,
      patientId,
      patientName,
      patientEmail,
      doctorId,
      doctorName,
      specialization: specialization || 'General Medicine',
      slotId,
      date,
      startTime,
      endTime,
      reason,
      feeAmount,
      paymentStatus: 'UNPAID',
      status,
      searchKey,
      createdAt,
      updatedAt: createdAt
    };

    const doctorIndexItem = {
      PK: `DOCTOR#${doctorId}`,
      SK: `APPT#${date}#${appointmentId}`,
      entityType: 'DOCTOR_APPT_INDEX',
      appointmentId,
      patientId,
      patientName,
      doctorId,
      doctorName,
      specialization: specialization || 'General Medicine',
      date,
      startTime,
      endTime,
      reason,
      feeAmount,
      paymentStatus: 'UNPAID',
      status,
      searchKey,
      createdAt,
      updatedAt: createdAt
    };

    try {
      await docClient.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: config.dynamoTableName,
                Key: {
                  PK: `DOCTOR#${doctorId}`,
                  SK: `SLOT#${date}#${slotId}`
                },
                UpdateExpression: 'SET #status = :booked, GSI1SK = :bookedGsi, appointmentId = :apptId',
                ConditionExpression: 'attribute_exists(PK) AND #status = :avail',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: {
                  ':booked': 'BOOKED',
                  ':avail': 'AVAILABLE',
                  ':bookedGsi': `${date}#BOOKED#${slotId}`,
                  ':apptId': appointmentId
                }
              }
            },
            {
              Put: {
                TableName: config.dynamoTableName,
                Item: appointmentMeta,
                ConditionExpression: 'attribute_not_exists(PK)'
              }
            },
            {
              Put: {
                TableName: config.dynamoTableName,
                Item: doctorIndexItem
              }
            }
          ]
        })
      );
      return appointmentMeta;
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new ConflictError('Selected slot is already booked or unavailable');
      }
      throw err;
    }
  },

  getAppointmentById: async (appointmentId) => {
    const res = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: 'META'
        }
      })
    );
    return res.Item || null;
  },

  listAppointments: async ({ role, userId, status, date, search, limit = 20, cursor } = {}) => {
    const exclusiveStartKey = decodeCursor(cursor);
    const filter = buildSearchFilter({ status, date, search, includeDate: role !== 'ADMIN' || !date });

    let queryParams;
    if (role === 'PATIENT') {
      queryParams = {
        TableName: config.dynamoTableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `PATIENT#${userId}`,
          ...filter.ExpressionAttributeValues
        },
        ScanIndexForward: false
      };
    } else if (role === 'DOCTOR') {
      queryParams = {
        TableName: config.dynamoTableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: {
          ':pk': `DOCTOR#${userId}`,
          ':skPrefix': 'APPT#',
          ...filter.ExpressionAttributeValues
        },
        ScanIndexForward: false
      };
    } else {
      let keyCond = 'GSI1PK = :pk';
      const extraValues = { ':pk': 'ENTITY#APPT' };
      if (date) {
        keyCond += ' AND begins_with(GSI1SK, :datePrefix)';
        extraValues[':datePrefix'] = `${date}#`;
      }
      queryParams = {
        TableName: config.dynamoTableName,
        IndexName: 'GSI1',
        KeyConditionExpression: keyCond,
        ExpressionAttributeValues: {
          ...extraValues,
          ...filter.ExpressionAttributeValues
        },
        ScanIndexForward: false
      };
    }

    if (filter.FilterExpression) {
      queryParams.FilterExpression = filter.FilterExpression;
    }
    if (filter.ExpressionAttributeNames) {
      queryParams.ExpressionAttributeNames = filter.ExpressionAttributeNames;
    }
    queryParams.Limit = limit;
    if (exclusiveStartKey) {
      queryParams.ExclusiveStartKey = exclusiveStartKey;
    }

    const res = await docClient.send(new QueryCommand(queryParams));
    return {
      items: res.Items || [],
      nextCursor: encodeCursor(res.LastEvaluatedKey)
    };
  },

  updateStatusTransaction: async ({ appointmentId, doctorId, date, status, notes = '' }) => {
    const updatedAt = new Date().toISOString();
    await docClient.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: config.dynamoTableName,
              Key: { PK: `APPT#${appointmentId}`, SK: 'META' },
              UpdateExpression: 'SET #status = :status, GSI1SK = :gsi1sk, notes = :notes, updatedAt = :u',
              ConditionExpression: 'attribute_exists(PK)',
              ExpressionAttributeNames: { '#status': 'status' },
              ExpressionAttributeValues: {
                ':status': status,
                ':gsi1sk': `${date}#${status}#${appointmentId}`,
                ':notes': notes,
                ':u': updatedAt
              }
            }
          },
          {
            Update: {
              TableName: config.dynamoTableName,
              Key: { PK: `DOCTOR#${doctorId}`, SK: `APPT#${date}#${appointmentId}` },
              UpdateExpression: 'SET #status = :status, notes = :notes, updatedAt = :u',
              ExpressionAttributeNames: { '#status': 'status' },
              ExpressionAttributeValues: {
                ':status': status,
                ':notes': notes,
                ':u': updatedAt
              }
            }
          }
        ]
      })
    );

    return { appointmentId, status, notes, updatedAt };
  },

  savePrescription: async ({
    appointmentId,
    doctorId,
    patientId,
    diagnosis,
    medications,
    instructions = ''
  }) => {
    const createdAt = new Date().toISOString();
    const item = {
      PK: `APPT#${appointmentId}`,
      SK: 'PRESCRIPTION',
      GSI1PK: `PATIENT_RX#${patientId}`,
      GSI1SK: `${createdAt}#${appointmentId}`,
      entityType: 'PRESCRIPTION',
      appointmentId,
      doctorId,
      patientId,
      diagnosis,
      medications,
      instructions,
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

  getPrescription: async (appointmentId) => {
    const res = await docClient.send(
      new GetCommand({
        TableName: config.dynamoTableName,
        Key: {
          PK: `APPT#${appointmentId}`,
          SK: 'PRESCRIPTION'
        }
      })
    );
    return res.Item || null;
  },

  getAppointmentMetricsSummary: async () => {
    const statusCounts = { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
    const paymentStatusCounts = { UNPAID: 0, PAID: 0, FAILED: 0, REFUNDED: 0 };
    const dailyMap = new Map();
    let totalAppointments = 0;
    let totalPaidRevenue = 0;
    let lastKey;
    let page = 0;

    do {
      const res = await docClient.send(
        new QueryCommand({
          TableName: config.dynamoTableName,
          IndexName: 'GSI1',
          KeyConditionExpression: 'GSI1PK = :pk',
          ExpressionAttributeValues: { ':pk': 'ENTITY#APPT' },
          ProjectionExpression: '#dt, #st, paymentStatus, feeAmount',
          ExpressionAttributeNames: { '#dt': 'date', '#st': 'status' },
          Limit: 500,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {})
        })
      );

      for (const item of res.Items || []) {
        totalAppointments += 1;
        const st = item.status || 'PENDING';
        if (Object.prototype.hasOwnProperty.call(statusCounts, st)) {
          statusCounts[st] += 1;
        }

        const paySt = item.paymentStatus || 'UNPAID';
        if (Object.prototype.hasOwnProperty.call(paymentStatusCounts, paySt)) {
          paymentStatusCounts[paySt] += 1;
        }
        if (paySt === 'PAID') {
          totalPaidRevenue += Number(item.feeAmount) || 0;
        }

        const day = item.date || 'unknown';
        if (!dailyMap.has(day)) {
          dailyMap.set(day, {
            date: day,
            total: 0,
            pending: 0,
            confirmed: 0,
            completed: 0,
            cancelled: 0
          });
        }
        const entry = dailyMap.get(day);
        entry.total += 1;
        if (st === 'PENDING') entry.pending += 1;
        else if (st === 'CONFIRMED') entry.confirmed += 1;
        else if (st === 'COMPLETED') entry.completed += 1;
        else if (st === 'CANCELLED') entry.cancelled += 1;
      }

      lastKey = res.LastEvaluatedKey;
      page += 1;
    } while (lastKey && page < 5);

    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    return {
      totalAppointments,
      statusCounts,
      paymentStatusCounts,
      totalPaidRevenue,
      dailySeries
    };
  }
};

module.exports = appointmentDao;
