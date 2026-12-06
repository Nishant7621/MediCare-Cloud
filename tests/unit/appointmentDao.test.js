const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand
} = require('@aws-sdk/lib-dynamodb');

const ddbMock = mockClient(DynamoDBDocumentClient);
const appointmentDao = require('../../backend/src/dao/appointmentDao');

describe('Appointment & Slot Single-Table DynamoDB DAO', () => {
  beforeEach(() => {
    ddbMock.reset();
  });

  test('Encodes/decodes valid Base64 pagination cursors and rejects invalid cursors', () => {
    expect(appointmentDao.encodeCursor(null)).toBeNull();
    expect(appointmentDao.decodeCursor(undefined)).toBeUndefined();

    const key = { PK: 'APPT#1', SK: 'META' };
    const encoded = appointmentDao.encodeCursor(key);
    expect(appointmentDao.decodeCursor(encoded)).toEqual(key);

    expect(() => appointmentDao.decodeCursor('invalid-not-json')).toThrow('Invalid pagination cursor');
  });

  test('Creates and lists available doctor slots with date/search filters', async () => {
    ddbMock.on(PutCommand).resolves({});
    const slot = await appointmentDao.createSlot({
      slotId: 'slot-1',
      doctorId: 'doc-1',
      doctorName: 'Dr. Meera',
      specialization: 'Cardiology',
      date: '2026-12-10',
      startTime: '10:00',
      endTime: '10:30',
      consultationFee: 600
    });
    expect(slot.PK).toBe('DOCTOR#doc-1');
    expect(slot.status).toBe('AVAILABLE');

    ddbMock.on(GetCommand).resolves({ Item: slot });
    expect((await appointmentDao.getSlotById('doc-1', '2026-12-10', 'slot-1')).slotId).toBe('slot-1');

    ddbMock.on(QueryCommand).resolves({
      Items: [slot],
      LastEvaluatedKey: { PK: 'DOCTOR#doc-1', SK: 'SLOT#2026-12-10#slot-1' }
    });
    const list = await appointmentDao.listAvailableSlots({
      date: '2026-12-10',
      specialization: 'Cardio',
      search: 'meera',
      limit: 10
    });
    expect(list.items).toHaveLength(1);
    expect(list.nextCursor).toBeTruthy();
  });

  test('bookSlotTransaction atomically books slot and converts double-booking into ConflictError', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    const booked = await appointmentDao.bookSlotTransaction({
      appointmentId: 'appt-1',
      patientId: 'pat-1',
      patientName: 'Aarav',
      patientEmail: 'pat@test.com',
      doctorId: 'doc-1',
      doctorName: 'Dr. Meera',
      slotId: 'slot-1',
      date: '2026-12-10',
      startTime: '10:00',
      endTime: '10:30',
      reason: 'Checkup',
      feeAmount: 600
    });
    expect(booked.PK).toBe('APPT#appt-1');
    expect(booked.status).toBe('PENDING');

    const txConflict = new Error('ConditionalCheckFailed');
    txConflict.name = 'TransactionCanceledException';
    ddbMock.on(TransactWriteCommand).rejects(txConflict);

    await expect(
      appointmentDao.bookSlotTransaction({
        appointmentId: 'appt-2',
        patientId: 'pat-2',
        patientName: 'Other',
        patientEmail: 'o@test.com',
        doctorId: 'doc-1',
        doctorName: 'Dr. Meera',
        slotId: 'slot-1',
        date: '2026-12-10',
        startTime: '10:00',
        endTime: '10:30',
        reason: 'Race condition',
        feeAmount: 600
      })
    ).rejects.toThrow('Selected slot is already booked or unavailable');
  });

  test('listAppointments enforces role-specific Single-Table query paths with pagination & filters', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ appointmentId: 'appt-1' }] });

    const patList = await appointmentDao.listAppointments({
      role: 'PATIENT',
      userId: 'pat-1',
      status: 'PENDING',
      limit: 10
    });
    expect(patList.items).toHaveLength(1);

    const docList = await appointmentDao.listAppointments({
      role: 'DOCTOR',
      userId: 'doc-1',
      date: '2026-12-10',
      search: 'aarav'
    });
    expect(docList.items).toHaveLength(1);

    const adminList = await appointmentDao.listAppointments({
      role: 'ADMIN',
      userId: 'adm-1',
      date: '2026-12-10',
      limit: 20
    });
    expect(adminList.items).toHaveLength(1);
  });

  test('updateStatusTransaction and savePrescription/getPrescription work cleanly', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    const updated = await appointmentDao.updateStatusTransaction({
      appointmentId: 'appt-1',
      doctorId: 'doc-1',
      date: '2026-12-10',
      status: 'CONFIRMED',
      notes: 'Ready for visit'
    });
    expect(updated.status).toBe('CONFIRMED');

    ddbMock.on(PutCommand).resolves({});
    const rx = await appointmentDao.savePrescription({
      appointmentId: 'appt-1',
      doctorId: 'doc-1',
      patientId: 'pat-1',
      diagnosis: 'Mild cold',
      medications: [{ name: 'Cetirizine', dosage: '10mg HS', durationDays: 3 }]
    });
    expect(rx.SK).toBe('PRESCRIPTION');

    ddbMock.on(GetCommand).resolves({ Item: rx });
    const fetchedRx = await appointmentDao.getPrescription('appt-1');
    expect(fetchedRx.diagnosis).toBe('Mild cold');
  });
});
