/**
 * Updates packageInfo.ts and schema.json from the current package.
 *
 * Builds run this from `prebuild`. The release version bump writes
 * `packageInfo.ts` on its own, via `writePackageInfo.mjs`, so that file is
 * already updated in the commit that gets tagged and published to GitHub.
 */
import fs from 'node:fs';

import { lockfileSchema } from '../src/lockfileSchema.js';

import { writePackageInfo } from './writePackageInfo.mjs';

const formattedSchema = JSON.stringify(lockfileSchema, null, 2);
fs.writeFileSync('./schema.json', formattedSchema);
writePackageInfo();
