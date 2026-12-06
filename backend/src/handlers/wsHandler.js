const wsConnectionDao = require('../dao/wsConnectionDao');

const handler = async (event) => {
  const routeKey = event.requestContext?.routeKey;
  const connectionId = event.requestContext?.connectionId;

  if (routeKey === '$connect') {
    const userId = event.queryStringParameters?.userId;
    const role = event.queryStringParameters?.role || 'PATIENT';
    if (!userId || !connectionId) {
      return { statusCode: 400, body: JSON.stringify({ message: 'userId is required for WebSocket connection' }) };
    }
    await wsConnectionDao.saveConnection({ connectionId, userId, role });
    return { statusCode: 200, body: JSON.stringify({ connected: true, connectionId }) };
  }

  if (routeKey === '$disconnect') {
    if (connectionId) {
      await wsConnectionDao.removeConnection(connectionId);
    }
    return { statusCode: 200, body: JSON.stringify({ disconnected: true, connectionId }) };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      routeKey,
      connectionId
    })
  };
};

module.exports = { handler };
