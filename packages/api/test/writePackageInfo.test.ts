import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { renderPackageInfo, writePackageInfo } from '../bin/writePackageInfo.mjs';
import pkg from '../package.json' with { type: 'json' };

describe('writePackageInfo', () => {
  const directories: string[] = [];

  afterEach(() => {
    directories.forEach(directory => {
      fs.rmSync(directory, { force: true, recursive: true });
    });
  });

  it('should render the package constants', () => {
    expect(renderPackageInfo('api', '8.1.0')).toBe(`// This file is automatically updated by the build script.
export const PACKAGE_NAME = 'api';
export const PACKAGE_VERSION = '8.1.0';
`);
  });

  it('should write packageInfo.ts from package.json', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'package-info-'));
    directories.push(directory);
    fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ name: 'api', version: '9.9.9' }));

    writePackageInfo(directory);

    expect(fs.readFileSync(path.join(directory, 'src', 'packageInfo.ts'), 'utf8')).toBe(
      renderPackageInfo('api', '9.9.9'),
    );
  });

  it('should throw when package.json cannot be parsed', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'package-info-'));
    directories.push(directory);
    fs.writeFileSync(path.join(directory, 'package.json'), '{');

    expect(() => writePackageInfo(directory)).toThrow(`Unable to read package version from ${directory}/package.json`);
  });

  it('should refresh packageInfo when the script is executed', () => {
    const packageDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
    const result = spawnSync(process.execPath, ['bin/writePackageInfo.mjs'], {
      cwd: packageDir,
      encoding: 'utf8',
    });

    expect(result.status).toBe(0);
    expect(fs.readFileSync(path.join(packageDir, 'src', 'packageInfo.ts'), 'utf8')).toBe(
      renderPackageInfo(pkg.name, pkg.version),
    );
  });
});
