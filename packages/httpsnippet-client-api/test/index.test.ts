import type { SnippetMock } from './utils.js';
import type { Request } from '@readme/httpsnippet';
import type { ClientPlugin } from '@readme/httpsnippet/targets';

import { readdirSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

import { addClientPlugin, HTTPSnippet } from '@readme/httpsnippet';
import readme from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import openapi32Features from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import toBeAValidOpenAPIDefinition from 'jest-expect-openapi';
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
      installation: 'npx api install "{packageName}"',
    });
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
