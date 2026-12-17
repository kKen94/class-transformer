// Every test runs in the time zone of St. John's, Newfoundland: 3 hours 30 minutes behind UTC, with daylight saving
// time, so that a mistake in the handling of time zones shows on any machine. CI runs the tests once more with TZ=UTC.
// Jest reads this file before it starts the processes of the tests, which inherit the variable (time-zone.spec.ts).
process.env.TZ ||= 'America/St_Johns';

// Two projects, one per decorator implementation of TypeScript. The tests in test/functional run in both;
// test/experimental-decorators and test/standard-decorators hold what only one of them can do. The specs directly in
// test/ check the project itself, such as its file names, and run once.
const common = {
  testEnvironment: 'node',
  // The sources import each other with the .js extension that Node ESM needs; Jest resolves the .ts file.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};

/** @type {import('jest').Config} */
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
  // The tests of a file run in a random order, so that a test that needs another to run first shows. Jest prints the
  // seed of the run, and `--seed=<seed>` repeats its order.
  randomize: true,
  collectCoverageFrom: [
    'src/**/*.ts',
    // An index file only re-exports, and a file of types leaves no code in the JavaScript (naming.spec.ts).
    '!src/**/index.ts',
    '!src/**/*.interface.ts',
    '!src/**/*.type.ts',
  ],
  // Every statement, branch, function and line of src/ runs in the tests, as measured on 16 December 2026: a change
  // that leaves code untested fails the check. Never lower these floors.
  coverageThreshold: {
    global: { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
