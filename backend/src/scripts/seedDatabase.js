const { BatchWriteCommand } = require('@aws-sdk/lib-dynamodb');
const { docClient } = require('../config/aws');
const config = require('../config/env');
const { buildSeedRecords } = require('../utils/seedDataGenerator');

const BATCH_SIZE = 25;

const seedDynamoDb = async (records = buildSeedRecords(), client = docClient, tableName = config.dynamoTableName) => {
  let written = 0;

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const chunk = records.slice(i, i + BATCH_SIZE);
    let requestItems = {
      [tableName]: chunk.map((item) => ({
        PutRequest: { Item: item }
      }))
    };

    let attempt = 0;
    while (requestItems[tableName] && requestItems[tableName].length > 0 && attempt < 5) {
      const res = await client.send(new BatchWriteCommand({ RequestItems: requestItems }));
      const unprocessed = res?.UnprocessedItems?.[tableName] || [];
      written += requestItems[tableName].length - unprocessed.length;
      requestItems = unprocessed.length > 0 ? { [tableName]: unprocessed } : {};
      attempt += 1;
    }
  }

  return {
    totalGenerated: records.length,
    written
  };
};

/* istanbul ignore next */
if (require.main === module) {
  seedDynamoDb()
    .then((summary) => {
      console.log(`Seed complete: ${summary.written}/${summary.totalGenerated} records written to ${config.dynamoTableName}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = {
  seedDynamoDb
};
