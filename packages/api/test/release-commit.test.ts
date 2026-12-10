import path from 'node:path';
import { fileURLToPath } from 'node:url';

import defaultCommitFunctions from '@changesets/cli/commit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import commitFunctions, {
  releaseIncludesApi,
  versionedFiles,
  versionScriptInvocation,
} from '../../../.changeset/commit.mjs';

const apiDirectory = path.resolve(fileURLToPath(new URL('../../../packages/api', import.meta.url)));

const options = { skipCI: 'version' as const };

function releasePlan(releases: { name: string; newVersion: string; type: string }[]) {
  return { releases };
}

describe('release commit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should stage versioned files when formatting the release commit message', () => {
    const stage = vi.spyOn(versionedFiles, 'stage').mockImplementation(() => {});
    const plan = releasePlan([
      { name: 'api', newVersion: '8.1.1', type: 'patch' },
      { name: '@readme/api-core', newVersion: '8.1.1', type: 'patch' },
    ]);

    const message = commitFunctions.getVersionMessage(plan, options);

    expect(stage).toHaveBeenCalledWith(plan);
    expect(message).toBe(defaultCommitFunctions.getVersionMessage(plan, options));
    expect(message).toContain('RELEASING: Releasing 2 package(s)');
    expect(message).toContain('api@8.1.1');
    expect(message).toContain('[skip ci]');
  });

  it('should leave the release message unchanged when api is not published', () => {
    const stage = vi.spyOn(versionedFiles, 'stage').mockImplementation(() => {});
    const plan = releasePlan([{ name: '@readme/api-core', newVersion: '8.1.1', type: 'patch' }]);

    expect(commitFunctions.getVersionMessage(plan, options)).toBe(
      defaultCommitFunctions.getVersionMessage(plan, options),
    );
    expect(stage).toHaveBeenCalledWith(plan);
  });

  it('should fail the version commit when updating packageInfo fails', () => {
    vi.spyOn(versionedFiles, 'stage').mockImplementation(() => {
      throw new Error('failed to update packageInfo.ts');
    });

    expect(() =>
      commitFunctions.getVersionMessage(releasePlan([{ name: 'api', newVersion: '8.1.1', type: 'patch' }]), options),
    ).toThrow('failed to update packageInfo.ts');
  });

  it('should keep changeset add commits on the default message', () => {
    expect(commitFunctions.getAddMessage).toBe(defaultCommitFunctions.getAddMessage);

    expect(
      commitFunctions.getAddMessage?.(
        { id: 'test', summary: 'fix the release flow', releases: [{ name: 'api', type: 'patch' }] },
        options,
      ),
    ).toBe('docs(changeset): fix the release flow');
  });
});

describe('api version script', () => {
  it('should run from the api package', () => {
    expect(versionScriptInvocation()).toStrictEqual({
      command: 'npm',
      args: ['run', 'version'],
      options: {
        cwd: apiDirectory,
        stdio: 'inherit',
      },
    });
  });

  it('should run only when api is being published', () => {
    const run = vi.fn<(command: string, args: string[], options: Record<string, unknown>) => void>();

    versionedFiles.stage({ releases: [{ name: 'api', type: 'none' }] }, run);
    versionedFiles.stage({ releases: [{ name: 'httpsnippet-client-api', type: 'patch' }] }, run);

    expect(run).not.toHaveBeenCalled();

    versionedFiles.stage({ releases: [{ name: 'api', type: 'patch' }] }, run);

    expect(run).toHaveBeenCalledExactlyOnceWith('npm', ['run', 'version'], {
      cwd: apiDirectory,
      stdio: 'inherit',
    });
  });

  it('should treat a published api release as included', () => {
    expect(releaseIncludesApi({ releases: [{ name: 'api', type: 'minor' }] })).toBe(true);
    expect(releaseIncludesApi({ releases: [{ name: 'api', type: 'none' }] })).toBe(false);
  });
});
