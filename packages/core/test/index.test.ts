import type { OpenAPIDocument, OperationMethod } from 'oas/types';

import assert from 'node:assert';

import { responses as mockResponse } from '@api/test-utils';
import fileUploadsSpec from '@readme/oas-examples/3.0/json/file-uploads.json' with { type: 'json' };
import petstoreExpandedSpec from '@readme/oas-examples/3.0/json/petstore-expanded.json' with { type: 'json' };
import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import readmeSpec from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import securitySpec from '@readme/oas-examples/3.0/json/security.json' with { type: 'json' };
import serverVariablesSpec from '@readme/oas-examples/3.0/json/server-variables.json' with { type: 'json' };
import usptoSpec from '@readme/oas-examples/3.0/json/uspto.json' with { type: 'json' };
import parametersStyleSpec from '@readme/oas-examples/3.1/json/parameters-style.json' with { type: 'json' };
import openapi32Features from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import datauri from 'datauri';
import nock from 'nock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FetchError from '../src/errors/fetchError.js';
import APICore, { FetchError as FetchErrorFromCore } from '../src/index.js';

describe('exports', () => {
  it('should re-export `FetchError` as a named export alongside the default `APICore` export', () => {
    expect(FetchErrorFromCore).toBe(FetchError);
  });
});

describe('APICore', () => {
  let fileUploads: APICore;
  let parametersStyle: APICore;
  let petstore: APICore;
  let readme: APICore;
  let security: APICore;
  let serverVariables: APICore;

  const petId = 123;
  const response = {
    id: petId,
    name: 'Buster',
  };

  beforeEach(() => {
    fileUploads = new APICore(fileUploadsSpec);
    parametersStyle = new APICore(parametersStyleSpec);
    petstore = new APICore(petstoreExpandedSpec);
    readme = new APICore(readmeSpec);
    security = new APICore(securitySpec);
    serverVariables = new APICore(serverVariablesSpec);
  });

  describe('#fetchOperation', () => {
    it('should make a request for a given operation with body + metadata parameters', async () => {
      const slug = 'new-release';
      const body = {
        title: 'revised title',
        body: 'updated body',
      };

      nock('https://dash.readme.com').put(`/api/v1/changelogs/${slug}`).reply(mockResponse.requestBody);

      const operation = readme.spec.operation('/changelogs/{slug}', 'put');

      readme.setServer('https://dash.readme.com/api/v1');
      await readme.fetchOperation(operation, body, { slug }).then(({ data }) => {
        expect(data).toStrictEqual({
          uri: '/api/v1/changelogs/new-release',
          requestBody: body,
        });
      });
    });
  });

  describe('#fetch', () => {
    describe('error handling', () => {
      it('should reject for error-level status codes', async () => {
        nock('http://petstore.swagger.io')
          .delete(`/api/pets/${petId}`)
          .reply(404, 'Could not find that pet.', { 'content-type': 'text/plain' });

        await petstore
          .fetch('/pets/{id}', 'delete', undefined, { id: petId })
          .then(() => assert.fail())
          .catch(err => {
            expect(err).toBeInstanceOf(FetchError);
            expect(err.status).toBe(404);
            expect(err.data).toBe('Could not find that pet.');
            expect(err.headers).toHaveHeader('content-type', /text\/plain/);
            expect(err.res.constructor.name).toBe('Response');
          });
      });
    });

    describe('payload delivery', () => {
      it('should pass through body for method + path', async () => {
        const body = { name: 'Buster' };

        nock('http://petstore.swagger.io').post('/api/pets').reply(mockResponse.real(body));

        await petstore.fetch('/pets', 'post', body).then(({ data }) => expect(data).toStrictEqual(body));
      });

      it('should pass through parameters for method + path', async () => {
        const slug = 'new-release';
        nock('https://dash.readme.com').put(`/api/v1/changelogs/${slug}`).reply(mockResponse.url('pathname'));

        readme.setServer('https://dash.readme.com/api/v1');
        await readme.fetch('/changelogs/{slug}', 'put', undefined, { slug }).then(({ data }) => {
          expect(data).toBe('/api/v1/changelogs/new-release');
        });
      });

      it('should pass through parameters and body for method + path', async () => {
        const slug = 'new-release';
        const body = {
          title: 'revised title',
          body: 'updated body',
        };

        nock('https://dash.readme.com').put(`/api/v1/changelogs/${slug}`).reply(mockResponse.requestBody);

        readme.setServer('https://dash.readme.com/api/v1');
        await readme.fetch('/changelogs/{slug}', 'put', body, { slug }).then(({ data }) => {
          expect(data).toStrictEqual({
            uri: '/api/v1/changelogs/new-release',
            requestBody: body,
          });
        });
      });

      describe('query parameter encoding', () => {
        let queryEncoding: APICore;

        beforeEach(() => {
          queryEncoding = new APICore({
            servers: [{ url: 'https://httpbin.org/' }],
            paths: {
              '/anything': {
                get: {
                  operationId: 'getAnything',
                  parameters: [
                    { name: 'stringPound', in: 'query', schema: { type: 'string' } },
                    { name: 'stringPound2', in: 'query', schema: { type: 'string' } },
                    { name: 'stringHash', in: 'query', schema: { type: 'string' } },
                    { name: 'stringArray', in: 'query', schema: { type: 'string' } },
                    { name: 'stringWeird', in: 'query', schema: { type: 'string' } },
                    { name: 'array', in: 'query', schema: { type: 'array', items: { type: 'string' } } },
                  ],
                },
              },
            },
          });
        });

        it('should encode query parameters', async () => {
          const params = {
            stringPound: 'something&nothing=true',
            stringHash: 'hash#data',
            stringArray: 'where[4]=10',
            stringWeird: 'properties["$email"] == "testing"',
            array: [
              encodeURIComponent('something&nothing=true'), // This is already encoded so it shouldn't be double encoded.
              'nothing&something=false',
              'another item',
            ],
          };

          nock('https://httpbin.org')
            .get(uri => uri.includes('/anything'))
            .reply(mockResponse.searchParams);

          await queryEncoding.fetch('/anything', 'get', undefined, params).then(({ data }) => {
            expect(data).toBe(
              '/anything?stringPound=something%26nothing%3Dtrue&stringHash=hash%23data&stringArray=where%5B4%5D%3D10&stringWeird=properties%5B%22%24email%22%5D%20%3D%3D%20%22testing%22&array=something%26nothing%3Dtrue&array=nothing%26something%3Dfalse&array=another%20item',
            );
          });
        });

        it("should not double encode query params if they're already encoded", async () => {
          const params = {
            stringPound: encodeURIComponent('something&nothing=true'),
            stringHash: encodeURIComponent('hash#data'),
            stringArray: encodeURIComponent('where[4]=10'),
            stringWeird: encodeURIComponent('properties["$email"] == "testing"'),
            array: [
              'something&nothing=true', // Should still encode this one eventhrough the others are already encoded.
              encodeURIComponent('nothing&something=false'),
              encodeURIComponent('another item'),
            ],
          };

          nock('https://httpbin.org')
            .get(uri => uri.includes('/anything'))
            .reply(mockResponse.searchParams);

          await queryEncoding.fetch('/anything', 'get', undefined, params).then(({ data }) => {
            expect(data).toBe(
              '/anything?stringPound=something%26nothing%3Dtrue&stringHash=hash%23data&stringArray=where%5B4%5D%3D10&stringWeird=properties%5B%22%24email%22%5D%20%3D%3D%20%22testing%22&array=something%26nothing%3Dtrue&array=nothing%26something%3Dfalse&array=another%20item',
            );
          });
        });
      });

      describe('application/x-www-form-urlencoded', () => {
        it('should support `application/x-www-form-urlencoded` requests', async () => {
          const spec = structuredClone(usptoSpec);
          spec.servers[0].url = '{scheme}://httpbin.org/anything';

          const uspto = new APICore(spec);

          nock('https://httpbin.org').post('/anything/v1/oa_citations/records').reply(mockResponse.all);

          const body = {
            criteria: 'propertyName:value',
          };

          const metadata = {
            dataset: 'v1',
            version: 'oa_citations',
          };

          const { data } = await uspto.fetch('/{dataset}/{version}/records', 'post', body, metadata);

          expect(data.uri).toBe('/anything/v1/oa_citations/records');
          expect(data.requestBody).toBe('criteria=propertyName%3Avalue');
          expect(data.headers).toHaveProperty('content-type', 'application/x-www-form-urlencoded');
        });
      });

      describe('multipart/form-data', () => {
        it('should support `image/png` requests', async () => {
          nock('https://httpbin.org').post('/anything/image-png').reply(mockResponse.datauri);

          const file = require.resolve('@api/test-utils/fixtures/owlbert.png');

          const { data } = await fileUploads.fetch('/anything/image-png', 'post', file);

          expect(data.uri).toBe('/anything/image-png');
          expect(data.requestBody).toBe(await datauri(file));
          expect(data.headers).toHaveProperty('content-type', 'image/png');
        });

        it('should support `multipart/form-data` requests', async () => {
          nock('https://httpbin.org').post('/anything/form-data/form').reply(mockResponse.multipart);

          const body = {
            primitive: 'string',
            array: ['string'],
            object: {
              foo: 'foo-string',
              bar: 'bar-string',
            },
          };

          const { data } = await parametersStyle.fetch('/anything/form-data/form', 'post', body);

          expect(data.uri).toBe('/anything/form-data/form');
          expect(data.requestBody.trim().split(`${data.boundary}`).filter(Boolean)).toStrictEqual([
            '\r\nContent-Disposition: form-data; name="primitive"\r\n\r\nstring\r\n',
            '\r\nContent-Disposition: form-data; name="array"\r\n\r\nstring\r\n',
            '\r\nContent-Disposition: form-data; name="object"\r\n\r\nfoo,foo-string,bar,bar-string\r\n',
            '--',
          ]);
        });

        describe('files', () => {
          it('should support plaintext files', async () => {
            nock('https://httpbin.org').post('/anything/multipart-formdata').reply(mockResponse.multipart);

            const body = {
              orderId: 1234,
              userId: 5678,
              documentFile: require.resolve('@api/test-utils/fixtures/hello.txt'),
            };

            const { data } = await fileUploads.fetch('/anything/multipart-formdata', 'post', body);

            expect(data.uri).toBe('/anything/multipart-formdata');
            expect(data.requestBody.trim().split(`${data.boundary}`).filter(Boolean)).toStrictEqual([
              '\r\nContent-Disposition: form-data; name="orderId"\r\n\r\n1234\r\n',
              '\r\nContent-Disposition: form-data; name="userId"\r\n\r\n5678\r\n',
              '\r\nContent-Disposition: form-data; name="documentFile"; filename="hello.txt"\r\nContent-Type: text/plain\r\n\r\nHello world!\n\r\n',
              '--',
            ]);
          });

          it('should support plaintext files containing unicode characters', async () => {
            nock('https://httpbin.org').post('/anything/multipart-formdata').reply(mockResponse.multipart);

            const body = {
              documentFile: require.resolve('@api/test-utils/fixtures/hello.jp.txt'),
            };

            const { data } = await fileUploads.fetch('/anything/multipart-formdata', 'post', body);

            expect(data.uri).toBe('/anything/multipart-formdata');
            expect(data.requestBody.trim().split(`${data.boundary}`).filter(Boolean)).toStrictEqual([
              '\r\nContent-Disposition: form-data; name="documentFile"; filename="hello.jp.txt"\r\nContent-Type: text/plain\r\n\r\n速い茶色のキツネは怠惰な犬を飛び越えます\n\r\n',
              '--',
            ]);
          });
        });
      });
    });
  });

  describe('#setUserAgent()', () => {
    it('should contain a custom user agent for the library in requests', async () => {
      const userAgent = 'customUserAgent 1.0';

      nock('http://petstore.swagger.io').delete(`/api/pets/${petId}`).reply(mockResponse.headers);

      await petstore
        .setUserAgent(userAgent)
        .fetch('/pets/{id}', 'delete', undefined, { id: petId })
        .then(({ data }) => {
          expect(data).toHaveProperty('user-agent', userAgent);
        });
    });
  });

  describe('#setAuth()', () => {
    it('should pass along auth in the request', async () => {
      const user = 'buster';
      const pass = 'hunter1';

      const authHeader = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
      nock('https://httpbin.org').post('/anything/basic').reply(mockResponse.headers);

      await security
        .setAuth(user, pass)
        .fetch('/anything/basic', 'post')
        .then(({ data }) => {
          expect(data).toHaveProperty('authorization', authHeader);
        });
    });
  });

  describe('#setServer()', () => {
    it('should support supplying a full server url', async () => {
      nock('https://buster.example.com:3000').post('/v14/').reply(mockResponse.real(response));

      serverVariables.setServer('https://buster.example.com:3000/v14');

      await serverVariables.fetch('/', 'post').then(({ data }) => expect(data).toStrictEqual(response));
    });

    it('should support supplying a server url with server variables', async () => {
      nock('http://dev.local').post('/v14/').reply(mockResponse.real(response));

      serverVariables.setServer('http://{name}.local/{basePath}', {
        name: 'dev',
        basePath: 'v14',
      });

      await serverVariables.fetch('/', 'post').then(({ data }) => expect(data).toStrictEqual(response));
    });

    it.todo('should be able to supply a url on an OAS that has no servers defined');

    it.todo("should be able to supply a url that doesn't match any defined server");
  });

  describe('#setConfig()', () => {
    describe('timeout', () => {
      let petstoreTimeout: APICore;

      beforeEach(() => {
        petstoreTimeout = new APICore(petstoreSpec);
      });

      it('should override the default `fetch` timeout if present and fail if request takes too long', async () => {
        nock('http://petstore.swagger.io').delete(`/v2/pet/${petId}`).delay(500).reply(200);

        petstoreTimeout.setConfig({ timeout: 100 });

        await expect(petstoreTimeout.fetch(`/pet/${petId}`, 'delete')).rejects.toThrow('This operation was aborted');
      });

      it('should override the default `fetch` timeout and return if request is quick', async () => {
        nock('http://petstore.swagger.io').delete(`/v2/pet/${petId}`).delay(100).reply(204);

        petstoreTimeout.setConfig({ timeout: 500 });

        await petstoreTimeout.fetch(`/pet/${petId}`, 'delete').then(({ status }) => {
          expect(status).toBe(204);
        });
      });
    });
  });

  describe('OpenAPI 3.2', () => {
    let features: APICore;

    beforeEach(() => {
      features = new APICore(openapi32Features);
    });

    it('should send a QUERY request for the query method', async () => {
      const body = { filter: 'quarterly' };
      nock('https://httpbin.org')
        .intercept('/anything/documents', 'QUERY')
        .reply(async (request: Request) => {
          return [200, { method: request.method, body: await request.json() }];
        });

      await features.fetch('/anything/documents', 'query', body).then(({ data, status }) => {
        expect(status).toBe(200);
        expect(data).toStrictEqual({ method: 'QUERY', body });
      });
    });

    it('should send custom methods declared in additionalOperations', async () => {
      nock('https://httpbin.org')
        .intercept('/anything/files/file_1', 'COPY')
        .reply((request: Request) => {
          return [201, { method: request.method, destination: request.headers.get('destination') }];
        });

      nock('https://httpbin.org')
        .intercept('/anything/files/file_1', 'LOCK')
        .reply((request: Request) => {
          return [200, { method: request.method }];
        });

      await features
        .fetch('/anything/files/{id}', 'COPY', undefined, { id: 'file_1', Destination: '/archive/file_1' })
        .then(({ data, status }) => {
          expect(status).toBe(201);
          expect(data).toStrictEqual({ method: 'COPY', destination: '/archive/file_1' });
        });

      await features.fetch('/anything/files/{id}', 'LOCK', undefined, { id: 'file_1' }).then(({ data, status }) => {
        expect(status).toBe(200);
        expect(data).toStrictEqual({ method: 'LOCK' });
      });
    });

    it('should reject a method that `fetch` refuses to send', async () => {
      const api = new APICore({
        openapi: '3.2.0',
        info: { title: 'custom methods', version: '1.0.0' },
        servers: [{ url: 'https://httpbin.org' }],
        paths: {
          '/tunnel': { additionalOperations: { CONNECT: { responses: { 200: { description: 'OK' } } } } },
        },
      } as unknown as OpenAPIDocument);

      await expect(api.fetch('/tunnel', 'CONNECT' as OperationMethod)).rejects.toThrow(
        "Sorry, `CONNECT` requests can't be made with `fetch`, so this operation isn't supported.",
      );
    });

    it('should build a HAR with a custom method in the case the API definition writes it', () => {
      const api = new APICore({
        openapi: '3.2.0',
        info: { title: 'custom methods', version: '1.0.0' },
        servers: [{ url: 'https://httpbin.org' }],
        paths: {
          '/files': {
            get: { responses: { 200: { description: 'OK' } } },
            additionalOperations: { Copy: { responses: { 200: { description: 'OK' } } } },
          },
        },
      } as unknown as OpenAPIDocument);
      const { spec } = api;

      expect(
        api.getHARForRequest(spec.operation('/files', 'Copy' as OperationMethod), {}, {}).log.entries[0].request.method,
      ).toBe('Copy');
      expect(api.getHARForRequest(spec.operation('/files', 'get'), {}, {}).log.entries[0].request.method).toBe('GET');
    });

    it('should send a custom method in the case the API definition writes it', async () => {
      const api = new APICore({
        openapi: '3.2.0',
        info: { title: 'custom methods', version: '1.0.0' },
        servers: [{ url: 'https://httpbin.org' }],
        paths: {
          '/files': {
            additionalOperations: {
              COPY: { responses: { 200: { description: 'OK' } } },
              Copy: { responses: { 200: { description: 'OK' } } },
              purge: { responses: { 200: { description: 'OK' } } },
            },
          },
        },
      } as unknown as OpenAPIDocument);

      // `nock` uppercases the methods it intercepts, so it can't tell `Copy` from `COPY`.
      const methods: string[] = [];
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        methods.push(input instanceof Request ? input.method : init?.method || 'GET');
        return Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } }));
      });

      try {
        await api.fetch('/files', 'COPY' as OperationMethod);
        await api.fetch('/files', 'Copy' as OperationMethod);
        await api.fetch('/files', 'purge' as OperationMethod);
      } finally {
        fetchSpy.mockRestore();
      }

      expect(methods).toStrictEqual(['COPY', 'Copy', 'purge']);

      expect(methods).toStrictEqual(['COPY', 'Copy', 'purge']);
    });
  });
});
