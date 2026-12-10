/**
 * Changesets writes the version bump and then commits only the files it touched.
 * It does not run package `version` scripts, so `packageInfo.ts` stayed on the
 * previous version inside the commit that `changeset publish` tags and publishes
 * to GitHub.
 *
 * The `api` `version` script rewrites `packageInfo.ts` from the already-bumped
 * `package.json` and stages it. Running it from `getVersionMessage` happens
 * after that bump and before `git commit`, so the new version is part of the
 * release commit.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import defaultCommitFunctions from '@changesets/cli/commit';

const apiDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../packages/api');

/**
 * @param {{ releases: { name: string, type: string }[] }} releasePlan
 */
export function releaseIncludesApi(releasePlan) {
  return releasePlan.releases.some(release => release.name === 'api' && release.type !== 'none');
}

/**
 * Command that runs the `api` package `version` script in that package.
 */
export function versionScriptInvocation() {
  return {
    command: 'npm',
    args: ['run', 'version'],
    options: {
      cwd: apiDirectory,
      stdio: 'inherit',
    },
  };
}

export const versionedFiles = {
  /**
   * @param {{ releases: { name: string, type: string }[] }} releasePlan
   * @param {typeof execFileSync} [run]
   */
  stage(releasePlan, run = execFileSync) {
    if (!releaseIncludesApi(releasePlan)) {
      return;
    }

    const { command, args, options } = versionScriptInvocation();
    run(command, args, options);
  },
};

const commitFunctions = {
  ...defaultCommitFunctions,
  /**
   * @param {{ releases: { name: string, type: string, newVersion: string }[] }} releasePlan
   * @param {{ skipCI?: boolean | 'add' | 'version' } | null | undefined} [options]
   */
  getVersionMessage(releasePlan, options) {
    versionedFiles.stage(releasePlan);
    return defaultCommitFunctions.getVersionMessage(releasePlan, options);
  },
};

export default commitFunctions;
