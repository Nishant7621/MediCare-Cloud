const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');
const { S3Client } = require('@aws-sdk/client-s3');
const { CognitoIdentityProviderClient } = require('@aws-sdk/client-cognito-identity-provider');
const { SESClient } = require('@aws-sdk/client-ses');
const { ApiGatewayManagementApiClient } = require('@aws-sdk/client-apigatewaymanagementapi');
const config = require('./env');

const dynamoClient = new DynamoDBClient({ region: config.awsRegion });
const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true
  }
});

const s3Client = new S3Client({ region: config.awsRegion });
const cognitoClient = new CognitoIdentityProviderClient({ region: config.awsRegion });
const sesClient = new SESClient({ region: config.awsRegion });

const getWsManagementClient = (endpoint) => {
  if (!endpoint) {
    throw new Error('WebSocket management endpoint is required');
  }
  return new ApiGatewayManagementApiClient({
    region: config.awsRegion,
    endpoint
  });
};

module.exports = {
  dynamoClient,
  docClient,
  s3Client,
  cognitoClient,
  sesClient,
  getWsManagementClient
};
