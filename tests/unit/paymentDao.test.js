const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand
} = require('@aws-sdk/lib-dynamodb');
const paymentDao = require('../../backend/src/dao/paymentDao');

const ddbMock = mockClient(DynamoDBDocumentClient);

describe('paymentDao Unit Tests', () => {
  beforeEach(() => {
    ddbMock.reset();
  });

  test('createPaymentRecord persists single-table payment item and GSI2 Razorpay key', async () => {
    ddbMock.on(PutCommand).resolves({});
    const item = await paymentDao.createPaymentRecord({
      paymentId: 'PAY-1',
      appointmentId: 'APT-1',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      razorpayOrderId: 'order_ABC123',
      amountPaise: 50000,
      feeAmount: 500
    });

    expect(item.PK).toBe('APPT#APT-1');
    expect(item.SK).toBe('PAYMENT#PAY-1');
    expect(item.GSI1PK).toBe('PAYMENT_STATUS#CREATED');
    expect(item.GSI2PK).toBe('RAZORPAY#order_ABC123');
    expect(item.status).toBe('CREATED');
  });

  test('getPaymentById, getPaymentByOrderId, and listPaymentsByAppointment query expected keys', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { paymentId: 'PAY-1', status: 'PAID' } });
    ddbMock.on(QueryCommand)
      .resolvesOnce({ Items: [{ paymentId: 'PAY-1', razorpayOrderId: 'order_1' }] })
      .resolvesOnce({ Items: [{ paymentId: 'PAY-1' }, { paymentId: 'PAY-0' }] });

    const byId = await paymentDao.getPaymentById('APT-1', 'PAY-1');
    expect(byId.paymentId).toBe('PAY-1');

    const byOrder = await paymentDao.getPaymentByOrderId('order_1');
    expect(byOrder.razorpayOrderId).toBe('order_1');

    const list = await paymentDao.listPaymentsByAppointment('APT-1');
    expect(list).toHaveLength(2);
  });

  test('markPaymentPaidTransaction succeeds and converts TransactionCanceledException to ConflictError', async () => {
    const txErr = new Error('Canceled');
    txErr.name = 'TransactionCanceledException';
    ddbMock.on(TransactWriteCommand).resolvesOnce({}).rejectsOnce(txErr);

    const paid = await paymentDao.markPaymentPaidTransaction({
      appointmentId: 'APT-1',
      paymentId: 'PAY-1',
      doctorId: 'doc-1',
      date: '2026-12-10',
      razorpayPaymentId: 'pay_999',
      razorpaySignature: 'sig_abc'
    });
    expect(paid.status).toBe('PAID');

    await expect(
      paymentDao.markPaymentPaidTransaction({
        appointmentId: 'APT-1',
        paymentId: 'PAY-1',
        doctorId: 'doc-1',
        date: '2026-12-10',
        razorpayPaymentId: 'pay_999',
        razorpaySignature: 'sig_abc'
      })
    ).rejects.toThrow('Payment has already been completed');
  });

  test('markPaymentFailed updates payment and appointment paymentStatus', async () => {
    ddbMock.on(UpdateCommand).resolves({});
    const failed = await paymentDao.markPaymentFailed({
      appointmentId: 'APT-1',
      paymentId: 'PAY-1',
      errorCode: 'BAD_REQUEST_ERROR',
      errorDescription: 'Card declined by issuer'
    });
    expect(failed.status).toBe('FAILED');
    expect(failed.errorCode).toBe('BAD_REQUEST_ERROR');
  });

  test('markPaymentRefundedTransaction transitions PAID payment to REFUNDED or throws ConflictError', async () => {
    const txErr = new Error('Canceled');
    txErr.name = 'TransactionCanceledException';
    ddbMock.on(TransactWriteCommand).resolvesOnce({}).rejectsOnce(txErr);

    const refunded = await paymentDao.markPaymentRefundedTransaction({
      appointmentId: 'APT-1',
      paymentId: 'PAY-1',
      doctorId: 'doc-1',
      date: '2026-12-10',
      refundId: 'rfnd_123',
      refundReason: 'Patient requested refund'
    });
    expect(refunded.status).toBe('REFUNDED');
    expect(refunded.refundId).toBe('rfnd_123');

    await expect(
      paymentDao.markPaymentRefundedTransaction({
        appointmentId: 'APT-1',
        paymentId: 'PAY-1',
        doctorId: 'doc-1',
        date: '2026-12-10',
        refundId: 'rfnd_123'
      })
    ).rejects.toThrow('Only PAID payments can be refunded');
  });
});
