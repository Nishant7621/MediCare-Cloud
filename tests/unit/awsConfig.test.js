const {
  dynamoClient,
  docClient,
  s3Client,
  cognitoClient,
  sesClient,
  getWsManagementClient
} = require('../../backend/src/config/aws');

describe('AWS SDK v3 Config', () => {
  test('Exports initialized AWS SDK v3 clients', () => {
    expect(dynamoClient).toBeDefined();
    expect(docClient).toBeDefined();
    expect(s3Client).toBeDefined();
    expect(cognitoClient).toBeDefined();
    expect(sesClient).toBeDefined();
  });

  test('getWsManagementClient creates client for valid endpoint and rejects empty endpoint', () => {
    expect(() => getWsManagementClient('')).toThrow('WebSocket management endpoint is required');
    const wsClient = getWsManagementClient('https://abc.execute-api.ap-southeast-2.amazonaws.com/prod');
    expect(wsClient).toBeDefined();
  });
});
