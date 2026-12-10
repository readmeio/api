import Document from './Document.js';

const QueryDocuments = {
  "body": {
    "type": "object",
    "properties": {
      "filter": {
        "type": "string"
      }
    },
    "$schema": "https://json-schema.org/draft/2020-12/schema#"
  },
  "response": {
    "200": {
      "type": "array",
      "items": Document,
      "$schema": "https://json-schema.org/draft/2020-12/schema#"
    }
  }
} as const;
export default QueryDocuments
