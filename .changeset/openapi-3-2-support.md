---
"api": minor
"@readme/api-core": minor
"httpsnippet-client-api": minor
---

Support for OpenAPI 3.2 SDK generation.

SDK method names are now unique. If two operations end up with the same method name, the first one in path order keeps it and later ones get a numeric suffix (`getPets2`). Previously the last one kept the name and the others were left out of the SDK, so regenerating an SDK for a definition with clashing names can point an existing method at a different operation.
