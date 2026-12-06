const reportService = require('../services/reportService');

const reportController = {
  uploadReport: async (req, res, next) => {
    try {
      const report = await reportService.uploadReport(req.user, req.params.id, req.file);
      return res.status(201).json({ success: true, data: report });
    } catch (err) {
      return next(err);
    }
  },

  listReports: async (req, res, next) => {
    try {
      const reports = await reportService.listAppointmentReports(req.user, req.params.id);
      return res.status(200).json({ success: true, data: { items: reports } });
    } catch (err) {
      return next(err);
    }
  },

  getDownloadUrl: async (req, res, next) => {
    try {
      const result = await reportService.getPresignedDownloadUrl(
        req.user,
        req.params.id,
        req.params.reportId
      );
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = reportController;
