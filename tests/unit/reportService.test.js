const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://private-bucket.s3.ap-southeast-2.amazonaws.com/signed-url?X-Amz-Expires=300')
}));

const ddbMock = mockClient(DynamoDBDocumentClient);
const s3Mock = mockClient(S3Client);

const reportService = require('../../backend/src/services/reportService');

describe('Private S3 Report Upload & Pre-Signed Download Service', () => {
  beforeEach(() => {
    ddbMock.reset();
    s3Mock.reset();
    jest.clearAllMocks();
  });

  test('Uploads valid PDF to Private S3 with AES256 and saves s3Key in DynamoDB', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' }
    });
    ddbMock.on(PutCommand).resolves({});
    s3Mock.on(PutObjectCommand).resolves({});

    const pdfBuf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const saved = await reportService.uploadReport(
      { userId: 'pat-1', role: 'PATIENT' },
      'APT-1',
      {
        originalname: 'cbc-panel.pdf',
        mimetype: 'application/pdf',
        size: pdfBuf.length,
        buffer: pdfBuf
      }
    );

    expect(saved.PK).toBe('APPT#APT-1');
    expect(saved.s3Key).toMatch(/^reports\/APT-1\/RPT-.*-cbc-panel\.pdf$/);
    expect(saved.storageVisibility).toBe('PRIVATE');
    expect(s3Mock.commandCalls(PutObjectCommand)).toHaveLength(1);
    expect(s3Mock.commandCalls(PutObjectCommand)[0].args[0].input.ServerSideEncryption).toBe('AES256');
  });

  test('Blocks upload by another user (403) and generates 5-min pre-signed URL only for assigned Doctor/Patient', async () => {
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({
        Item: {
          reportId: 'RPT-1',
          fileName: 'cbc-panel.pdf',
          mimeType: 'application/pdf',
          s3Key: 'reports/APT-1/RPT-1-cbc-panel.pdf'
        }
      })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } });

    const pdfBuf = Buffer.from([0x25, 0x50, 0x44, 0x46]);
    await expect(
      reportService.uploadReport({ userId: 'pat-attacker', role: 'PATIENT' }, 'APT-1', {
        originalname: 'x.pdf',
        mimetype: 'application/pdf',
        size: 4,
        buffer: pdfBuf
      })
    ).rejects.toThrow('Only the appointment patient can upload medical reports');

    const signed = await reportService.getPresignedDownloadUrl(
      { userId: 'doc-1', role: 'DOCTOR' },
      'APT-1',
      'RPT-1'
    );
    expect(signed.downloadUrl).toContain('X-Amz-Expires=300');
    expect(signed.expiresInSeconds).toBe(300);
    expect(getSignedUrl).toHaveBeenCalledTimes(1);

    await expect(
      reportService.getPresignedDownloadUrl({ userId: 'doc-other', role: 'DOCTOR' }, 'APT-1', 'RPT-1')
    ).rejects.toThrow('Access denied');
  });

  test('Lists reports for authorized appointment owner', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' }
    });
    ddbMock.on(QueryCommand).resolves({ Items: [{ reportId: 'RPT-1' }] });

    const list = await reportService.listAppointmentReports({ userId: 'pat-1', role: 'PATIENT' }, 'APT-1');
    expect(list).toHaveLength(1);
  });
});
