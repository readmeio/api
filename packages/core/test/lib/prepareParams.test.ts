import type { HttpMethods, OpenAPIDocument } from 'oas/types';

import fs from 'node:fs';

import { dereferenceAPI } from '@api/test-utils';
import basiqSpec from '@api/test-utils/definitions/basiq.json' with { type: 'json' };
import nestedDefaultsSpec from '@api/test-utils/definitions/nested-defaults.json' with { type: 'json' };
import payloadExamples from '@api/test-utils/definitions/payloads.json' with { type: 'json' };
import fileUploadsSpec from '@readme/oas-examples/3.0/json/file-uploads.json' with { type: 'json' };
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import readmeLegacy from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import security from '@readme/oas-examples/3.0/json/security.json' with { type: 'json' };
import uspto from '@readme/oas-examples/3.0/json/uspto.json' with { type: 'json' };
import parametersStyleSpec from '@readme/oas-examples/3.1/json/parameters-style.json' with { type: 'json' };
import openapi32Features from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import Oas from 'oas';
import { beforeEach, describe, expect, it } from 'vitest';

import prepareParams from '../../src/lib/prepareParams.js';

function querystringSpec(operation: Record<string, unknown>) {
  return dereferenceAPI({
    openapi: '3.2.0',
    info: { title: 'querystring', version: '1.0.0' },
    paths: { '/search': { ...operation } },
  } as unknown as OpenAPIDocument).then(Oas.init);
}

function formQuerystring(schema: Record<string, unknown>, name = 'search') {
  return { name, in: 'querystring', content: { 'application/x-www-form-urlencoded': { schema } } };
}

describe('#prepareParams', () => {
  let fileUploads: Oas;
  let readmeSpec: Oas;
  let usptoSpec: Oas;

  beforeEach(async () => {
    fileUploads = await dereferenceAPI(structuredClone(fileUploadsSpec) as unknown as OpenAPIDocument).then(Oas.init);
    readmeSpec = await dereferenceAPI(structuredClone(readmeLegacy) as unknown as OpenAPIDocument).then(Oas.init);
    usptoSpec = await dereferenceAPI(structuredClone(uspto) as unknown as OpenAPIDocument).then(Oas.init);
  });

  it('should throw an error if the operation has no parameters or request bodies and a body/metadata was supplied', async () => {
    const spec = await dereferenceAPI(structuredClone(security) as unknown as OpenAPIDocument).then(Oas.init);
    const operation = spec.operation('/apiKey', 'get');

    await expect(prepareParams(operation, {}, {})).rejects.toThrow(
      "You supplied metadata and/or body data for this operation but it doesn't have any documented parameters or request payloads. If you think this is an error please contact support for the API you're using.",
    );
  });

  it('should prepare nothing if nothing was supplied (and the operation has no required defaults)', async () => {
    const operation = readmeSpec.operation('/api-specification', 'post');

    await expect(prepareParams(operation)).resolves.toStrictEqual({});
    await expect(prepareParams(operation, {}, {})).resolves.toStrictEqual({});
  });

  it('should prepare body and metadata when both are supplied', async () => {
    const operation = readmeSpec.operation('/api-specification', 'post');
    const body = {
      spec: 'this is the contents of an api specification',
    };

    const metadata = {
      'x-readme-version': '1.0',
    };

    await expect(prepareParams(operation, body, metadata)).resolves.toStrictEqual({
      body: {
        spec: 'this is the contents of an api specification',
      },
      header: {
        'x-readme-version': '1.0',
      },
    });
  });

  it('should prepare body if body is a primitive', async () => {
    const operation = Oas.init(payloadExamples).operation('/primitiveBody', 'put');
    const body = 'Brie cheeseburger ricotta.';

    await expect(prepareParams(operation, body, {})).resolves.toStrictEqual({
      body,
    });
  });

  it('should prepare body if body is an array', async () => {
    const operation = Oas.init(payloadExamples).operation('/arraySchema', 'put');
    const body = [
      {
        name: 'Buster',
      },
    ];

    await expect(prepareParams(operation, body, {})).resolves.toStrictEqual({
      body,
    });
  });

  it('should ignore supplied body data if the request has no request body', async () => {
    const spec = await dereferenceAPI(structuredClone(petstore) as unknown as OpenAPIDocument).then(Oas.init);
    const operation = spec.operation('/pet/{petId}', 'get');

    const body = [{ name: 'Buster' }];
    const metadata = {
      petId: 1234,
    };

    await expect(prepareParams(operation, body, metadata)).resolves.toStrictEqual({
      path: { petId: 1234 },
    });
  });

  it('should ignore a supplied second parameter if its an empty object', async () => {
    const spec = await dereferenceAPI(structuredClone(petstore) as unknown as OpenAPIDocument).then(Oas.init);
    const operation = spec.operation('/pet/findByStatus', 'get');

    const metadata = {
      status: ['available'],
    };

    await expect(prepareParams(operation, metadata, {})).resolves.toStrictEqual({
      query: {
        status: ['available'],
      },
    });
  });

  describe('operations whose parameters have no JSON Schema', () => {
    it('should send a body for a request body with no schema', async () => {
      const spec = await dereferenceAPI({
        openapi: '3.1.0',
        info: { title: 'no schema', version: '1.0.0' },
        paths: {
          '/upload': {
            post: {
              requestBody: { content: { 'application/octet-stream': {} } },
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      } as unknown as OpenAPIDocument).then(Oas.init);
      const operation = spec.operation('/upload', 'post');

      expect(operation.getParametersAsJSONSchema()).toStrictEqual([]);
      await expect(prepareParams(operation, 'raw bytes')).resolves.toStrictEqual({ body: 'raw bytes' });
    });

    it('should set an `accept` header when that is the only documented parameter', async () => {
      const spec = await dereferenceAPI({
        openapi: '3.1.0',
        info: { title: 'no schema', version: '1.0.0' },
        paths: {
          '/report': {
            get: {
              parameters: [{ name: 'Accept', in: 'header', schema: { type: 'string' } }],
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      } as unknown as OpenAPIDocument).then(Oas.init);
      const operation = spec.operation('/report', 'get');

      expect(operation.getParametersAsJSONSchema()).toStrictEqual([]);
      await expect(prepareParams(operation, { accept: 'application/xml' })).resolves.toStrictEqual({
        header: { accept: 'application/xml' },
      });
    });
  });

  describe('content types', () => {
    describe('application/x-www-form-urlencoded', () => {
      it('should support preparing formData payloads', async () => {
        const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');
        const body = {
          criteria: '*:*',
        };

        const metadata = {
          dataset: 'v1',
          version: 'oa_citations',
        };

        await expect(prepareParams(operation, body, metadata)).resolves.toStrictEqual({
          path: {
            dataset: 'v1',
            version: 'oa_citations',
          },
          formData: {
            criteria: '*:*',
          },
        });
      });

      // Since we're only sending `metadata` here we want to make sure that the path parameters in
      // it don't also get sent as `formData`.
      it('should should filter out metadata parameters from being sent twice', async () => {
        const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');

        const metadata = {
          dataset: 'v1',
          version: 'oa_citations',
        };

        await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
          formData: {
            criteria: '*:*',
          },
          path: {
            dataset: 'v1',
            version: 'oa_citations',
          },
        });
      });
    });

    describe('image/png', () => {
      it('should support a file path payload', async () => {
        const operation = fileUploads.operation('/anything/image-png', 'post');
        const body = require.resolve('@api/test-utils/fixtures/owlbert.png');

        const res = await prepareParams(operation, body);

        expect(res.body).toContain('data:image/png;name=owlbert.png;base64,');
        expect(res.files?.['owlbert.png']).toBeInstanceOf(Buffer);
      });

      it('should support a file stream payload', async () => {
        const operation = fileUploads.operation('/anything/image-png', 'post');
        const body = fs.createReadStream(require.resolve('@api/test-utils/fixtures/owlbert.png'));

        const res = await prepareParams(operation, body);

        expect(res.body).toContain('data:image/png;name=owlbert.png;base64,');
        expect(res.files?.['owlbert.png']).toBeInstanceOf(Buffer);
      });
    });

    describe('multipart/form-data', () => {
      it('should handle a multipart body when a property is a file path', async () => {
        const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
        const body = {
          documentFile: require.resolve('@readme/oas-examples/3.0/json/readme-legacy.json'),
        };

        const res = await prepareParams(operation, body);

        expect(res.body.documentFile).toContain('data:application/json;name=readme-legacy.json;base64,');
        expect(res.files?.['readme-legacy.json']).toBeInstanceOf(Buffer);
      });

      it('should handle when the file path is relative', async () => {
        const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
        const body = {
          documentFile: require.resolve('@api/test-utils/fixtures/owlbert.png'),
        };

        const res = await prepareParams(operation, body);

        expect(res.body.documentFile).toContain('data:image/png;name=owlbert.png;base64,');
        expect(res.files?.['owlbert.png']).toBeInstanceOf(Buffer);
      });

      it('should handle a multipart body when a property is a file stream', async () => {
        const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
        const body = {
          documentFile: fs.createReadStream(require.resolve('@api/test-utils/fixtures/owlbert.png')),
        };

        const res = await prepareParams(operation, body);

        expect(res.body.documentFile).toContain('data:image/png;name=owlbert.png;base64,');
        expect(res.files?.['owlbert.png']).toBeInstanceOf(Buffer);
      });
    });
  });

  describe('file handling', () => {
    it('should reject unknown file handlers', async () => {
      const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
      const body = {
        documentFile: ['this is not a file handler'],
      };

      await expect(prepareParams(operation, body)).rejects.toThrow(
        'The data supplied for the `documentFile` request body parameter is not a file handler that we support.',
      );
    });

    // This test sounds weird but we don't have a great way to know if a string we have is a path
    // to a file that doesn't exist or the string contents of a file, so we're just passing along
    // file paths that don't exist right now.
    it("should not reject files that don't exist", async () => {
      const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
      const body = {
        documentFile: './owlbert.doesntexist.jpg',
      };

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        body: {
          documentFile: './owlbert.doesntexist.jpg',
        },
      });
    });
  });

  describe('supplying just a body or metadata', () => {
    it('should handle if supplied is a body', async () => {
      const operation = fileUploads.operation('/anything/multipart-formdata', 'post');
      const body = {
        documentFile: 'this is the contents of a document',
      };

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        body,
      });
    });

    it('should prepare a body if supplied is primitive', async () => {
      const operation = fileUploads.operation('/anything/image-png', 'post');
      const body = 'this is a primitive value';

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        body,
      });
    });

    it('should prepare just a body if supplied argument is an array', async () => {
      const operation = Oas.init(payloadExamples).operation('/arraySchema', 'put');
      const body = [
        {
          name: 'Buster',
        },
      ];

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        body,
      });
    });

    it('should prepare metadata if more than 25% of the supplied argument lines up with known parameters', async () => {
      const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');
      const body = {
        version: 'v1',
        dataset: 'oa_citations',
        randomUnknownParameter: true,
      };

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        path: {
          version: 'v1',
          dataset: 'oa_citations',
        },
        formData: {
          criteria: '*:*',
          randomUnknownParameter: true,
        },
      });
    });

    it('should prepare metadata if less than 25% of the supplied argument lines up with known parameters', async () => {
      const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');
      const body = {
        randomUnknownParameter: true,
        randomUnknownParameter2: true,
        randomUnknownParameter3: true,
        randomUnknownParameter4: true,
        version: 'v1', // This a known parameter, but the others aren't and should be treated as body payload data.
      };

      await expect(prepareParams(operation, body)).resolves.toStrictEqual({
        formData: {
          criteria: '*:*',
          randomUnknownParameter: true,
          randomUnknownParameter2: true,
          randomUnknownParameter3: true,
          randomUnknownParameter4: true,
          version: 'v1',
        },
        path: {
          dataset: 'oa_citations',
          version: 'v1',
        },
      });
    });

    it('should prepare just metadata if supplied is metadata', async () => {
      const operation = readmeSpec.operation('/api-specification', 'post');
      const metadata = {
        'x-readme-version': '1.0',
      };

      await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
        header: {
          'x-readme-version': '1.0',
        },
      });
    });
  });

  describe('parameter types', () => {
    let parameterStyle: Oas;

    beforeEach(async () => {
      parameterStyle = await dereferenceAPI(structuredClone(parametersStyleSpec) as unknown as OpenAPIDocument).then(
        Oas.init,
      );
    });

    it.each([
      ['cookies', '/cookies', 'get', 'cookie'],
      ['headers', '/anything/headers', 'get', 'header'],
      ['query', '/anything/query', 'get', 'query'],
    ] as [string, string, HttpMethods, string][])('should support %s', async (_, path, method, paramName) => {
      const operation = parameterStyle.operation(path, method as HttpMethods);
      const metadata = {
        primitive: 'buster',
      };

      await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
        [paramName]: {
          primitive: 'buster',
        },
      });
    });

    it('should support matching on case-insensitive header parameters', async () => {
      const operation = parameterStyle.operation('/anything/headers', 'get');
      const metadata = {
        PrimItive: 'buster',
      };

      await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
        header: {
          primitive: 'buster',
        },
      });
    });

    describe('OpenAPI 3.2 `querystring`', () => {
      it('should send the properties of a form-urlencoded `querystring` as query parameters', async () => {
        const spec = await dereferenceAPI(structuredClone(openapi32Features) as unknown as OpenAPIDocument).then(
          Oas.init,
        );
        const operation = spec.operation('/anything/documents/search', 'get');

        // Generated SDKs pass metadata as the lone argument.
        await expect(prepareParams(operation, { term: 'buster', limit: 5 })).resolves.toStrictEqual({
          query: { term: 'buster', limit: 5 },
        });

        await expect(prepareParams(operation, undefined, { term: 'buster' })).resolves.toStrictEqual({
          query: { term: 'buster' },
        });
      });

      it('should send a non-form `querystring` under its parameter name', async () => {
        const spec = await dereferenceAPI({
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          paths: {
            '/search': {
              get: {
                parameters: [
                  {
                    name: 'filter',
                    in: 'querystring',
                    content: {
                      'application/json': {
                        schema: { type: 'object', properties: { term: { type: 'string' } } },
                      },
                    },
                  },
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument).then(Oas.init);
        const operation = spec.operation('/search', 'get');

        await expect(prepareParams(operation, { filter: { term: 'buster' } })).resolves.toStrictEqual({
          query: { filter: { term: 'buster' } },
        });
      });
    });

    describe('OpenAPI 3.2 `querystring` edge cases', () => {
      it('should treat keys that an open form `querystring` allows as metadata', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [formQuerystring({ type: 'object', additionalProperties: { type: 'string' } })],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { foo: 'bar' })).resolves.toStrictEqual({
          query: { foo: 'bar' },
        });
      });

      it('should treat properties from composed form `querystring` schemas as metadata', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring({
                allOf: [
                  { type: 'object', properties: { term: { type: 'string' } }, additionalProperties: false },
                  { type: 'object', properties: { page: { type: 'integer' } }, additionalProperties: false },
                ],
              }),
            ],
            requestBody: { content: { 'application/json': { schema: { type: 'object' } } } },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { term: 'a', page: 2 })).resolves.toStrictEqual({
          query: { term: 'a', page: 2 },
        });
      });

      it("should send a form `querystring` property that shares the parameter's name", async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring(
                { type: 'object', properties: { q: { type: 'string' }, page: { type: 'integer' } } },
                'q',
              ),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { q: 'x', page: 2 })).resolves.toStrictEqual({
          query: { q: 'x', page: 2 },
        });
      });

      it('should treat a lone argument as a body when an open form `querystring` sits next to a request body', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [formQuerystring({ type: 'object', additionalProperties: { type: 'string' } })],
            requestBody: { content: { 'application/json': { schema: { type: 'object' } } } },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'post'), { foo: 'bar' })).resolves.toStrictEqual({
          body: { foo: 'bar' },
        });
      });

      it('should leave undeclared metadata for form data when there is also a form-urlencoded body', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [formQuerystring({ type: 'object', properties: { term: { type: 'string' } } })],
            requestBody: {
              content: {
                'application/x-www-form-urlencoded': {
                  schema: { type: 'object', properties: { name: { type: 'string' }, extra: { type: 'string' } } },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(
          prepareParams(spec.operation('/search', 'post'), { name: 'buster' }, { term: 'a', extra: 'x' }),
        ).resolves.toStrictEqual({
          formData: { name: 'buster', extra: 'x' },
          query: { term: 'a' },
        });
      });

      it('should treat keys that `patternProperties` allows as metadata', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring({
                type: 'object',
                patternProperties: { '^x-': { type: 'string' } },
                additionalProperties: false,
              }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { 'x-foo': 'bar' })).resolves.toStrictEqual({
          query: { 'x-foo': 'bar' },
        });
      });

      it('should treat a composed form `querystring` with one open branch as open', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring({
                anyOf: [
                  { type: 'object', properties: { term: { type: 'string' } }, additionalProperties: false },
                  { type: 'object', additionalProperties: { type: 'string' } },
                ],
              }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { foo: 'bar' })).resolves.toStrictEqual({
          query: { foo: 'bar' },
        });
      });

      it('should treat a composed form `querystring` with `patternProperties` of its own as open', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring({
                allOf: [{ type: 'object', properties: { term: { type: 'string' } }, additionalProperties: false }],
                patternProperties: { '^filter_': { type: 'string' } },
              }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { filter_a: 'x' })).resolves.toStrictEqual({
          query: { filter_a: 'x' },
        });
      });

      it('should not treat a body as metadata because it shares a key with a form `querystring`', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [formQuerystring({ type: 'object', properties: { limit: { type: 'integer' } } })],
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { filter: { type: 'string' }, limit: { type: 'integer' } } },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(
          prepareParams(spec.operation('/search', 'post'), { filter: 'x', limit: 5 }),
        ).resolves.toStrictEqual({
          body: { filter: 'x', limit: 5 },
        });
      });

      it('should not send a request body field as a form `querystring` key', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [formQuerystring({ type: 'object', properties: { term: { type: 'string' } } })],
            requestBody: {
              content: {
                'application/json': { schema: { type: 'object', properties: { name: { type: 'string' } } } },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        });

        // Half of these keys are `querystring` keys, so this is treated as metadata.
        const params = await prepareParams(spec.operation('/search', 'post'), { term: 'x', name: 'y' });

        expect(params.query).toStrictEqual({ term: 'x' });
      });

      it('should send a form `querystring` property named after an `Object.prototype` member', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [formQuerystring({ type: 'object', properties: { constructor: { type: 'string' } } })],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { constructor: 'x' })).resolves.toStrictEqual({
          query: { constructor: 'x' },
        });
      });

      it('should not treat a form-urlencoded body as metadata because it shares a key with a form `querystring`', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [formQuerystring({ type: 'object', properties: { page: { type: 'integer' } } })],
            requestBody: {
              content: {
                'application/x-www-form-urlencoded': {
                  schema: { type: 'object', properties: { page: { type: 'integer' }, name: { type: 'string' } } },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'post'), { page: 1, name: 'x' })).resolves.toStrictEqual({
          formData: { page: 1, name: 'x' },
        });
      });

      it('should send a non-form `querystring` that has no schema', async () => {
        // `oas` still gives this a JSON Schema (`q: {}`), so it's handled like any other.
        const spec = await querystringSpec({
          get: {
            parameters: [{ name: 'q', in: 'querystring', content: { 'text/plain': {} } }],
            responses: { 200: { description: 'OK' } },
          },
        });
        const operation = spec.operation('/search', 'get');

        await expect(prepareParams(operation, { q: 'a=b&c' })).resolves.toStrictEqual({ query: { q: 'a=b&c' } });
        await expect(prepareParams(operation, undefined, { q: 'a=b&c' })).resolves.toStrictEqual({
          query: { q: 'a=b&c' },
        });
      });

      it('should only send defaults for an optional form `querystring` when it is being sent', async () => {
        const schema = {
          type: 'object',
          required: ['limit'],
          properties: { term: { type: 'string' }, limit: { type: 'integer', default: 10 } },
        };

        const optional = await querystringSpec({
          get: { parameters: [formQuerystring(schema)], responses: { 200: { description: 'OK' } } },
        });

        await expect(prepareParams(optional.operation('/search', 'get'))).resolves.toStrictEqual({});

        // `@readme/oas-to-har` fills in `limit` once the query string has a value to send.
        await expect(prepareParams(optional.operation('/search', 'get'), { term: 'a' })).resolves.toStrictEqual({
          query: { term: 'a' },
        });

        const required = await querystringSpec({
          get: {
            parameters: [{ ...formQuerystring(schema), required: true }],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(required.operation('/search', 'get'))).resolves.toStrictEqual({
          query: { limit: 10 },
        });
      });

      it('should send a form `querystring` property named `accept` as a query parameter', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [formQuerystring({ type: 'object', properties: { accept: { type: 'string' } } })],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { accept: 'pending' })).resolves.toStrictEqual({
          query: { accept: 'pending' },
        });
      });

      it('should not treat an undeclared key as metadata when every composed branch is closed', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              formQuerystring({
                allOf: [{ type: 'object', properties: { term: { type: 'string' } }, additionalProperties: false }],
              }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(prepareParams(spec.operation('/search', 'get'), { foo: 'bar' })).resolves.toStrictEqual({});
      });

      it('should send every key for a form `querystring` with no schema', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [{ name: 'search', in: 'querystring', content: { 'application/x-www-form-urlencoded': {} } }],
            responses: { 200: { description: 'OK' } },
          },
        });
        const operation = spec.operation('/search', 'get');

        await expect(prepareParams(operation)).resolves.toStrictEqual({});
        await expect(prepareParams(operation, { foo: 'bar' })).resolves.toStrictEqual({ query: { foo: 'bar' } });
      });

      it('should allow a form `querystring` to share its name with another parameter', async () => {
        const spec = await dereferenceAPI({
          openapi: '3.2.0',
          info: { title: 'querystring', version: '1.0.0' },
          paths: {
            '/files/{id}': {
              get: {
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                  formQuerystring({ type: 'object', properties: { term: { type: 'string' } } }, 'id'),
                ],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        } as unknown as OpenAPIDocument).then(Oas.init);

        await expect(
          prepareParams(spec.operation('/files/{id}', 'get'), { id: '1', term: 'x' }),
        ).resolves.toStrictEqual({
          path: { id: '1' },
          query: { term: 'x' },
        });
      });

      it('should not send metadata for another parameter as a form `querystring` key', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              { name: 'session', in: 'cookie', schema: { type: 'string' } },
              formQuerystring({ type: 'object', properties: { term: { type: 'string' } } }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        // A falsy cookie value stays in metadata after it's placed, so the `querystring` pass has to
        // know to skip it.
        await expect(
          prepareParams(spec.operation('/search', 'get'), { term: 'a', session: '' }),
        ).resolves.toStrictEqual({
          cookie: { session: '' },
          query: { term: 'a' },
        });
      });

      it('should not also send a falsy non-form `querystring` value as form data', async () => {
        const spec = await querystringSpec({
          post: {
            parameters: [
              { name: 'token', in: 'querystring', content: { 'text/plain': { schema: { type: 'string' } } } },
            ],
            requestBody: {
              content: {
                'application/x-www-form-urlencoded': {
                  schema: { type: 'object', properties: { name: { type: 'string' } } },
                },
              },
            },
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(
          prepareParams(spec.operation('/search', 'post'), { name: 'buster' }, { token: '' }),
        ).resolves.toStrictEqual({
          formData: { name: 'buster' },
          query: { token: '' },
        });
      });

      it('should not send a header supplied in another casing as a form `querystring` key', async () => {
        const spec = await querystringSpec({
          get: {
            parameters: [
              { name: 'X-Dry-Run', in: 'header', schema: { type: 'string' } },
              formQuerystring({ type: 'object', properties: { term: { type: 'string' } } }),
            ],
            responses: { 200: { description: 'OK' } },
          },
        });

        await expect(
          prepareParams(spec.operation('/search', 'get'), { term: 'a', 'x-dry-run': '' }),
        ).resolves.toStrictEqual({
          header: { 'x-dry-run': '' },
          query: { term: 'a' },
        });
      });
    });

    describe('quirks', () => {
      it('should not send special headers in body payloads', async () => {
        const basiq = await dereferenceAPI(structuredClone(basiqSpec) as unknown as OpenAPIDocument).then(Oas.init);
        const operation = basiq.operation('/token', 'post');

        await expect(
          prepareParams(operation, { scope: 'SERVER_ACCESS' }, { accept: 'application/json', 'BASIQ-version': '3.0' }),
        ).resolves.toStrictEqual({
          formData: {
            scope: 'SERVER_ACCESS',
          },
          header: {
            accept: 'application/json',
            'basiq-version': '3.0',
          },
        });
      });

      it('should not duplicate a supplied header parameter if that header casing matches the spec', async () => {
        const basiq = await dereferenceAPI(structuredClone(basiqSpec) as unknown as OpenAPIDocument).then(Oas.init);
        const operation = basiq.operation('/token', 'post');

        await expect(
          prepareParams(operation, { scope: 'scope', userId: 'userid' }, { 'basiq-version': '3.0' }),
        ).resolves.toStrictEqual({
          formData: { scope: 'scope', userId: 'userid' },
          header: { 'basiq-version': '3.0' },
        });
      });
    });

    describe('`accept` header overrides', () => {
      it('should support supplying an `accept` header parameter', async () => {
        const operation = parameterStyle.operation('/anything/headers', 'get');
        const metadata = {
          primitive: 'buster',
          accept: 'application/json',
        };

        await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
          header: {
            primitive: 'buster',
            accept: 'application/json',
          },
        });
      });

      it('should support supplying a case-insensitive `accept` header parameter', async () => {
        const operation = parameterStyle.operation('/anything/headers', 'get');
        const metadata = {
          primitive: 'buster',
          ACCept: 'application/json',
        };

        await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
          header: {
            primitive: 'buster',
            accept: 'application/json',
          },
        });
      });

      it('should support supplying **only** an `accept` header parameter', async () => {
        const operation = parameterStyle.operation('/anything/headers', 'get');
        const metadata = {
          accept: 'application/json',
        };

        await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
          header: {
            accept: 'application/json',
          },
        });
      });
    });

    it('should support path parameters', async () => {
      const operation = parameterStyle.operation('/anything/path/{primitive}/{array}/{object}', 'get');
      const metadata = {
        primitive: 'buster',
        array: ['buster'],
        object: {
          name: 'buster',
          description: 'the dog',
        },
      };

      await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
        path: {
          primitive: 'buster',
          array: ['buster'],
          object: { name: 'buster', description: 'the dog' },
        },
      });
    });
  });

  describe('defaults', () => {
    it('should prefill defaults for required body parameters if not supplied', async () => {
      const oas = await dereferenceAPI(structuredClone(nestedDefaultsSpec) as unknown as OpenAPIDocument).then(
        Oas.init,
      );
      const operation = oas.operation('/pet', 'post');

      await expect(prepareParams(operation, { id: 404 })).resolves.toStrictEqual({
        body: {
          id: 404,
          category: { name: 'dog' },
          name: 'buster',
        },
      });
    });

    it('should prefill defaults for required body parameters (on formData-used operations) if not supplied', async () => {
      const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');
      const metadata = {
        version: 'v2',
        dataset: 'dog_treats',
      };

      await expect(prepareParams(operation, metadata)).resolves.toStrictEqual({
        formData: {
          criteria: '*:*',
        },
        path: {
          version: 'v2',
          dataset: 'dog_treats',
        },
      });
    });

    it('should prefill defaults for required metadata parameters if not supplied', async () => {
      const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');

      await expect(prepareParams(operation)).resolves.toStrictEqual({
        formData: {
          criteria: '*:*',
        },
        path: {
          version: 'v1',
          dataset: 'oa_citations',
        },
      });
    });

    it('should not override any user-provided data with defaults', async () => {
      const operation = usptoSpec.operation('/{dataset}/{version}/records', 'post');
      const body = { criteria: 'query:dogs' };
      const metadata = { version: 'v2', dataset: 'dog_treats' };

      await expect(prepareParams(operation, body, metadata)).resolves.toStrictEqual({
        formData: {
          criteria: 'query:dogs',
        },
        path: {
          version: 'v2',
          dataset: 'dog_treats',
        },
      });
    });
  });
});
