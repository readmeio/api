import Document from './Document.js';
import File from './File.js';

const Event = {
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "type": {
      "type": "string"
    },
    "payload": {
      "oneOf": [
        Document,
        File
      ],
      "discriminator": {
        "propertyName": "kind",
        "defaultMapping": "#/components/schemas/Document",
        "mapping": {
          "document": "#/components/schemas/Document",
          "file": "#/components/schemas/File"
        }
      }
    }
  },
  "title": "Event",
  "x-readme-ref-name": "Event",
  "$schema": "https://json-schema.org/draft/2020-12/schema#"
} as const;
export default Event
