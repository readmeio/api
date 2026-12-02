import type { OpenAPIDocument } from 'oas/types';
import type { SnippetMock } from '../../utils.js';

import definition from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };

const mock: SnippetMock = {
  har: {
    bodySize: 0,
    cookies: [],
    headersSize: 0,
    headers: [
      {
        name: 'Accept',
        value: 'application/xml',
      },
      {
        name: 'Authorization',
        value: 'Bearer 123',
      },
    ],
    httpVersion: 'HTTP/1.1',
    method: 'GET',
    postData: {
      mimeType: 'application/octet-stream',
    },
    queryString: [
      {
        name: 'status',
        value: 'available',
      },
    ],
    url: 'http://petstore.swagger.io/v2/pet/findByStatus',
  },
  definition: definition as OpenAPIDocument,
};

export default mock;
