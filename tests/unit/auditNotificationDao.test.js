const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const ddbMock = mockClient(DynamoDBDocumentClient);
const auditDao = require('../../backend/src/dao/auditDao');
const notificationDao = require('../../backend/src/dao/notificationDao');

describe('Audit Log & Notification DynamoDB DAOs', () => {
  beforeEach(() => {
    ddbMock.reset();
  });

  test('auditDao writes structured audit item and queries by date, actor, and global GSI2', async () => {
    ddbMock.on(PutCommand).resolves({});
    const log = await auditDao.recordAuditLog({
      actorId: 'doc-1',
      actorRole: 'DOCTOR',
      actorEmail: 'doc@test.com',
      action: 'APPOINTMENT_CONFIRMED',
      entityType: 'APPOINTMENT',
      entityId: 'APT-1',
      details: { previous: 'PENDING', next: 'CONFIRMED' }
    });

    expect(log.PK).toMatch(/^AUDIT#\d{4}-\d{2}-\d{2}$/);
    expect(log.GSI1PK).toBe('AUDIT_ACTOR#doc-1');
    expect(log.GSI2PK).toBe('ENTITY#AUDIT');

    ddbMock.on(QueryCommand).resolves({ Items: [log], LastEvaluatedKey: null });
    expect((await auditDao.listAuditLogs()).items).toHaveLength(1);
    expect((await auditDao.listAuditLogs({ date: '2026-12-06' })).items).toHaveLength(1);
    expect((await auditDao.listAuditLogs({ actorId: 'doc-1' })).items).toHaveLength(1);
  });

  test('notificationDao creates, lists, and marks notifications as read', async () => {
    ddbMock.on(PutCommand).resolves({});
    const n = await notificationDao.createNotification({
      userId: 'pat-1',
      title: 'Slot Confirmed',
      message: 'Dr. Nair confirmed APT-1',
      type: 'STATUS_UPDATE',
      entityId: 'APT-1'
    });
    expect(n.PK).toBe('USER#pat-1');
    expect(n.read).toBe(false);

    ddbMock.on(QueryCommand).resolves({ Items: [n] });
    expect(await notificationDao.listUserNotifications('pat-1')).toHaveLength(1);

    ddbMock.on(UpdateCommand).resolves({ Attributes: { ...n, read: true } });
    const readRes = await notificationDao.markAsRead('pat-1', n.SK);
    expect(readRes.read).toBe(true);
  });
});
