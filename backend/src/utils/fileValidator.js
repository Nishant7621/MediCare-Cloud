const path = require('path');
const { BadRequestError } = require('./errors');

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB strict limit

const ALLOWED_MIME_TYPES = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png'
};

const hasValidMagicBytes = (buffer, mimeType) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return false;
  }

  if (mimeType === 'application/pdf') {
    // %PDF
    return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
  }

  if (mimeType === 'image/jpeg') {
    // FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    // 89 50 4E 47
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }

  return false;
};

const sanitizeFilename = (originalName) => {
  const base = path.basename(String(originalName || 'report')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 80) || 'report';
};

const validateUploadedFile = (file) => {
  if (!file || !file.buffer) {
    throw new BadRequestError('Report file is required');
  }

  if (file.size > MAX_FILE_SIZE_BYTES || file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new BadRequestError('File size exceeds maximum 5 MB limit');
  }

  if (!ALLOWED_MIME_TYPES[file.mimetype]) {
    throw new BadRequestError('Only PDF, JPG, and PNG files are allowed');
  }

  if (!hasValidMagicBytes(file.buffer, file.mimetype)) {
    throw new BadRequestError('File signature does not match declared PDF/JPG/PNG format');
  }

  return {
    safeName: sanitizeFilename(file.originalname),
    extension: ALLOWED_MIME_TYPES[file.mimetype],
    mimeType: file.mimetype,
    sizeBytes: file.size || file.buffer.length
  };
};

module.exports = {
  MAX_FILE_SIZE_BYTES,
  ALLOWED_MIME_TYPES,
  hasValidMagicBytes,
  sanitizeFilename,
  validateUploadedFile
};
