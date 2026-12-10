import type { SnippetMock } from './utils.js';
import type { Request } from '@readme/httpsnippet';
import type { ClientPlugin } from '@readme/httpsnippet/targets';
import type { HttpMethods, OpenAPIDocument } from 'oas/types';

import { readdirSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

import { addClientPlugin, HTTPSnippet } from '@readme/httpsnippet';
import readme from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import openapi32Features from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import oasToHar from '@readme/oas-to-har';
import toBeAValidOpenAPIDefinition from 'jest-expect-openapi';
import Oas from 'oas';
import { beforeEach, describe, expect, it } from 'vitest';

import plugin from '../src/index.js';

expect.extend({ toBeAValidOpenAPIDefinition });

const DATASETS_DIR = path.join(__dirname, '__datasets__');
const SNIPPETS = readdirSync(DATASETS_DIR);

function getSnippetDataset(snippet): Promise<SnippetMock> {
  return import(path.join(DATASETS_DIR, snippet, 'index')).then(r => r.default);
}

describe('httpsnippet-client-api', () => {
  beforeEach(() => {
    try {
      addClientPlugin(plugin as ClientPlugin);
    } catch (err) {
      if (err.message !== 'The supplied custom target client already exists, please use a different key') {
        throw err;
      }
    }
  });

  it('should have info', () => {
    expect(plugin).toHaveProperty('target', 'node');
    expect(plugin.client).toHaveProperty('info');
    expect(plugin.client.info).toStrictEqual({
      key: 'api',
      title: 'API',
      link: 'https://npm.im/api',
      description: 'Automatic SDK generation from an OpenAPI definition.',
      extname: '.js',
      installation: expect.any(Function),
    });
  });

  it('should supply an installation command', async () => {
    const { har } = await getSnippetDataset('petstore');

    expect(new HTTPSnippet(har).installation('node', 'api')).toStrictEqual(['npx api install "{packageName}"']);
  });

  it('should error if no `api` config was supplied', async () => {
    const { har } = await getSnippetDataset('petstore');
    const snippet = new HTTPSnippet(har);

    expect(() => snippet.convert('node', 'api')).toThrow(/must have an `api` config supplied/);
    expect(() => snippet.convert('node', 'api', {})).toThrow(/must have an `api` config supplied/);
  });

  it('should error if no `api.definition` was supplied', async () => {
    const { har } = await getSnippetDataset('petstore');
    const snippet = new HTTPSnippet(har);

    expect(() =>
      snippet.convert('node', 'api', {
        api: {
          registryURI: '@developers/v2.0#17273l2glm9fq4l5',
        },
      }),
    ).toThrow(/must have an `api.definition` option supplied/);
  });

  it('should error if no `api.registryURI` was supplied', async () => {
    const { har } = await getSnippetDataset('petstore');
    const snippet = new HTTPSnippet(har);

    expect(() =>
      snippet.convert('node', 'api', {
        api: {
          definition: readme,
        },
      }),
    ).toThrow(/must have an `api.registryURI` option supplied/);
  });

  // This test should fail because the url in the HAR is missing `/v1` in the path.
  it('should error if no matching operation was found in the supplied API definition', () => {
    const har = {
      httpVersion: 'HTTP/1.1',
      method: 'GET',
      queryString: [
        { name: 'perPage', value: '10' },
        { name: 'page', value: '1' },
      ],
      url: 'https://dash.readme.com/api/api-specification',
    };

    const snippet = new HTTPSnippet(har as Request);

    expect(() =>
      snippet.convert('node', 'api', {
        api: {
          definition: readme,
          registryURI: '@developers/v2.0#17273l2glm9fq4l5',
        },
      }),
    ).toThrow(/unable to locate a matching operation/i);
  });

  describe('snippets', () => {
    describe.each(SNIPPETS)('%s', snippet => {
      it('should generate the expected snippet', async () => {
        const mock = await getSnippetDataset(snippet);

        // `OpenAPIParser.validate()` updates the spec that's passed and we just want to validate
        // it here so we need to clone the object.
        const spec = JSON.parse(JSON.stringify(mock.definition));

        await expect(spec).toBeAValidOpenAPIDefinition();

        const expected = await fs.readFile(path.join(DATASETS_DIR, snippet, 'output.js'), 'utf-8');

        const code = new HTTPSnippet(mock.har).convert('node', 'api', {
          api: {
            definition: mock.definition,
            registryURI: `@${snippet}/v2.0#17273l2glm9fq4l5`,
          },
        })[0];

        expect(`${code}\n`).toStrictEqual(expected);
      });
    });

    describe('custom variable names', () => {
      it('should support custom SDK variable names', async () => {
        const mock = await getSnippetDataset('petstore');

        const code = new HTTPSnippet(mock.har).convert('node', 'api', {
          api: {
            definition: mock.definition,
            identifier: 'developers',
            registryURI: '@developers/v2.0#17273l2glm9fq4l5',
          },
        })[0];

        expect(code).toBe(`import developers from '@api/developers';

developers.auth('123');
developers.findPetsByStatus({status: 'available', accept: 'application/xml'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should make an unsafe variable name safe', async () => {
        const mock = await getSnippetDataset('petstore');

        const code = new HTTPSnippet(mock.har).convert('node', 'api', {
          api: {
            definition: mock.definition,
            identifier: 'metro-transit',
            registryURI: '@metro-transit/v2.0#17273l2glm9fq4l5',
          },
        })[0];

        expect(code).toBe(`import metroTransit from '@api/metro-transit';

metroTransit.auth('123');
metroTransit.findPetsByStatus({status: 'available', accept: 'application/xml'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });
    });

    describe('OpenAPI 3.2', () => {
      it('should generate a snippet for the query method', () => {
        const har = {
          bodySize: 0,
          cookies: [],
          headers: [{ name: 'content-type', value: 'application/json' }],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'QUERY',
          postData: {
            mimeType: 'application/json',
            text: JSON.stringify({ filter: 'quarterly' }),
          },
          queryString: [],
          url: 'https://httpbin.org/anything/documents',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: {
            definition: openapi32Features,
            identifier: 'features',
            registryURI: '@features/v1.0#17273l2glm9fq4l5',
          },
        })[0];

        expect(code).toBe(`import features from '@api/features';

features.queryDocuments({filter: 'quarterly'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should generate a snippet for a form-urlencoded querystring parameter', () => {
        const oas = Oas.init(structuredClone(openapi32Features) as OpenAPIDocument);
        const har = oasToHar(oas, oas.operation('/anything/documents/search', 'get'), {
          query: { term: 'quarterly', limit: 5 },
        }).log.entries[0].request;

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: {
            definition: openapi32Features,
            identifier: 'features',
            registryURI: '@features/v1.0#17273l2glm9fq4l5',
          },
        })[0];

        expect(code).toBe(`import features from '@api/features';

features.searchDocuments({term: 'quarterly', limit: '5'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should generate a snippet for a non-form querystring parameter', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'filter',
                    in: 'querystring',
                    content: { 'application/json': { schema: { type: 'object' } } },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(definition);
        const har = oasToHar(oas, oas.operation('/search', 'get'), {
          query: { filter: { term: 'quarterly', tags: ['a', 'b'] } },
        }).log.entries[0].request;

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toBe(`import qs from '@api/qs';

qs.search({filter: {term: 'quarterly', tags: ['a', 'b']}})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should show a raw querystring segment that cannot be decoded as it was sent', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  { name: 'q', in: 'querystring', content: { 'text/plain': { schema: { type: 'string' } } } },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const har = {
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'GET',
          queryString: [],
          url: 'https://httpbin.org/search?50%off',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toBe(`import qs from '@api/qs';

qs.search({q: '50%off'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should generate a valid accessor for a custom method with a hyphen', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'custom', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/devices': {
              additionalOperations: { 'M-SEARCH': { responses: { 200: { description: 'OK' } } } },
            },
          },
        } as unknown as OpenAPIDocument;

        const har = {
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'M-SEARCH',
          queryString: [],
          url: 'https://httpbin.org/devices',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'custom', registryURI: '@custom/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain('custom.mSearchDevices()');
      });

      it('should decode the values of a form-urlencoded querystring parameter', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'search',
                    in: 'querystring',
                    content: {
                      'application/x-www-form-urlencoded': {
                        schema: {
                          type: 'object',
                          properties: {
                            filter: { type: 'object' },
                            sort: { type: 'array', items: { type: 'object' } },
                            tags: { type: 'array', items: { type: 'string' } },
                            meta: { type: 'string' },
                            range: { type: 'object' },
                            term: { type: 'string' },
                          },
                        },
                        encoding: {
                          meta: { contentType: 'application/json' },
                          range: { style: 'deepObject', explode: true },
                        },
                      },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(structuredClone(definition));
        const har = oasToHar(oas, oas.operation('/search', 'get'), {
          query: {
            filter: { a: 1 },
            sort: [{ by: 'date' }],
            tags: ['x'],
            meta: 'hi',
            range: { min: 1 },
            term: 'a b',
          },
        }).log.entries[0].request;

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain('filter: {a: 1}');
        expect(code).toContain("sort: [{by: 'date'}]");
        expect(code).toContain("tags: ['x']");
        expect(code).toContain("meta: 'hi'");
        expect(code).toContain("range: {min: '1'}");
        expect(code).toContain("term: 'a b'");
        expect(code).not.toContain('%');
      });

      it('should keep a non-form querystring value with `=` and `&` in it whole', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          components: { securitySchemes: { key: { type: 'apiKey', in: 'query', name: 'api_key' } } },
          security: [{ key: [] }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  { name: 'q', in: 'querystring', content: { 'text/plain': { schema: { type: 'string' } } } },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const har = {
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'GET',
          queryString: [],
          url: 'https://httpbin.org/search?api_key=123&a=b&c',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toBe(`import qs from '@api/qs';

qs.auth('123');
qs.search({q: 'a=b&c'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });

      it('should rebuild a non-form querystring from the HAR in the order it was written', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  { name: 'q', in: 'querystring', content: { 'text/plain': { schema: { type: 'string' } } } },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const har = {
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'GET',
          queryString: [
            { name: 'z', value: 'b+c' },
            { name: 'a', value: '1' },
          ],
          url: 'https://httpbin.org/search?f',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain("qs.search({q: 'z=b+c&a=1&f'})");
      });

      it('should decode form querystring values when the schema is a `$ref` or composed', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          components: {
            schemas: {
              Search: {
                allOf: [
                  { type: 'object', properties: { term: { type: 'string' } } },
                  { type: 'object', properties: { filter: { $ref: '#/components/schemas/Filter' } } },
                ],
              },
              Filter: { type: 'object', properties: { a: { type: 'integer' } } },
            },
          },
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'search',
                    in: 'querystring',
                    content: {
                      'application/x-www-form-urlencoded': { schema: { $ref: '#/components/schemas/Search' } },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(structuredClone(definition));
        const har = oasToHar(oas, oas.operation('/search', 'get'), {
          query: { term: 'a b', filter: { a: 1 }, extra: 'x y' },
        }).log.entries[0].request;

        // The definition is passed as is, without being dereferenced.
        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain("term: 'a b'");
        expect(code).toContain('filter: {a: 1}');
        expect(code).toContain("extra: 'x y'");
        expect(code).not.toContain('%');
      });

      it('should decode form querystring values when the schema refers back to itself', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          components: {
            schemas: {
              Search: {
                type: 'object',
                properties: { term: { type: 'string' } },
                allOf: [
                  { $ref: '#/components/schemas/Search' },
                  { properties: { filter: { $ref: '#/components/schemas/Filter' } } },
                ],
              },
              // Deciding whether `filter` is JSON-encoded walks its branches, back to itself.
              Filter: { anyOf: [{ $ref: '#/components/schemas/Filter' }, { type: 'string' }] },
            },
          },
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'search',
                    in: 'querystring',
                    content: {
                      'application/x-www-form-urlencoded': { schema: { $ref: '#/components/schemas/Search' } },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const har = {
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'GET',
          queryString: [
            { name: 'term', value: 'a%20b' },
            { name: 'filter', value: 'c%20d' },
          ],
          url: 'https://httpbin.org/search?term=a%20b&filter=c%20d',
        } as Request;

        const code = new HTTPSnippet(har).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain("term: 'a b'");
        expect(code).toContain("filter: 'c d'");
      });

      it('should find a custom method that the HAR has in a different case', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'custom', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            // `/other` comes first, so it keeps `purgeFiles` and `Purge` gets the suffix.
            '/other': {
              get: { operationId: 'purgeFiles', responses: { 200: { description: 'OK' } } },
            },
            '/files': {
              additionalOperations: { Purge: { responses: { 200: { description: 'OK' } } } },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(structuredClone(definition));
        const har = oasToHar(oas, oas.operation('/files', 'Purge' as HttpMethods)).log.entries[0].request;
        expect(har.method).toBe('PURGE');

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'custom', registryURI: '@custom/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain('custom.purgeFiles2()');
      });

      it('should decode object values for schemas that describe an object without `type: object`', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'search',
                    in: 'querystring',
                    content: {
                      'application/x-www-form-urlencoded': {
                        schema: {
                          type: 'object',
                          properties: {
                            nullable: { type: ['object', 'null'] },
                            untyped: { properties: { a: { type: 'integer' } } },
                            composed: { oneOf: [{ type: 'string' }, { type: 'object' }] },
                            list: { type: 'array', items: { type: ['object', 'null'] } },
                          },
                        },
                      },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(structuredClone(definition));
        const har = oasToHar(oas, oas.operation('/search', 'get'), {
          query: { nullable: { a: 1 }, untyped: { a: 1 }, composed: { a: 1 }, list: [{ a: 1 }] },
        }).log.entries[0].request;

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain('nullable: {a: 1}');
        expect(code).toContain('untyped: {a: 1}');
        expect(code).toContain('composed: {a: 1}');
        expect(code).toContain('list: [{a: 1}]');
      });

      it('should keep a single-item array with a JSON `contentType` as an array', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/search': {
              get: {
                operationId: 'search',
                parameters: [
                  {
                    name: 'search',
                    in: 'querystring',
                    content: {
                      'application/x-www-form-urlencoded': {
                        schema: { type: 'object', properties: { tags: { type: 'array', items: { type: 'string' } } } },
                        encoding: { tags: { contentType: 'application/json' } },
                      },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const oas = Oas.init(structuredClone(definition));
        const har = oasToHar(oas, oas.operation('/search', 'get'), { query: { tags: ['a'] } }).log.entries[0].request;

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: { definition, identifier: 'qs', registryURI: '@qs/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain("qs.search({tags: ['a']})");
      });

      it('should give a custom method with no usable characters a valid accessor', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'custom', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: { '/': { additionalOperations: { '*': { responses: { 200: { description: 'OK' } } } } } },
        } as unknown as OpenAPIDocument;

        const code = new HTTPSnippet({
          bodySize: 0,
          cookies: [],
          headers: [],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: '*',
          queryString: [],
          url: 'https://httpbin.org/',
        } as Request).convert('node', 'api', {
          api: { definition, identifier: 'custom', registryURI: '@custom/v1.0#17273l2glm9fq4l5' },
        })[0];

        expect(code).toContain('custom.operation()');
      });

      it('should tell apart custom methods that differ only in case', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'custom', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/files': {
              additionalOperations: {
                COPY: { operationId: 'copyFile', responses: { 200: { description: 'OK' } } },
                Copy: { operationId: 'copyFileLegacy', responses: { 200: { description: 'OK' } } },
              },
            },
          },
        } as unknown as OpenAPIDocument;

        const snippet = (method: string) =>
          new HTTPSnippet({
            bodySize: 0,
            cookies: [],
            headers: [],
            headersSize: 0,
            httpVersion: 'HTTP/1.1',
            method,
            queryString: [],
            url: 'https://httpbin.org/files',
          } as Request).convert('node', 'api', {
            api: { definition, identifier: 'custom', registryURI: '@custom/v1.0#17273l2glm9fq4l5' },
          })[0];

        expect(snippet('COPY')).toContain('custom.copyFile()');
        expect(snippet('Copy')).toContain('custom.copyFileLegacy()');
      });

      it('should give an operation a unique accessor when its name collides with another', () => {
        const definition = {
          openapi: '3.2.0',
          info: { title: 'custom', version: '1.0.0' },
          servers: [{ url: 'https://httpbin.org' }],
          paths: {
            '/devices': {
              additionalOperations: { 'M-SEARCH': { responses: { 200: { description: 'OK' } } } },
            },
            '/other': {
              get: { operationId: 'mSearchDevices', responses: { 200: { description: 'OK' } } },
            },
          },
        } as unknown as OpenAPIDocument;

        const snippet = (method: string, pathname: string) =>
          new HTTPSnippet({
            bodySize: 0,
            cookies: [],
            headers: [],
            headersSize: 0,
            httpVersion: 'HTTP/1.1',
            method,
            queryString: [],
            url: `https://httpbin.org${pathname}`,
          } as Request).convert('node', 'api', {
            api: { definition, identifier: 'custom', registryURI: '@custom/v1.0#17273l2glm9fq4l5' },
          })[0];

        expect(snippet('M-SEARCH', '/devices')).toContain('custom.mSearchDevices()');
        expect(snippet('GET', '/other')).toContain('custom.mSearchDevices2()');
      });

      it('should generate a snippet for an additionalOperations method', () => {
        const har = {
          bodySize: 0,
          cookies: [],
          headers: [{ name: 'Destination', value: '/archive/file_1' }],
          headersSize: 0,
          httpVersion: 'HTTP/1.1',
          method: 'COPY',
          postData: { mimeType: 'application/octet-stream' },
          queryString: [],
          url: 'https://httpbin.org/anything/files/file_1',
        };

        const code = new HTTPSnippet(har as Request).convert('node', 'api', {
          api: {
            definition: openapi32Features,
            identifier: 'features',
            registryURI: '@features/v1.0#17273l2glm9fq4l5',
          },
        })[0];

        expect(code).toBe(`import features from '@api/features';

features.copyFile({id: 'file_1', Destination: '/archive/file_1'})
  .then(({ data }) => console.log(data))
  .catch(err => console.error(err));`);
      });
    });
  });
});
