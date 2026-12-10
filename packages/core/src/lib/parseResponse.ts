import { matchesMimeType } from 'oas/utils';

/**
 * Media types for a sequence of JSON values: one per line (JSON Lines and NDJSON), or each prefixed
 * with a record separator (JSON Text Sequences).
 *
 * @note This regex also exists in `api/codegen/languages/typescript`.
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#sequential-media-types}
 */
const JSON_SEQUENCE_MEDIA_TYPE = /^application\/(jsonl|x-ndjson|json-seq)$|\+(jsonl|json-seq)$/i;

/**
 * Parse a JSON sequence into an array of its values. If any of them isn't valid JSON we can't trust
 * the split, so the text is returned as it was received.
 */
function parseJSONSequence(text: string): unknown[] | string {
  try {
    return (
      text
        // oxlint-disable-next-line no-control-regex -- JSON Text Sequences separate values with U+001E.
        .split(/\r?\n|\u001e/)
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
    );
  } catch {
    return text;
  }
}

export default async function parseResponse<HTTPStatus extends number = number>(response: Response) {
  const contentType = response.headers.get('Content-Type');
  const isJSON = contentType && (matchesMimeType.json(contentType) || matchesMimeType.wildcard(contentType));

  const responseBody = await response.clone().text();

  let data: any = responseBody;
  if (contentType && JSON_SEQUENCE_MEDIA_TYPE.test(contentType.split(';')[0].trim())) {
    data = parseJSONSequence(responseBody);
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
