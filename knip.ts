import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  ignore: [
    'packages/**/dist/**',
    'packages/httpsnippet-client-api/test/__datasets__/**/*.{js,ts}',
    'packages/test-utils/sdks/**/*.ts',
  ],
  ignoreDependencies: [
    '@readme/oas-examples', // these are used in our SDK fixtures
    'har-format', // this is loaded via `@types/har-format`
  ],
  oxfmt: {
    config: ['oxfmt.config.ts'],
  },
  oxlint: {
    config: ['oxlint.config.ts'],
  },
  treatConfigHintsAsErrors: false,
  workspaces: {
    'packages/test-utils': {
      entry: ['nock-mocks.ts'],
    },
  },
  vitest: {
    config: ['vitest.config.ts'],
    entry: ['packages/**/test/**/*.test.ts'],
  },
};

export default config;
