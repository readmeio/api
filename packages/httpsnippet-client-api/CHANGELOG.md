# httpsnippet-client-api

## 8.1.1

### Patch Changes

- 27c1f93: Bump `@readme/httpsnippet` to `^11.6.1`.

## 8.1.0

### Minor Changes

- b8ac53f: chore(deps): move OpenAPI tooling onto the `oas@40` line
- 1806604: Support for OpenAPI 3.2 SDK generation.
  
  SDK method names are now unique. If two operations end up with the same method name, the first one in path order keeps it and later ones get a numeric suffix (`getPets2`). Previously the last one kept the name and the others were left out of the SDK, so regenerating an SDK for a definition with clashing names can point an existing method at a different operation.

### Patch Changes

- 7b2a063: chore(deps-dev): update development dependencies
- e622781: chore(deps-dev): bump the minor-development-deps group with 8 updates
- 5c15278: chore(deps-dev): bump the minor-production-deps group with 3 updates
- 1c65de2: Ensure `@readme/httpsnippet` is installed as a runtime dependency so `npx api install` does not fail with `ERR_MODULE_NOT_FOUND`.

## 8.0.0

### Major Changes

- be1ac0e: Dropping support for Node 20. Node 22 is now the minimum supported release.

### Patch Changes

- 7412101: chore(deps-dev): bump jest-expect-openapi from 9.0.0 to 10.0.0
- 7bc6484: chore(deps): bump the minor-production-deps group across 1 directory with 6 updates

## 7.0.3

### Patch Changes

- 0ed8c77: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates
- ec0d7b3: chore(deps): bump content-type from 2.0.0 to 3.1.1
- 9330356: chore(deps): bump the minor-production-deps group across 1 directory with 3 updates

## 7.0.2

### Patch Changes

- dece4fb: chore(deps): bump the minor-production-deps group with 2 updates

## 7.0.1

### Patch Changes

- 77a3e60: Fix `content-type` dependency not having a `default` export for CJS environments.

## 7.0.0

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.

### Patch Changes

- c8969f9: chore(deps): bump content-type
- eb2a0e3: Upgrading out of date dev dependencies.
- f4b6bad: Updating out of date dependencies.

## 7.0.0-next.18

### Patch Changes

- c8969f9: chore(deps): bump content-type
- eb2a0e3: Upgrading out of date dev dependencies.

## 7.0.0-beta.17

### Minor Changes

- 14c3f6d: Updating our OpenAPI dependencies and refactoring the way we dereference API definitions.
