const config = require('../config/env');

const healthController = {
  checkHealth: async (_req, res) => {
    return res.status(200).json({
      status: 'ok',
      service: 'medicare-cloud-api',
      environment: config.nodeEnv,
      region: config.awsRegion,
      timestamp: new Date().toISOString()
    });
  }
};

module.exports = healthController;
