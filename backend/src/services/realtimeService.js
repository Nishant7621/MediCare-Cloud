const { PostToConnectionCommand } = require('@aws-sdk/client-apigatewaymanagementapi');
const { getWsManagementClient } = require('../config/aws');
const notificationDao = require('../dao/notificationDao');
const wsConnectionDao = require('../dao/wsConnectionDao');
const { sendEmail } = require('../utils/emailSender');

const realtimeService = {
  notifyUserRealtime: async ({
    userId,
    email,
    title,
    message,
    type = 'INFO',
    entityId = null,
    eventPayload = {},
    sendEmailAlert = true
  }) => {
    const notification = await notificationDao.createNotification({
      userId,
      title,
      message,
      type,
      entityId
    });

    if (sendEmailAlert && email) {
      await sendEmail({
        to: email,
        subject: `MediCare Cloud: ${title}`,
        text: message
      });
    }

    const wsEndpoint = process.env.WS_API_ENDPOINT;
    let pushedCount = 0;

    if (wsEndpoint) {
      const connections = await wsConnectionDao.listUserConnections(userId);
      if (connections.length > 0) {
        const wsClient = getWsManagementClient(wsEndpoint);
        const payload = Buffer.from(
          JSON.stringify({
            eventType: type,
            notification,
            ...eventPayload
          })
        );

        await Promise.all(
          connections.map(async (conn) => {
            try {
              await wsClient.send(
                new PostToConnectionCommand({
                  ConnectionId: conn.connectionId,
                  Data: payload
                })
              );
              pushedCount += 1;
            } catch (err) {
              const status = err?.$metadata?.httpStatusCode || err?.statusCode;
              if (status === 410 || err?.name === 'GoneException') {
                await wsConnectionDao.removeConnection(conn.connectionId);
              }
            }
          })
        );
      }
    }

    return {
      notification,
      pushedCount
    };
  }
};

module.exports = realtimeService;
