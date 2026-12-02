import type { OpenAPIDocument } from 'oas/types';
import type { SnippetMock } from '../../utils.js';

import definition from './openapi.json' with { type: 'json' };

const mock: SnippetMock = {
  har: {
    bodySize: 0,
    cookies: [],
    httpVersion: 'HTTP/1.1',
    headers: [
      {
        name: 'content-type',
        value: 'text/plain',
      },
    ],
    headersSize: 0,
    method: 'POST',
    postData: {
      mimeType: 'text/plain',
      text: 'Hello World',
    },
    queryString: [],
    url: 'https://httpbin.org/anything',
  },
  definition: definition as OpenAPIDocument,
};

export default mock;
