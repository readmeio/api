import type { ReducedHelperObject } from '@readme/httpsnippet/helpers/reducer';
import type { Client, ClientPlugin } from '@readme/httpsnippet/targets';
import type { Operation } from 'oas/operation';
import type { OpenAPIDocument, OperationMethod, SchemaObject } from 'oas/types';

import { CodeBuilder } from '@readme/httpsnippet/helpers/code-builder';
import camelCase from 'camelcase';
import { parse as parseContentType } from 'content-type';
import Oas from 'oas';
import { isRef } from 'oas/types';
import { dereferenceRef, findQuerystringParameter, matchesMimeType } from 'oas/utils';
import { isReservedOrBuiltinsLC } from 'reserved2';
import stringifyObject from 'stringify-object';

/**
 * @note This regex also exists in `api/fetcher`.
 *
 * @example @petstore/v1.0#n6kvf10vakpemvplx
 * @example @petstore#n6kvf10vakpemvplx
 */
const registryUUIDRegex = /^@(?<project>[a-zA-Z0-9-_]+)(\/?(?<version>.+))?#(?<uuid>[a-z0-9]+)$/;

/**
 * Turn an operation ID into a valid JS method name. `oas` camel-cases the path of a generated ID
 * but prefixes the raw HTTP method, so an OpenAPI 3.2 custom method like `M-SEARCH` comes back as
 * `m-searchDevices`. This camel-cases across any character that can't be in an identifier.
 *
 * @note This function also exists in `api/codegen/languages/typescript`.
 */
function toAccessor(operationId: string): string {
  const accessor = operationId.replace(/[^\w$]+(.)?/g, (_, char?: string) => (char ? char.toUpperCase() : ''));
  if (!accessor) {
    // An ID made of nothing but symbols, like a custom `*` method on `/`, leaves nothing to use.
    return 'operation';
  }

  return /^\d/.test(accessor) ? `_${accessor}` : accessor;
}

/**
 * A key for an operation that `getOperationAccessors()` can be looked up by.
 */
function operationKey(operation: Operation): string {
  // Custom methods are case-sensitive (`COPY` and `Copy` are different operations), so this is the
  // method exactly as the API definition writes it, which is how `oas.getPaths()` reports it.
  return `${operation.method} ${operation.path}`;
}

/**
 * Assign every operation in an API definition the method name it gets in a generated SDK.
 *
 * Two operations can end up with the same name once their IDs are made into valid identifiers
 * (`m-searchDevices` and `mSearchDevices`). Names are handed out in path order, and a later
 * operation whose name is already taken gets a numeric suffix.
 *
 * @note This function also exists in `api/codegen/languages/typescript`.
 */
function getOperationAccessors(oas: Oas): Map<string, string> {
  const operations = Object.values(oas.getPaths()).flatMap(ops => Object.values(ops));
  const accessors = new Map<string, string>();
  const taken = new Set<string>();

  operations.forEach(operation => {
    const base = toAccessor(operation.getOperationId({ camelCase: true }));
    let accessor = base;
    for (let i = 2; taken.has(accessor); i += 1) {
      accessor = `${base}${i}`;
    }

    taken.add(accessor);
    accessors.set(operationKey(operation), accessor);
  });

  return accessors;
}

/**
 * Percent-decode a query string value. A malformed escape like `50%off` can't be decoded, so it's
 * returned as it was sent.
 */
function decodeQueryValue(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Parse a JSON-encoded query string value, or return it as is if it isn't valid JSON.
 */
function parseJSONQueryValue(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * Whether a schema's `type` is, or includes, the given type.
 */
function hasType(schema: SchemaObject | undefined, type: string): boolean {
  if (!schema) return false;
  return Array.isArray(schema.type) ? schema.type.includes(type as never) : schema.type === type;
}

/**
 * Resolve a schema that may be a `$ref`, unless that `$ref` has already been followed. A schema can
 * refer back to itself through `allOf`, `anyOf` or `oneOf`, and `dereferenceRef` returns a new copy
 * each time, so the pointers we've followed are what tell us we've been here before.
 */
function resolveUnvisited(node: unknown, definition: OpenAPIDocument, seenRefs: Set<string>) {
  if (isRef(node)) {
    if (seenRefs.has(node.$ref)) return undefined;
    seenRefs.add(node.$ref);
  }

  const schema = dereferenceRef(node, definition) as SchemaObject | undefined;
  return schema && typeof schema === 'object' && !isRef(schema) ? schema : undefined;
}

/**
 * Whether a schema can describe an object, which `@readme/oas-to-har` JSON-encodes in a form
 * `querystring`. That's `type: object` (alone or among others), an untyped schema with `properties`,
 * or a composed schema with a branch that does.
 */
function describesObject(node: unknown, definition: OpenAPIDocument, seenRefs = new Set<string>()): boolean {
  const schema = resolveUnvisited(node, definition, seenRefs);
  if (!schema) return false;

  if (hasType(schema, 'object') || (schema.type === undefined && schema.properties)) {
    return true;
  }

  return [schema.allOf, schema.anyOf, schema.oneOf].some(
    branches => Array.isArray(branches) && branches.some(branch => describesObject(branch, definition, seenRefs)),
  );
}

/**
 * Turn the HAR query values for an OpenAPI 3.2 form-urlencoded `querystring` back into what the
 * SDK accepts for its properties. `@readme/oas-to-har` percent-encodes every value, JSON-encodes
 * objects (including objects in arrays) and properties with a JSON `contentType`, repeats keys for
 * arrays, and writes `deepObject` properties as `name[key]`.
 *
 * Keys that the `querystring` doesn't account for, like an API key, are returned untouched.
 */
function decodeFormQuerystring(
  querystring: NonNullable<ReturnType<typeof findQuerystringParameter>>,
  queryObj: Record<string, string[] | string>,
  definition: OpenAPIDocument,
): Record<string, unknown> {
  // The definition we're given may not be dereferenced, so every schema is resolved as we go.
  const mediaType = dereferenceRef(querystring.parameter.content?.[querystring.contentType], definition) as
    | { encoding?: Record<string, { contentType?: string; style?: string }>; schema?: SchemaObject }
    | undefined;
  const encoding = mediaType?.encoding || {};

  // Properties can be declared at the top of the schema or within `allOf`, `anyOf` and `oneOf`.
  const properties: Record<string, SchemaObject> = {};
  const seenRefs = new Set<string>();
  const collect = (node: unknown) => {
    const schema = resolveUnvisited(node, definition, seenRefs);
    if (!schema) return;

    Object.entries(schema.properties || {}).forEach(([name, property]) => {
      properties[name] ??= dereferenceRef(property, definition) as SchemaObject;
    });

    [schema.allOf, schema.anyOf, schema.oneOf].forEach(branches => {
      if (Array.isArray(branches)) branches.forEach(collect);
    });
  };

  collect(mediaType?.schema);

  const decoded: Record<string, unknown> = {};
  Object.entries(queryObj).forEach(([name, value]) => {
    const deepObject = name.match(/^([^[\]]+)\[([^\]]+)\]$/);
    if (deepObject && encoding[deepObject[1]]?.style === 'deepObject') {
      const [, property, key] = deepObject;
      const current = decoded[property];
      decoded[property] = {
        ...(current && typeof current === 'object' ? current : {}),
        [key]: Array.isArray(value) ? value.map(decodeQueryValue) : decodeQueryValue(value),
      };
      return;
    }

    const schema = properties[name];
    if (!schema) {
      // A key that an open schema allows without declaring it, or one that isn't ours at all like
      // an API key, is still percent-encoded.
      decoded[name] = Array.isArray(value) ? value.map(decodeQueryValue) : decodeQueryValue(value);
      return;
    }

    const items = dereferenceRef(schema.items, definition) as SchemaObject | undefined;
    const isJSON =
      matchesMimeType.json(encoding[name]?.contentType || '') ||
      describesObject(schema, definition) ||
      (hasType(schema, 'array') && describesObject(items, definition));

    const parse = (v: string) => (isJSON ? parseJSONQueryValue(decodeQueryValue(v)) : decodeQueryValue(v));

    if (Array.isArray(value)) {
      decoded[name] = value.map(parse);
    } else if (hasType(schema, 'array')) {
      // Arrays repeat their key, even with a JSON `contentType` (each item is encoded on its own),
      // so one with a single item looks like any other value.
      decoded[name] = [parse(value)];
    } else {
      decoded[name] = parse(value);
    }
  });

  return decoded;
}

/**
 * @note This function also exists in `api/fetcher`.
 */
function getProjectPrefixFromRegistryUUID(uri: string): string | undefined {
  const matches = uri.match(registryUUIDRegex);
  if (!matches) {
    return;
  }

  return matches.groups?.project;
}

function stringify(obj: unknown, opts = {}) {
  return stringifyObject(obj, { indent: '  ', ...opts });
}

function buildAuthSnippet(sdkVariable: string, authKey: string[] | string) {
  // Auth key will be an array for Basic auth cases.
  if (Array.isArray(authKey)) {
    const auth: string[] = [];
    authKey.forEach((token, i) => {
      // If the token part is the last part of the key and it's empty, don't add it to the snippet.
      if (token.length === 0 && authKey.length > 1 && i === authKey.length - 1) {
        return;
      }

      auth.push(`'${token.replace(/'/g, "\\'")}'`);
    });

    return `${sdkVariable}.auth(${auth.join(', ')});`;
  }

  return `${sdkVariable}.auth('${authKey.replace(/'/g, "\\'")}');`;
}

function getAuthSources(operation: Operation) {
  const matchers: { cookie: string[]; header: Record<string, string>; query: string[] } = {
    header: {},
    query: [],
    cookie: [],
  };

  if (operation.getSecurity().length === 0) {
    return matchers;
  }

  Object.entries(operation.prepareSecurity()).forEach(([, schemes]) => {
    schemes.forEach(scheme => {
      if (scheme.type === 'http') {
        if (scheme.scheme === 'basic') {
          matchers.header.authorization = 'Basic';
        } else if (scheme.scheme === 'bearer') {
          matchers.header.authorization = 'Bearer';
        }
      } else if (scheme.type === 'oauth2') {
        matchers.header.authorization = 'Bearer';
      } else if (scheme.type === 'apiKey') {
        if (scheme.in === 'query') {
          matchers.query.push(scheme.name);
        } else if (scheme.in === 'header') {
          // The way that this asterisk header matcher works is that since this `apiKey` goes in a
          // named header (`scheme.name`) because the header is the key, we're matching against the
          // entire header -- counter to the way that the HTTP basic matcher above works where we
          // match and extract the API key from everything after `Basic ` in the `Authorization`
          // header.
          matchers.header[scheme.name.toLowerCase()] = '*';
        } else if (scheme.in === 'cookie') {
          matchers.cookie.push(scheme.name);
        }
      }
    });
  });

  return matchers;
}

interface APIOptions {
  api?: {
    definition: OpenAPIDocument;

    /**
     * The string to identify this SDK as. This is used in the `import sdk from '<identifier>'`
     * sample as well as the the variable name we attach the SDK to.
     *
     * @example `@api/developers`
     */
    identifier?: string;

    /**
     * The URI that is used to download this API definition from `npx api install`.
     *
     * @example `@developers/v2.0#17273l2glm9fq4l5`
     */
    registryURI: string;
  };
  escapeBrackets?: boolean;
  indent?: string | false;
}

const client: Client<APIOptions> = {
  info: {
    key: 'api',
    title: 'API',
    link: 'https://npm.im/api',
    description: 'Automatic SDK generation from an OpenAPI definition.',
    extname: '.js',
    installation: () => 'npx api install "{packageName}"',
  },
  convert: ({ cookiesObj, headersObj, postData, queryObj, url, ...source }, options) => {
    const opts = {
      ...options,
    };

    if (!opts?.api) {
      throw new Error('This HTTPSnippet client must have an `api` config supplied to it.');
    } else if (!opts?.api?.definition) {
      throw new Error('This HTTPSnippet client must have an `api.definition` option supplied to it.');
    } else if (!opts?.api?.registryURI) {
      throw new Error('This HTTPSnippet client must have an `api.registryURI` option supplied to it.');
    }

    const method = source.method satisfies OperationMethod;
    const oas = new Oas(opts.api.definition);
    const apiDefinition = oas.getDefinition();
    const foundOperation = oas.findOperation(url, method);
    if (!foundOperation) {
      throw new Error(
        `Unable to locate a matching operation in the supplied \`api.definition\` for: ${source.method} ${url}`,
      );
    }

    let sdkPackageName: string | undefined;
    let sdkVariable: string;
    if (opts.api.identifier) {
      sdkPackageName = opts.api.identifier;

      sdkVariable = camelCase(opts.api.identifier);
      if (isReservedOrBuiltinsLC(sdkVariable)) {
        // If this identifier is a reserved JS word then we should prefix it with an underscore so
        // this snippet can be valid code.
        sdkVariable = `_${sdkVariable}`;
      }
    } else {
      sdkPackageName = getProjectPrefixFromRegistryUUID(opts.api.registryURI);
      sdkVariable = camelCase(sdkPackageName || 'sdk');
    }

    const operationSlugs = foundOperation.url.slugs;
    // HARs carry an uppercased method (`GET` for the fixed `get` field), and `@readme/oas-to-har`
    // uppercases custom OpenAPI 3.2 methods too, but custom methods are case-sensitive. We look for
    // the method as the definition writes it: an exact match first, then one that differs only in
    // case.
    const pathMethods = Object.keys(oas.getPaths()[foundOperation.url.nonNormalizedPath] || {});
    const definedMethod =
      pathMethods.find(m => m === method) ?? pathMethods.find(m => m.toLowerCase() === method.toLowerCase()) ?? method;
    const operation = oas.operation(foundOperation.url.nonNormalizedPath, definedMethod as OperationMethod);
    const operationPathParameters = operation.getParameters().filter(param => param.in === 'path');
    const path = operation.path;
    const authData: string[] = [];
    const authSources = getAuthSources(operation);

    const { blank, push, join } = new CodeBuilder({ indent: opts.indent || '  ' });

    push(`import ${sdkVariable} from '@api/${sdkPackageName}';`);
    blank();

    // If we have multiple servers configured and our source URL differs from the stock URL that we
    // receive from our `oas` library then the URL either has server variables contained in it (that
    // don't match the defaults), or the OAS offers alternate server URLs and we should expose that
    // in the generated snippet.
    const configData = [];
    if ((apiDefinition.servers || []).length > 1) {
      const stockUrl = oas.url();
      const baseUrl = url.replace(path, '');
      if (baseUrl !== stockUrl) {
        const serverVars = oas.splitVariables(baseUrl);
        const serverUrl = serverVars ? oas.url(serverVars.selected, serverVars.variables) : baseUrl;

        configData.push(`${sdkVariable}.server('${serverUrl}');`);
      }
    }

    let metadata: Record<string, unknown> = {};

    const querystring = findQuerystringParameter(apiDefinition, operation.getParameters());

    // A non-form OpenAPI 3.2 `querystring` is the whole query string, so a value like `a=b&c` isn't
    // three parameters: we put it back together. `in: query` parameters can't sit alongside it, so
    // anything that isn't an API key belongs to it.
    //
    // `@readme/httpsnippet` splits the query string before we see it, so `fullUrl` has the HAR's
    // `queryString` entries and any named segments from the URL first, then the segments with no
    // `=`. That means `?c&a=b` comes back as `a=b&c`, and a `+` in a named segment that was only on
    // the URL comes back as a space. `@readme/oas-to-har` writes the value as one percent-encoded
    // segment with no `=`, so its HARs come back exactly as they were.
    if (querystring && !querystring.form) {
      const search = source.fullUrl.split('#')[0].split('?').slice(1).join('?');
      const raw = search
        .split('&')
        .filter(segment => {
          if (!segment) return false;
          const separator = segment.indexOf('=');
          return separator === -1 || !authSources.query.includes(decodeQueryValue(segment.slice(0, separator)));
        })
        .map(decodeQueryValue)
        .join('&');

      if (raw) {
        metadata[querystring.parameter.name] = matchesMimeType.json(querystring.contentType)
          ? parseJSONQueryValue(raw)
          : raw;
      }
    }

    const query = querystring?.form ? decodeFormQuerystring(querystring, queryObj, apiDefinition) : queryObj;
    Object.keys(query).forEach(param => {
      if (authSources.query.includes(param)) {
        authData.push(buildAuthSnippet(sdkVariable, queryObj[param]));

        // If this query param is part of an auth source then we don't want it doubled up in the
        // snippet.
        return;
      } else if (querystring && !querystring.form) {
        // Already folded into the `querystring` value above.
        return;
      }

      metadata[param] = query[param];
    });

    Object.keys(cookiesObj).forEach(cookie => {
      if (authSources.cookie.includes(cookie)) {
        authData.push(buildAuthSnippet(sdkVariable, cookiesObj[cookie]));

        // If this cookie is part of an auth source then we don't want it doubled up.
        return;
      }

      // Note that we may have the potential to overlap any cookie that also shares the name as
      // another metadata parameter. This problem is currently inherent to `api` and not this
      // snippet generator.
      metadata[cookie] = cookiesObj[cookie];
    });

    // If we have path parameters present we should add them into the metadata object.
    Array.from(Object.entries(operationSlugs)).forEach(([param, value]) => {
      // The keys in `operationSlugs` will always be prefixed with a `:` in the `oas` library so
      // we can safely do this substring here without asserting this context.
      const cleanedParam = param.substring(1);

      // If our incoming path slug out of `oas.findOperation()` has been sanitized and is missing
      // a hyphen, but there is a parameter in the OpenAPI definition that matches what our
      // hyphen-less slug is then we should use that for the snippet.
      const unsanitizedParam = operationPathParameters.find(p => {
        return p.name.includes('-') && p.name.replace(/-/g, '') === cleanedParam ? p.name : false;
      });

      if (unsanitizedParam) {
        metadata[unsanitizedParam.name] = value;
      } else {
        metadata[cleanedParam] = value;
      }
    });

    if (Object.keys(headersObj).length) {
      const headers = headersObj;
      const requestHeaders: ReducedHelperObject = {};

      Object.keys(headers).forEach(header => {
        // Headers in HTTPSnippet are case-insensitive so we need to add in some special handling to
        // make sure we're able to match them properly.
        const headerLower = header.toLowerCase();

        if (headerLower in authSources.header) {
          // If this header has been set up as an authentication header, let's remove it and add it
          // into our auth data so we can build up an `.auth()` snippet for the SDK.
          const authScheme = authSources.header[headerLower];
          if (authScheme === '*') {
            authData.push(buildAuthSnippet(sdkVariable, headers[header]));
          } else {
            // @ts-expect-error `headers[header]` is typed improperly in HTTPSnippet.
            let authKey = headers[header].replace(`${authSources.header[headerLower]} `, '');
            if (authScheme.toLowerCase() === 'basic') {
              authKey = Buffer.from(authKey, 'base64').toString('ascii');
              authKey = authKey.split(':');
            }

            authData.push(buildAuthSnippet(sdkVariable, authKey));
          }

          delete headers[header];
          return;
        } else if (headerLower === 'content-type') {
          // `Content-Type` headers are automatically added within the SDK so we can filter them out
          // if they don't have parameters attached to them.
          // @ts-expect-error `headers[header]` is typed improperly in HTTPSnippet.
          const parsedContentType = parseContentType(headers[header]);
          if (!Object.keys(parsedContentType.parameters).length) {
            delete headers[header];
            return;
          }
        } else if (headerLower === 'accept') {
          // If the `Accept` header here is JSON-like header then we can remove it from the code
          // snippet because `api` natively supports and prioritizes JSON over any other mime type.
          if (matchesMimeType.json(headers[header] as string)) {
            delete headers[header];
            return;
          }
        }

        // If we haven't used our header anywhere else, or we've deleted it from the payload
        // because it'll be handled internally by `api` then we should add it into our code snippet.
        if (['accept', 'content-type'].includes(headerLower)) {
          requestHeaders[headerLower] = headers[header];
        } else {
          // Non-reserved headers retain their casing because we want to generate a snippet that
          // matches the TS types that are created during codegeneration.
          requestHeaders[header] = headers[header];
        }
      });

      if (Object.keys(requestHeaders).length > 0) {
        metadata = Object.assign(metadata, requestHeaders);
      }
    }

    let body: any;
    switch (postData.mimeType) {
      case 'application/x-www-form-urlencoded':
        body = postData.paramsObj;
        break;

      case 'application/json':
        if (postData.jsonObj) {
          body = postData.jsonObj;
        }
        break;

      case 'multipart/form-data':
        if (postData.params) {
          body = {};

          // If there's a `Content-Type` header present in the metadata, but it's for the
          // `multipart/form-data` request then dump it off the snippet. We shouldn't offload that
          // unnecessary bloat of multipart boundaries to the user, instead letting the SDK handle it
          // automatically.
          const contentType = metadata['content-type'];
          if (typeof contentType === 'string' && contentType.startsWith('multipart/form-data')) {
            delete metadata['content-type'];
          }

          postData.params.forEach(param => {
            if (param.fileName) {
              body[param.name] = param.fileName;
            } else {
              body[param.name] = param.value;
            }
          });
        }
        break;

      default:
        if (postData.text) {
          body = postData.text;
        }
    }

    const args = [];

    const accessor =
      getOperationAccessors(oas).get(operationKey(operation)) ??
      toAccessor(operation.getOperationId({ camelCase: true }));

    // If we're going to be rendering out body params and metadata we should cut their character
    // limit in half because we'll be rendering them in their own lines.
    const inlineCharacterLimit = typeof body !== 'undefined' && Object.keys(metadata).length > 0 ? 40 : 80;
    if (typeof body !== 'undefined') {
      args.push(stringify(body, { inlineCharacterLimit }));
    }

    if (Object.keys(metadata).length > 0) {
      args.push(stringify(metadata, { inlineCharacterLimit }));
    }

    if (authData.length) {
      push(authData.join('\n'));
    }

    if (configData.length) {
      push(configData.join('\n'));
    }

    push(`${sdkVariable}.${accessor}(${args.join(', ')})`);
    push('.then(({ data }) => console.log(data))', 1);
    push('.catch(err => console.error(err));', 1);

    return join();
  },
};

const plugin: ClientPlugin<APIOptions> = {
  target: 'node',
  client,
};

export default plugin;
