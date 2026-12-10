import Document from './Document.js';

const SearchDocuments = {
  "metadata": {
    "allOf": [
      {
        "type": "object",
        "properties": {
          "term": {
            "type": "string"
          },
          "limit": {
            "type": "integer"
          }
        },
        "$schema": "https://json-schema.org/draft/2020-12/schema#",
        "description": "The entire query string, described as a single object."
      }
    ]
  },
  "response": {
    "200": {
      "type": "array",
      "items": Document,
      "$schema": "https://json-schema.org/draft/2020-12/schema#"
    }
  }
} as const;
export default SearchDocuments
