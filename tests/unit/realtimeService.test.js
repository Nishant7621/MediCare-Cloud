const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, PutCommand, DeleteCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { ApiGatewayManagementApiClient, PostToConnectionCommand } = require('@aws-sdk/client-apigatewaymanagementapi');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const ddbMock = mockClient(DynamoDBDocumentClient);
const wsMock = mockClient(ApiGatewayManagementApiClient);
const sesMock = mockClient(SESClient);

const { handler: wsHandler } = require('../../backend/src/handlers/wsHandler');
const realtimeService = require('../../backend/src/services/realtimeService');

describe('WebSocket Lambda Handler & Realtime Notification Fan-out', () => {
  beforeEach(() => {
    ddbMock.reset();
    wsMock.reset();
    sesMock.reset();
    delete process.env.WS_API_ENDPOINT;
    delete process.env.EMAIL_FROM;
  });

  test('wsHandler manages $connect, $disconnect, and $default routes cleanly', async () => {
    const missingUser = await wsHandler({
      requestContext: { routeKey: '$connect', connectionId: 'c-1' },
      queryStringParameters: {}
    });
    expect(missingUser.statusCode).toBe(400);

    ddbMock.on(PutCommand).resolves({});
    const okConnect = await wsHandler({
      requestContext: { routeKey: '$connect', connectionId: 'c-1' },
      queryStringParameters: { userId: 'pat-1', role: 'PATIENT' }
    });
    expect(okConnect.statusCode).toBe(200);

    ddbMock.on(DeleteCommand).resolves({});
    const okDisconnect = await wsHandler({
      requestContext: { routeKey: '$disconnect', connectionId: 'c-1' }
    });
    expect(okDisconnect.statusCode).toBe(200);

    const ping = await wsHandler({
      requestContext: { routeKey: '$default', connectionId: 'c-1' }
    });
    expect(ping.statusCode).toBe(200);
  });

  test('realtimeService writes In-App notif, sends SES email, pushes WS event, and cleans stale 410 sockets', async () => {
    process.env.WS_API_ENDPOINT = 'https://ws.example.com/prod';
    process.env.EMAIL_FROM = 'Nishantjha203@gmail.com';

    ddbMock.on(PutCommand).resolves({});
    sesMock.on(SendEmailCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({
      Items: [{ connectionId: 'live-conn' }, { connectionId: 'stale-conn' }]
    });
    ddbMock.on(DeleteCommand).resolves({});

    const goneErr = new Error('Gone');
    goneErr.name = 'GoneException';
    wsMock.on(PostToConnectionCommand).resolvesOnce({}).rejectsOnce(goneErr);

    const result = await realtimeService.notifyUserRealtime({
      userId: 'pat-1',
      email: 'pat@test.com',
      title: 'Appointment Confirmed',
      message: 'Dr. Nair confirmed your slot',
      type: 'APPOINTMENT_STATUS_UPDATED',
      entityId: 'APT-1',
      eventPayload: { appointmentId: 'APT-1', status: 'CONFIRMED' }
    });

    expect(result.notification.entityId).toBe('APT-1');
    expect(result.pushedCount).toBe(1);
    expect(ddbMock.commandCalls(DeleteCommand)).toHaveLength(1);
  });
});
