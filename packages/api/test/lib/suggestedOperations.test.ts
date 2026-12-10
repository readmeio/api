import type { HttpMethods, OpenAPIDocument } from 'oas/types';

import { dereferenceAPI } from '@api/test-utils';
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import readmeLegacy from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import security from '@readme/oas-examples/3.0/json/security.json' with { type: 'json' };
import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import Oas from 'oas';
import { Operation } from 'oas/operation';
import { describe, expect, it } from 'vitest';

import { buildCodeSnippetForOperation, getSuggestedOperation } from '../../src/lib/suggestedOperations.js';

describe('#getSuggestedOperation', () => {
  it('should retrieve a suggested operation', async () => {
    const spec = await dereferenceAPI(structuredClone(readmeLegacy) as OpenAPIDocument).then(Oas.init);
    const suggested = getSuggestedOperation(spec);

    expect(suggested).toBeInstanceOf(Operation);
    expect((suggested as Operation).getOperationId()).toBe('getProject');
  });

  it('should not retrieve an operation from a spec thats only comprised of webhooks', async () => {
    const spec = await dereferenceAPI(structuredClone(webhooks) as OpenAPIDocument).then(Oas.init);
    const suggested = getSuggestedOperation(spec);

    expect(suggested).toBe(false);
  });
});

describe('#buildCodeSnippetForOperation', () => {
  it('should construct a code snippet for a given operation', async () => {
    const spec = await dereferenceAPI(structuredClone(petstore) as OpenAPIDocument).then(Oas.init);
    const operation = spec.operation('/pet/findByStatus', 'get');
    const snippet = await buildCodeSnippetForOperation(spec, operation, {
      identifier: 'petstore',
    });

    expect(snippet).toMatchSnapshot();
  });

  describe('should prefill in example auth auth tokens for endpoints that have auth', () => {
    it('basic auth', async () => {
      const spec = await dereferenceAPI(structuredClone(readmeLegacy) as OpenAPIDocument).then(Oas.init);
      const operation = spec.operation('/api-specification', 'get');
      const snippet = await buildCodeSnippetForOperation(spec, operation, {
        identifier: 'readme',
      });

      expect(snippet).toContain(".auth('username', 'password')");
    });

    it('query auth', async () => {
      const spec = await dereferenceAPI(structuredClone(security) as OpenAPIDocument).then(Oas.init);
      const operation = spec.operation('/anything/apiKey', 'get');
      const snippet = await buildCodeSnippetForOperation(spec, operation, {
        identifier: 'security',
      });

      expect(snippet).toContain(".auth('token')");
    });
  });

  it('should include a required non-form querystring default in the snippet', async () => {
    const spec = await dereferenceAPI({
      openapi: '3.2.0',
      info: { title: 'querystring', version: '1.0.0' },
      servers: [{ url: 'https://httpbin.org' }, { url: 'https://example.com' }],
      paths: {
        '/search': {
          get: {
            operationId: 'search',
            parameters: [
              {
                name: 'filter',
                in: 'querystring',
                required: true,
                content: { 'application/json': { schema: { type: 'object', default: { a: 1 } } } },
              },
            ],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as unknown as OpenAPIDocument).then(Oas.init);

    const snippet = await buildCodeSnippetForOperation(spec, spec.operation('/search', 'get'), {
      identifier: 'qs',
    });

    expect(snippet).toContain('qs.search({filter: {a: 1}})');
    expect(snippet).not.toContain('.server(');
  });

  it('should build a snippet for the right custom method when two differ only in case', async () => {
    const spec = await dereferenceAPI({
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
    } as unknown as OpenAPIDocument).then(Oas.init);

    const snippet = await buildCodeSnippetForOperation(spec, spec.operation('/files', 'Copy' as HttpMethods), {
      identifier: 'custom',
    });

    expect(snippet).toContain('custom.copyFileLegacy()');
  });
});
