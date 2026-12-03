const CopyFile = {
  "metadata": {
    "allOf": [
      {
        "$schema": "https://json-schema.org/draft/2020-12/schema#",
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          }
        },
        "required": [
          "id"
        ]
      },
      {
        "$schema": "https://json-schema.org/draft/2020-12/schema#",
        "type": "object",
        "properties": {
          "Destination": {
            "type": "string"
          }
        },
        "required": [
          "Destination"
        ]
      }
    ]
  }
} as const;
export default CopyFile
