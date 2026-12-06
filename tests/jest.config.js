const path = require('path');

module.exports = {
  rootDir: path.resolve(__dirname, '..'),
  coverageProvider: 'v8',
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.aws-sam', '<rootDir>/frontend-web', '<rootDir>/frontend-mobile'],
  modulePaths: [
    '<rootDir>/backend/node_modules',
    '<rootDir>/tests/node_modules'
  ],
  collectCoverageFrom: [
    'backend/src/**/*.js',
    '!backend/src/server.js',
    '!backend/src/scripts/seedDatabase.js'
  ],
  coverageDirectory: '<rootDir>/tests/coverage',
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  }
};
