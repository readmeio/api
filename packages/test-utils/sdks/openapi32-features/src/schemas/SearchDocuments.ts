import Document from './Document.js';

const SearchDocuments = {
  "response": {
    "200": {
      "type": "array",
      "items": Document,
      "$schema": "https://json-schema.org/draft/2020-12/schema#"
    }
  }
} as const;
export default SearchDocuments
