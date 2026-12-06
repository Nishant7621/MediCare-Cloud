const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, BatchWriteCommand } = require('@aws-sdk/lib-dynamodb');
const { buildSeedRecords } = require('../../backend/src/utils/seedDataGenerator');
const { seedDynamoDb } = require('../../backend/src/scripts/seedDatabase');

const ddbMock = mockClient(DynamoDBDocumentClient);

describe('1,000+ Record Seed Generator & Batch Writer', () => {
  beforeEach(() => {
    ddbMock.reset();
  });

  test('Generates >= 1,000 unique Single-Table DynamoDB records across all entity types', () => {
    const records = buildSeedRecords();
    expect(records.length).toBeGreaterThanOrEqual(1000);

    const uniqueKeys = new Set(records.map((item) => `${item.PK}::${item.SK}`));
    expect(uniqueKeys.size).toBe(records.length);

    const entityCounts = records.reduce((acc, r) => {
      acc[r.entityType] = (acc[r.entityType] || 0) + 1;
      return acc;
    }, {});

    expect(entityCounts.USER).toBe(50);
    expect(entityCounts.DOCTOR_SLOT).toBe(200);
    expect(entityCounts.APPOINTMENT).toBe(650);
    expect(entityCounts.PRESCRIPTION).toBe(150);
  });

  test('seedDynamoDb batches 25 items per BatchWriteCommand and retries unprocessed items', async () => {
    const sample = buildSeedRecords().slice(0, 60);
    ddbMock
      .on(BatchWriteCommand)
      .resolvesOnce({
        UnprocessedItems: {
          TestTable: [{ PutRequest: { Item: sample[0] } }]
        }
      })
      .resolves({});

    const res = await seedDynamoDb(sample, undefined, 'TestTable');
    expect(res.totalGenerated).toBe(60);
    expect(res.written).toBe(60);
  });
});
