const multer = require('multer');
const { MAX_FILE_SIZE_BYTES } = require('../utils/fileValidator');
const { BadRequestError } = require('../utils/errors');

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1
  }
});

const uploadSingleReport = (req, res, next) => {
  uploader.single('report')(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new BadRequestError('File size exceeds maximum 5 MB limit'));
    }
    return next(new BadRequestError(err.message || 'Invalid multipart file upload'));
  });
};

module.exports = {
  uploadSingleReport
};
