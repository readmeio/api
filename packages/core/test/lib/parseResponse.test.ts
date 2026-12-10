import type { OpenAPIDocument } from 'oas/types';

import Oas from 'oas';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import parseResponse from '../../src/lib/parseResponse.js';

const responseBody = JSON.stringify({
  id: 9205436248879918000,
  category: { id: 0 },
  name: '1',
  photoUrls: ['1'],
  tags: [],
});

let response: Response;

function operationFor(responseContent: Record<string, unknown>, openapi = '3.2.0') {
  return Oas.init({
    openapi,
    info: { title: 'sequences', version: '1.0.0' },
    paths: { '/events': { get: { responses: { 200: { description: 'OK', content: responseContent } } } } },
  } as unknown as OpenAPIDocument).operation('/events', 'get');
}

describe('#parseResponse', () => {
  beforeEach(() => {
    response = new Response(responseBody, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'x-custom-header': 'buster',
      },
    });
  });

  it('should parse `application/json` response as json', async () => {
    const { data, status, headers, res } = await parseResponse(response);

    expect(data).toStrictEqual(JSON.parse(responseBody));
    expect(status).toBe(200);
    expect(headers).toHaveHeader('content-type', 'application/json');
    expect(headers).toHaveHeader('x-custom-header', 'buster');
    expect(res).toBeInstanceOf(Response);
  });

  describe('JSON sequences', () => {
    const item = { type: 'object', properties: { a: { type: 'integer' } } };

    it.each([
      ['application/jsonl', 'application/jsonl', '{"a":1}\n{"a":2}\n'],
      ['application/x-ndjson', 'application/x-ndjson; charset=utf-8', '{"a":1}\r\n{"a":2}'],
      ['application/json-seq', 'application/json-seq', '\u001e{"a":1}\n\u001e{"a":2}\n'],
      ['application/json-seq', 'application/json-seq', '\u001e{\n  "a": 1\n}\n\u001e{\n  "a": 2\n}\n'],
    ])('should parse a `%s` sequence (sent as `%s`) into an array of its values', async (declared, sent, body) => {
      const operation = operationFor({ [declared]: { itemSchema: item } });
      const { data } = await parseResponse(new Response(body, { headers: { 'Content-Type': sent } }), operation);

      expect(data).toStrictEqual([{ a: 1 }, { a: 2 }]);
    });

    it('should parse a sequence documented under a status range', async () => {
      const operation = Oas.init({
        openapi: '3.2.0',
        info: { title: 'sequences', version: '1.0.0' },
        paths: {
          '/events': {
            get: {
              responses: { '2XX': { description: 'OK', content: { 'application/jsonl': { itemSchema: item } } } },
            },
          },
        },
      } as unknown as OpenAPIDocument).operation('/events', 'get');

      const { data } = await parseResponse(
        new Response('{"a":1}\n{"a":2}\n', { status: 201, headers: { 'Content-Type': 'application/jsonl' } }),
        operation,
      );

      expect(data).toStrictEqual([{ a: 1 }, { a: 2 }]);
    });

    it('should return a JSON sequence that has an invalid value as text', async () => {
      const body = '{"a":1}\nnot json\n';
      const operation = operationFor({ 'application/jsonl': { itemSchema: item } });
      const { data } = await parseResponse(
        new Response(body, { headers: { 'Content-Type': 'application/jsonl' } }),
        operation,
      );

      expect(data).toBe(body);
    });

    it('should leave a sequence as text when the API definition does not describe it with `itemSchema`', async () => {
      const body = '{"a":1}\n{"a":2}\n';
      const operation = operationFor({ 'application/x-ndjson': { schema: { type: 'string' } } }, '3.1.0');
      const { data } = await parseResponse(
        new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } }),
        operation,
      );

      expect(data).toBe(body);
    });

    it('should leave a sequence as text without an operation to check it against', async () => {
      const body = '{"a":1}\n{"a":2}\n';
      const { data } = await parseResponse(new Response(body, { headers: { 'Content-Type': 'application/jsonl' } }));

      expect(data).toBe(body);
    });
  });

  it('should parse `application/vnd.api+json` as json', async () => {
    response.headers.set('Content-Type', 'application/vnd.api+json');
    const { data, status, headers, res } = await parseResponse(response);

    expect(data).toStrictEqual(JSON.parse(responseBody));
    expect(status).toBe(200);
    expect(headers).toHaveHeader('content-type', 'application/vnd.api+json');
    expect(headers).toHaveHeader('x-custom-header', 'buster');
    expect(res).toBeInstanceOf(Response);
  });

  it('should parse non-json response as text', async () => {
    const nonJsonResponseBody = '<xml-string />';
    const nonJsonResponse = new Response('<xml-string />', {
      status: 202,
      headers: {
        'Content-Type': 'application/xml',
      },
    });

    const { data, status, headers, res } = await parseResponse(nonJsonResponse);

    expect(data).toBe(nonJsonResponseBody);
    expect(status).toBe(202);
    expect(headers).toHaveHeader('content-type', 'application/xml');
    expect(res).toBeInstanceOf(Response);
  });

  it('should not error if invalid json is returned', async () => {
    // `JSON.parse('plain text')` will throw an exception, but if that happens we should just treat
    // the content as plain text.
    const invalidJsonResponse = new Response('plain text', {
      status: 404,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const { data, status, headers, res } = await parseResponse(invalidJsonResponse);

    expect(data).toBe('plain text');
    expect(status).toBe(404);
    expect(headers).toHaveHeader('content-type', 'application/json');
    expect(res).toBeInstanceOf(Response);
  });

  it('should default to JSON with wildcard content-type', async () => {
    const wildcardResponse = new Response(responseBody, {
      headers: {
        'Content-Type': '*/*',
      },
    });

    const { data, status, headers, res } = await parseResponse(wildcardResponse);

    expect(data).toStrictEqual(JSON.parse(responseBody));
    expect(status).toBe(200);
    expect(headers).toHaveHeader('content-type', '*/*');
    expect(res).toBeInstanceOf(Response);
  });

  it('should return with empty string if there is no response', async () => {
    const emptyResponse = new Response(null, {
      status: 204,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const { data, status, headers, res } = await parseResponse(emptyResponse);

    expect(data).toBe('');
    expect(status).toBe(204);
    expect(headers).toHaveHeader('content-type', 'application/json');
    expect(res).toBeInstanceOf(Response);
  });

  it('should not modify original response object', async () => {
    const responseMethodSpyText = vi.spyOn(response, 'text');
    const responseMethodSpyArrayBuffer = vi.spyOn(response, 'arrayBuffer');
    const responseMethodSpyJson = vi.spyOn(response, 'json');

    await parseResponse(response);

    expect(responseMethodSpyText).not.toHaveBeenCalled();
    expect(responseMethodSpyArrayBuffer).not.toHaveBeenCalled();
    expect(responseMethodSpyJson).not.toHaveBeenCalled();
  });
});
