import Event from './Event.js';

const StreamEvents = {
  "response": {
    "200": {
      "$schema": "https://json-schema.org/draft/2020-12/schema#",
      "type": "array",
      "items": Event
    }
  }
} as const;
export default StreamEvents
