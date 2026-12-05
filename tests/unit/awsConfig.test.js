const {
  dynamoClient,
  docClient,
  s3Client,
  cognitoClient,
  sesClient,
  getWsManagementClient
} = require('../../backend/src/config/aws');
const { handler: wsHandler } = require('../../backend/src/handlers/wsHandler');

describe('AWS SDK v3 Config & WebSocket Handler', () => {
  test('Exports initialized AWS SDK v3 clients', () => {
    expect(dynamoClient).toBeDefined();
    expect(docClient).toBeDefined();
    expect(s3Client).toBeDefined();
    expect(cognitoClient).toBeDefined();
    expect(sesClient).toBeDefined();
  });

  test('getWsManagementClient creates client for valid endpoint and rejects empty endpoint', () => {
    expect(() => getWsManagementClient('')).toThrow('WebSocket management endpoint is required');
    const wsClient = getWsManagementClient('https://abc.execute-api.ap-south-1.amazonaws.com/prod');
    expect(wsClient).toBeDefined();
  });

  test('WebSocket Lambda handler responds 200 to API Gateway WS events', async () => {
    const res = await wsHandler({
      requestContext: {
        routeKey: '$connect',
        connectionId: 'conn-123'
      }
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      ok: true,
      routeKey: '$connect',
      connectionId: 'conn-123'
    });
  });
});
