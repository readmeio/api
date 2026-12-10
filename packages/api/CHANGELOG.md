# api

## 8.1.0

### Minor Changes

- b8ac53f: chore(deps): move OpenAPI tooling onto the `oas@40` line
- 1806604: Support for OpenAPI 3.2 SDK generation.
  
  SDK method names are now unique. If two operations end up with the same method name, the first one in path order keeps it and later ones get a numeric suffix (`getPets2`). Previously the last one kept the name and the others were left out of the SDK, so regenerating an SDK for a definition with clashing names can point an existing method at a different operation.

### Patch Changes

- 7b2a063: chore(deps-dev): update development dependencies
- e622781: chore(deps-dev): bump the minor-development-deps group with 8 updates
- 4a307cc: chore(deps): bump commander from 14.0.3 to 15.1.0
- 6f0c3df: chore(deps): bump fetch-har from 12.0.5 to 12.1.0
- 2c6c095: chore(deps): bump ora from 9.4.1 to 10.0.0
- fc6dd01: docs: fix typos in source comments and how-it-works docs
- 5c15278: chore(deps-dev): bump the minor-production-deps group with 3 updates
- 38c35cb: chore(deps-dev): bump type-fest from 5.10.0 to 6.0.3
- Updated dependencies [7b2a063]
- Updated dependencies [e622781]
- Updated dependencies [b8ac53f]
- Updated dependencies [fc6dd01]
- Updated dependencies [1806604]
- Updated dependencies [5c15278]
- Updated dependencies [1c65de2]
  - @readme/api-core@8.1.0
  - httpsnippet-client-api@8.1.0

## 8.0.1

### Patch Changes

- ae45477: fix: escape comment delimiters in generated SDK JSDoc

## 8.0.0

### Major Changes

- be1ac0e: Dropping support for Node 20. Node 22 is now the minimum supported release.

### Patch Changes

- 94b1e92: chore(deps): bump nock from 14.0.17 to 15.0.5
- 7bc6484: chore(deps): bump the minor-production-deps group across 1 directory with 6 updates
- dc9d4b5: chore(deps-dev): bump the minor-development-deps group across 1 directory with 6 updates
- Updated dependencies [be1ac0e]
- Updated dependencies [94b1e92]
- Updated dependencies [7412101]
- Updated dependencies [314c142]
- Updated dependencies [7bc6484]
  - @readme/api-core@8.0.0
  - httpsnippet-client-api@8.0.0

## 7.0.4

### Patch Changes

- 6d97886: feat: dispatch the `feedback` command to the Restless CLI so `npx api feedback <request-id>` works

## 7.0.3

### Patch Changes

- 0ed8c77: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates
- 9330356: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates
- 180ac14: chore(deps): bump chalk from 5.6.2 to 6.0.1
- 1953234: chore(deps): bump oas-normalize from 16.1.2 to 18.0.2- #1204
- f4ee8e4: chore(deps): bump preferred-pm from 4.1.1 to 5.0.1
- Updated dependencies [0ed8c77]
- Updated dependencies [ec0d7b3]
- Updated dependencies [9330356]
  - @readme/api-core@7.0.3
  - httpsnippet-client-api@7.0.3

## 7.0.2

### Patch Changes

- 80166c4: chore(deps): bump js-yaml from 5.2.1 to 5.2.2
- 46f53e6: feat: only dispatch the `debug` command to the Restless CLI, now published as `restless`
- dece4fb: chore(deps): bump the minor-production-deps group with 2 updates
- Updated dependencies [dece4fb]
  - @readme/api-core@7.0.2
  - httpsnippet-client-api@7.0.2

## 7.0.0

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.

### Patch Changes

- 4ebe518: chore(deps): bump validate-npm-package-name from 7.0.2 to 8.0.0
- 7fc4709: Adding support for calling out to Restless for specific commands.
- 690c8b7: chore(deps): bump fast-uri from 3.1.2 to 3.1.4
- eb2a0e3: Upgrading out of date dev dependencies.
- 0b1ae08: chore(deps): bump ssri from 13.0.0 to 14.0.0
- f4b6bad: Updating out of date dependencies.
- bf3ea87: Updating some documentation in the legacy `api` flow.
- Updated dependencies [c8969f9]
- Updated dependencies [eb2a0e3]
- Updated dependencies [14c3f6d]
- Updated dependencies [0e59f83]
- Updated dependencies [d89c23d]
- Updated dependencies [f4b6bad]
  - httpsnippet-client-api@7.0.0
  - @readme/api-core@7.0.0

## 7.0.0-next.18

### Patch Changes

- 4ebe518: chore(deps): bump validate-npm-package-name from 7.0.2 to 8.0.0
- eb2a0e3: Upgrading out of date dev dependencies.
- 0b1ae08: chore(deps): bump ssri from 13.0.0 to 14.0.0
- Updated dependencies [c8969f9]
- Updated dependencies [eb2a0e3]
- Updated dependencies [d89c23d]
  - httpsnippet-client-api@7.0.0-next.18
  - @readme/api-core@7.0.0-next.18

## 7.0.0-beta.17

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.

### Patch Changes

- Updated dependencies [14c3f6d]
  - httpsnippet-client-api@7.0.0-beta.17
  - @readme/api-core@7.0.0-beta.17
