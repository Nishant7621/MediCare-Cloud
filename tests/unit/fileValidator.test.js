const {
  MAX_FILE_SIZE_BYTES,
  hasValidMagicBytes,
  sanitizeFilename,
  validateUploadedFile
} = require('../../backend/src/utils/fileValidator');

describe('Private S3 File Upload Security Validator', () => {
  test('Accepts valid PDF, JPG, and PNG magic-byte buffers within 5 MB', () => {
    const pdfBuf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    expect(
      validateUploadedFile({
        originalname: '../../blood report (1).pdf',
        mimetype: 'application/pdf',
        size: pdfBuf.length,
        buffer: pdfBuf
      }).safeName
    ).toBe('blood_report__1_.pdf');

    expect(hasValidMagicBytes(jpgBuf, 'image/jpeg')).toBe(true);
    expect(hasValidMagicBytes(pngBuf, 'image/png')).toBe(true);
  });

  test('Rejects executables, disallowed MIME types, and spoofed PDF headers', () => {
    const exeBuf = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // MZ header

    expect(() =>
      validateUploadedFile({
        originalname: 'payload.exe',
        mimetype: 'application/x-msdownload',
        size: exeBuf.length,
        buffer: exeBuf
      })
    ).toThrow('Only PDF, JPG, and PNG files are allowed');

    expect(() =>
      validateUploadedFile({
        originalname: 'spoofed.pdf',
        mimetype: 'application/pdf',
        size: exeBuf.length,
        buffer: exeBuf
      })
    ).toThrow('File signature does not match declared PDF/JPG/PNG format');
  });

  test('Rejects files exceeding 5 MB limit and missing file payloads', () => {
    const pdfBuf = Buffer.from([0x25, 0x50, 0x44, 0x46]);
    expect(() =>
      validateUploadedFile({
        originalname: 'huge.pdf',
        mimetype: 'application/pdf',
        size: MAX_FILE_SIZE_BYTES + 1,
        buffer: pdfBuf
      })
    ).toThrow('File size exceeds maximum 5 MB limit');

    expect(() => validateUploadedFile(null)).toThrow('Report file is required');
    expect(sanitizeFilename('../../../etc/passwd')).toBe('passwd');
  });
});
