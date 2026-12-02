import type { HarRequest } from '@readme/httpsnippet';
import type { OpenAPIDocument } from 'oas/types';

export interface SnippetMock {
  definition: OpenAPIDocument;
  har: HarRequest;
}
