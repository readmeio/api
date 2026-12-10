import type { ConfigOptions } from './types.js';
import type { AuthForHAR, DataForHAR } from '@readme/oas-to-har/lib/types';
import type { Har, Request } from 'har-format';
import type { Operation } from 'oas/operation';
import type { OpenAPIDocument, OperationMethod } from 'oas/types';

import oasToHar from '@readme/oas-to-har';
import fetchHar from 'fetch-har';
import Oas from 'oas';
import { dereferenceRef } from 'oas/utils';

import FetchError from './errors/fetchError.js';
import { parseResponse, prepareAuth, prepareParams, prepareServer } from './lib/index.js';

/**
 * HTTP methods that `fetch` won't send.
 *
 * @see {@link https://fetch.spec.whatwg.org/#forbidden-method}
 */
const FORBIDDEN_METHODS = ['CONNECT', 'TRACE', 'TRACK'];

export { FetchError };

export default class APICore {
  spec!: Oas;

  private auth: (number | string)[] = [];

  private server:
    | false
    | {
        url: string;
        variables?: Record<string, number | string>;
      } = false;

  private config: ConfigOptions = {};

  private userAgent!: string;

  constructor(definition?: OpenAPIDocument | Record<string, unknown>, userAgent?: string) {
    if (definition) this.spec = Oas.init(definition);
    if (userAgent) this.userAgent = userAgent;
  }

  setSpec(spec: Oas) {
    this.spec = spec;
  }

  setConfig(config: ConfigOptions) {
    this.config = config;
    return this;
  }

  setUserAgent(userAgent: string) {
    this.userAgent = userAgent;
    return this;
  }

  setAuth(...values: number[] | string[]) {
    this.auth = values;
    return this;
  }

  setServer(url: string, variables: Record<string, number | string> = {}) {
    this.server = { url, variables };
    return this;
  }

  async fetch<HTTPStatus extends number = number>(
    path: string,
    method: OperationMethod,
    body?: unknown,
    metadata?: Record<string, unknown>,
  ) {
    const operation = this.spec.operation(path, method);

    return this.fetchOperation<HTTPStatus>(operation, body, metadata);
  }

  /**
   * Retrieve a HAR for a given HTTP request.
   *
   * `@readme/oas-to-har` inlines a non-exported `Request` in its return type, so this signature
   * names `har-format`'s `Request` instead. Without that, declaration emit cannot name the type.
   *
   * @internal
   */
  getHARForRequest(
    operation: Operation,
    data: DataForHAR,
    auth: AuthForHAR,
  ): {
    log: {
      entries: readonly [
        {
          readonly request: Request;
        },
      ];
    };
  } {
    const har = oasToHar(this.spec, operation, data, auth);

    // `@readme/oas-to-har` uppercases the method, but a custom OpenAPI 3.2 method is case-sensitive
    // and has to be sent exactly as the API definition writes it (`Copy` and `COPY` can be two
    // different operations).
    const request = har.log?.entries?.[0]?.request;
    if (request && this.isCustomMethod(operation)) {
      request.method = operation.method;
    }

    return har;
  }

  /**
   * Whether an operation is a custom OpenAPI 3.2 method from its path's `additionalOperations`,
   * rather than one of the fixed `get`, `post`, etc. fields.
   */
  private isCustomMethod(operation: Operation) {
    const pathItem = dereferenceRef(this.spec.api.paths?.[operation.path], this.spec.api) as
      | { additionalOperations?: Record<string, unknown> }
      | undefined;

    return !!pathItem?.additionalOperations && Object.hasOwn(pathItem.additionalOperations, operation.method);
  }

  async fetchOperation<HTTPStatus extends number = number>(
    operation: Operation,
    body?: unknown,
    metadata?: Record<string, unknown>,
  ) {
    // `fetch` refuses to send these, so the request could never go out.
    if (FORBIDDEN_METHODS.includes(operation.method.toUpperCase())) {
      throw new Error(
        `Sorry, \`${operation.method}\` requests can't be made with \`fetch\`, so this operation isn't supported.`,
      );
    }

    return prepareParams(operation, body, metadata).then(params => {
      const data = { ...params };

      // If `sdk.server()` has been issued data then we need to do some extra work to figure out
      // how to use that supplied server, and also handle any server variables that were sent
      // alongside it.
      if (this.server) {
        const preparedServer = prepareServer(this.spec, this.server.url, this.server.variables);
        if (preparedServer) {
          data.server = preparedServer;
        }
      }

      const har = this.getHARForRequest(operation, data, prepareAuth(this.auth, operation));

      let timeoutSignal: NodeJS.Timeout;
      const init: RequestInit = { ...this.config.init };
      if (this.config.timeout) {
        const controller = new AbortController();
        timeoutSignal = setTimeout(() => controller.abort(), this.config.timeout);
        init.signal = controller.signal;
      }

      // `getHarForRequest` returns a partial HAR object, by way of `@readme/oas-to-har` but
      // `fetch-har` is typed to expect the full thing. Though we're supplying an incomplete HAR
      // object, at least the spec, our partial is fine.
      return fetchHar(har as unknown as Har, { files: data.files || {}, init, userAgent: this.userAgent })
        .then(async (res: Response) => {
          const parsed = await parseResponse<HTTPStatus>(res, operation);

          if (res.status >= 400 && res.status <= 599) {
            throw new FetchError<typeof parsed.status, typeof parsed.data>(
              parsed.status,
              parsed.data,
              parsed.headers,
              parsed.res,
            );
          }

          return parsed;
        })
        .finally(() => {
          if (this.config.timeout) {
            clearTimeout(timeoutSignal);
          }
        });
    });
  }
}
