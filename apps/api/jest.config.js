module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$|.*\\.e2e-spec\\.ts$',
  transform: {
    '^.+\\.ts$': 'ts-jest',
    '^.+\\.m?js$': ['ts-jest', { tsconfig: { allowJs: true, isolatedModules: true } }],
  },
  transformIgnorePatterns: [
    'node_modules/(?!.*(htmlparser2|domelementtype|domhandler|domutils|dom-serializer|entities))',
  ],
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@babar/shared-types$': '<rootDir>/../../packages/shared-types/src/index.ts',
    '^@babar/validation$': '<rootDir>/../../packages/validation/src/index.ts',
    '^@babar/config$': '<rootDir>/../../packages/config/src/index.ts',
  },
};
