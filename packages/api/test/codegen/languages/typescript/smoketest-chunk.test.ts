import realWorldAPIs from '@api/test-utils/datasets/real-world-apis.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';

import { selectSmokeChunk } from './smoketest-chunk.js';

describe('selectSmokeChunk', () => {
  const dataset = Array.from({ length: 23 }, (_, index) => index);

  it('should cover every API exactly once, with the remainder on the last chunk', () => {
    const chunks = 4;
    const selected = Array.from({ length: chunks }, (_, index) =>
      selectSmokeChunk(dataset, String(chunks), String(index + 1)),
    );

    expect(selected.map(chunk => chunk.length)).toStrictEqual([5, 5, 5, 8]);
    expect(selected.flat()).toStrictEqual(dataset);
  });

  it('should reject the out-of-range chunk that the monthly workflow was passing', () => {
    // The workflow matrix runs chunks 1–15, but SMOKETEST_CHUNKS was hardcoded to 10.
    expect(() => selectSmokeChunk(dataset, '10', '12')).toThrow(/SMOKETEST_CHUNK=12 SMOKETEST_CHUNKS=10/);
  });

  it('should reject a chunk that selects nothing', () => {
    expect(() => selectSmokeChunk([1, 2], '5', '1')).toThrow(/selected no APIs/);
  });

  it('should give every CI chunk of the real dataset at least one API', () => {
    const chunks = 15;
    const selected = Array.from({ length: chunks }, (_, index) =>
      selectSmokeChunk(realWorldAPIs, String(chunks), String(index + 1)),
    );

    expect(selected.every(chunk => chunk.length > 0)).toBe(true);
    expect(selected.flat()).toStrictEqual(realWorldAPIs);
  });
});
