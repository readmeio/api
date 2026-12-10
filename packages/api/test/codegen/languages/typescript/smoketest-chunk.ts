/**
 * Slice the smoketest dataset the way CI does: `SMOKETEST_CHUNKS` equal jobs, one
 * `SMOKETEST_CHUNK` each. The last chunk absorbs the remainder so every API is
 * covered exactly once.
 *
 * A chunk past the end (for example chunk 12 when only 10 chunks were declared)
 * used to return an empty list. Vitest then failed the file with "No test found"
 * and cancelled the rest of the matrix.
 */
export function selectSmokeChunk<T>(dataset: readonly T[], chunksInput: string, chunkInput: string): T[] {
  const chunks = Number(chunksInput);
  const chunk = Number(chunkInput);

  if (!Number.isInteger(chunks) || chunks < 1 || !Number.isInteger(chunk) || chunk < 1 || chunk > chunks) {
    throw new Error(
      `Invalid smoketest selection SMOKETEST_CHUNK=${chunkInput} SMOKETEST_CHUNKS=${chunksInput}. SMOKETEST_CHUNK must be an integer from 1 through SMOKETEST_CHUNKS.`,
    );
  }

  const chunkSize = Math.floor(dataset.length / chunks);
  const start = chunkSize * (chunk - 1);
  const end = chunk === chunks ? dataset.length : start + chunkSize;
  const selected = dataset.slice(start, end);

  if (selected.length === 0) {
    throw new Error(`Smoketest chunk ${chunk} of ${chunks} selected no APIs from a dataset of ${dataset.length}.`);
  }

  return selected;
}
