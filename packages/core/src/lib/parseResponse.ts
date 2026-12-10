import type { Operation } from 'oas/operation';

import { matchesMimeType } from 'oas/utils';

/**
 * Media types for a sequence of JSON values: one per line (JSON Lines and NDJSON), or each prefixed
 * with a record separator (JSON Text Sequences).
 *
 * @note This regex also exists in `api/codegen/languages/typescript`.
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#sequential-media-types}
 */
const JSON_SEQUENCE_MEDIA_TYPE = /^application\/(jsonl|x-ndjson|json-seq)$|\+(jsonl|json-seq)$/i;

function stripMediaTypeParameters(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

/**
 * Whether the operation describes a response with this status and media type as a sequence of
 * items (an OpenAPI 3.2 `itemSchema`). A 3.0 or 3.1 definition can't, so its responses are left as
 * they always were.
 */
function isDescribedAsSequence(operation: Operation, status: number, mediaType: string): boolean {
  // Like codegen, a response can be documented under its exact status, a range (`2XX`), or `default`.
  const range = `${String(status)[0]}XX`;
  const response =
    operation.getResponseByStatusCode(status) ||
    operation.getResponseByStatusCode(range) ||
    operation.getResponseByStatusCode(range.toLowerCase()) ||
    operation.getResponseByStatusCode('default');
  if (!response || !('content' in response) || !response.content) {
    return false;
  }

  return Object.entries(response.content).some(
    ([contentType, media]) =>
      stripMediaTypeParameters(contentType) === mediaType &&
      !!media &&
      typeof media === 'object' &&
      'itemSchema' in media &&
      !('schema' in media),
  );
}

/**
 * Parse a JSON sequence into an array of its values. JSON Text Sequences can spread a value over
 * several lines, so those are only split on the record separator. If any value isn't valid JSON we
 * can't trust the split, so the text is returned as it was received.
 */
function parseJSONSequence(text: string, mediaType: string): unknown[] | string {
  // oxlint-disable-next-line no-control-regex -- JSON Text Sequences separate values with U+001E.
  const separator = mediaType.endsWith('json-seq') ? /\u001e/ : /\r?\n/;

  try {
    return text
      .split(separator)
      .filter(value => value.trim())
      .map(value => JSON.parse(value));
  } catch {
    return text;
  }
}

/**
 * @param operation The operation the response is for. With it, a response that the API definition
 * describes as a JSON sequence is returned as an array of its values.
 */
export default async function parseResponse<HTTPStatus extends number = number>(
  response: Response,
  operation?: Operation,
) {
  const contentType = response.headers.get('Content-Type');
  const isJSON = contentType && (matchesMimeType.json(contentType) || matchesMimeType.wildcard(contentType));

  const responseBody = await response.clone().text();

  let data: any = responseBody;
  const mediaType = contentType ? stripMediaTypeParameters(contentType) : '';
  if (
    operation &&
    JSON_SEQUENCE_MEDIA_TYPE.test(mediaType) &&
    isDescribedAsSequence(operation, response.status, mediaType)
  ) {
    data = parseJSONSequence(responseBody, mediaType);
  } else if (isJSON) {
    try {
      data = JSON.parse(responseBody);
    } catch {
      // If our JSON parsing failed then we can just return plaintext instead.
    }
  }

  return {
    data,
    status: response.status as HTTPStatus,
    headers: response.headers,
    res: response,
  };
}
