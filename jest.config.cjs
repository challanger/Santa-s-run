/** Game rules live in src/logic and never import Phaser, so plain Node is enough. */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: { module: 'CommonJS', moduleResolution: 'node10', ignoreDeprecations: '6.0', esModuleInterop: true, isolatedModules: true, types: ['jest', 'node'] } }] },
  collectCoverageFrom: ['src/logic/**/*.ts'],
};
