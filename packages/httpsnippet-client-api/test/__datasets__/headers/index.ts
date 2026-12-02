import type { OpenAPIDocument } from 'oas/types';
import type { SnippetMock } from '../../utils.js';

import definition from './openapi.json' with { type: 'json' };

const mock: SnippetMock = {
  har: {
    bodySize: 0,
    cookies: [],
    headers: [
      {
        name: 'accept',
        value: 'application/json',
      },
      {
        name: 'x-foo',
        value: 'Bar',
      },
      {
        name: 'x-bar',
        value: 'foo',
      },
      {
        name: 'reqKey',
        value: 'baz',
      },
    ],
    headersSize: 0,
    httpVersion: 'HTTP/1.1',
    method: 'GET',
    postData: {
      mimeType: 'application/json',
    },
    queryString: [],
    url: 'https://httpbin.org/anything',
  },
  definition: definition as OpenAPIDocument,
};

export default mock;
