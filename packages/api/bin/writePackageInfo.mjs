/**
 * Writes `src/packageInfo.ts` from this package's `package.json`.
 *
 * This stays free of project imports so the release version bump can run it
 * before workspace packages have been built. `buildVersionedFiles.ts` uses the
 * same writer when it refreshes `schema.json`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const defaultPackageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @param {string} name
 * @param {string} version
 */
export function renderPackageInfo(name, version) {
  return `// This file is automatically updated by the build script.
export const PACKAGE_NAME = '${name}';
export const PACKAGE_VERSION = '${version}';
`;
}

/**
 * @param {string} [packageDir]
 */
export function writePackageInfo(packageDir = defaultPackageDir) {
  const packageJsonPath = path.join(packageDir, 'package.json');
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read package version from ${packageJsonPath}`, { cause: error });
  }

  const destination = path.join(packageDir, 'src', 'packageInfo.ts');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, renderPackageInfo(pkg.name, pkg.version));
}

const invokedDirectly =
  process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (invokedDirectly) {
  writePackageInfo();
}
