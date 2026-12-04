/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest/presets/default-esm",
  testEnvironment: "node",

  roots: ["<rootDir>/src"],

  moduleFileExtensions: ["ts", "js", "json"],

  extensionsToTreatAsEsm: [".ts"],

  transform: {
    // Mobile wallet modules exercised by wallet-management.test.ts. Babel only
    // strips types and keeps ES modules; ts-jest cannot be used here because it
    // reuses one tsconfig (the backend's NodeNext one) for every file.
    "/apps/mobile/src/.+\\.tsx?$": [
      "babel-jest",
      {
        babelrc: false,
        configFile: false,
        presets: [
          require.resolve("@babel/preset-typescript", {
            paths: [require("path").resolve(__dirname, "../../apps/mobile")],
          }),
        ],
      },
    ],
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: "<rootDir>/tsconfig.json",
      },
    ],
  },

  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    // React Native native modules, for tests that run the real mobile wallet
    // code (apps/mobile/src) against this backend — see test-stubs/.
    "^@react-native-async-storage/async-storage$":
      "<rootDir>/test-stubs/async-storage.ts",
    "^react-native-keychain$": "<rootDir>/test-stubs/keychain.ts",
    "^react-native-biometrics$": "<rootDir>/test-stubs/biometrics.ts",
  },

  // Redirects DATABASE_URL to the isolated test database (see jest.test-db.cjs).
  setupFiles: ["<rootDir>/../../jest.setup.cjs"],
  globalSetup: "<rootDir>/jest.global-setup.cjs",

  testPathIgnorePatterns: [
    "/node_modules/",
    "/__tests__/helpers.ts",
    "/__tests__/srs/harness.ts",
  ],
};
