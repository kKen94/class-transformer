// Two projects, one per decorator implementation of TypeScript. The tests in test/functional run in both;
// test/experimental-decorators and test/standard-decorators hold what only one of them can do. The specs directly in
// test/ check the project itself, such as its file names, and run once.
const common = {
  testEnvironment: 'node',
  // The sources import each other with the .js extension that Node ESM needs; Jest resolves the .ts file.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};

export default {
  projects: [
    {
      ...common,
      displayName: 'experimentalDecorators',
      testMatch: [
        '<rootDir>/test/*.spec.ts',
        '<rootDir>/test/functional/**/*.spec.ts',
        '<rootDir>/test/experimental-decorators/**/*.spec.ts',
      ],
      transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/tsconfig.json' }] },
    },
    {
      ...common,
      displayName: 'standard decorators',
      testMatch: ['<rootDir>/test/functional/**/*.spec.ts', '<rootDir>/test/standard-decorators/**/*.spec.ts'],
      transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/standard-decorators/tsconfig.json' }] },
    },
  ],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/index.ts', '!src/**/*.interface.ts', '!src/**/*.type.ts'],
  // The coverage measured on 14 December 2026, rounded down to whole numbers.
  // Raise these floors when coverage grows; never lower them.
  coverageThreshold: {
    global: { statements: 98, branches: 96, functions: 100, lines: 99 },
  },
};
