# @readme/api-core

## 8.1.0

### Minor Changes

- b8ac53f: chore(deps): move OpenAPI tooling onto the `oas@40` line
- 1806604: Support for OpenAPI 3.2 SDK generation.
  
  SDK method names are now unique. If two operations end up with the same method name, the first one in path order keeps it and later ones get a numeric suffix (`getPets2`). Previously the last one kept the name and the others were left out of the SDK, so regenerating an SDK for a definition with clashing names can point an existing method at a different operation.

### Patch Changes

- 7b2a063: chore(deps-dev): update development dependencies
- e622781: chore(deps-dev): bump the minor-development-deps group with 8 updates
- fc6dd01: docs: fix typos in source comments and how-it-works docs
- 5c15278: chore(deps-dev): bump the minor-production-deps group with 3 updates

## 8.0.0

### Major Changes

- be1ac0e: Dropping support for Node 20. Node 22 is now the minimum supported release.

### Patch Changes

- 94b1e92: chore(deps): bump nock from 14.0.17 to 15.0.5
- 314c142: Keep nested required object defaults in their parent
- 7bc6484: chore(deps): bump the minor-production-deps group across 1 directory with 6 updates

## 7.0.3

### Patch Changes

- 0ed8c77: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates
- 9330356: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates

## 7.0.2

### Patch Changes

- dece4fb: chore(deps): bump the minor-production-deps group with 2 updates

## 7.0.0

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.
- 0e59f83: Adding support for supplying custom `RequestInit` options.
- d89c23d: Export `FetchError` as a named export from the package root, so it can be imported directly from `@readme/api-core` instead of the `@readme/api-core/errors/fetchError` subpath.

### Patch Changes

- eb2a0e3: Upgrading out of date dev dependencies.
- f4b6bad: Updating out of date dependencies.

## 7.0.0-next.18

### Minor Changes

- d89c23d: Export `FetchError` as a named export from the package root, so it can be imported directly from `@readme/api-core` instead of the `@readme/api-core/errors/fetchError` subpath.

### Patch Changes

- eb2a0e3: Upgrading out of date dev dependencies.

## 7.0.0-beta.17

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.
