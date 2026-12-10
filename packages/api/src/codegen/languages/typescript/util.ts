import type Oas from 'oas';
import type { Operation } from 'oas/operation';

import { camelCase, deburr, startCase } from 'lodash-es';

/**
 * This is a mix of reserved JS words and keywords in TypeScript that might be reserved or
 * allowable but functionally confusing (like `let any = 'buster';`)
 *
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Lexical_grammar}
 */
const RESERVED_WORDS = [
  'abstract',
  'any',
  'arguments',
  'as',
  'async',
  'await',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'constructor',
  'debugger',
  'default',
  'delete',
  'do',
  'double',
  'else',
  'enum',
  'eval',
  'export',
  'extends',
  'false',
  'final',
  'finally',
  'float',
  'for',
  'from',
  'function',
  'get',
  'goto',
  'if',
  'implements',
  'import',
  'interface',
  'in',
  'instanceof',
  'int',
  'let',
  'long',
  'native',
  'new',
  'null',
  'number',
  'of',
  'package',
  'private',
  'protected',
  'public',
  'module',
  'namespace',
  'return',
  'set',
  'short',
  'static',
  'string',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'true',
  'try',
  'type',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'volatile',
  'yield',

  // These aren't reserved keywords but because we maybe codegen'ing an SDK to be used in the
  // browser it'd be very bad if we overwrote these. This obviously doesn't account for browser APIs
  // you can access outside of the `Window` API (like `alert()`), but we can add checks for those
  // later if we need to.
  'frames',
  'global',
  'globalThis',
  'navigator',
  'self',
  'window',
];

/**
 * @see {@link https://www.30secondsofcode.org/js/s/word-wrap}
 */
export function wordWrap(str: string, max = 88) {
  return str.replace(new RegExp(`(?![^\\n]{1,${max}}$)([^\\n]{1,${max}})\\s`, 'g'), '$1\n');
}

/**
 * Safely escape some string characters that may break a docblock.
 *
 */
export function docblockEscape(str: string) {
  return str.replace(/\/\*/g, '/\\*').replace(/\*\//g, '*\\/');
}

/**
 * Convert a JSON Pointer from `json-schema-traverse` into a path that lodash `set`/`setWith`
 * understands.
 *
 * @see {@link https://datatracker.ietf.org/doc/html/rfc6901}
 */
export function jsonPointerToPath(pointer: string): (string | number)[] {
  if (!pointer || pointer === '/') {
    return [];
  }

  return pointer
    .replace(/^\//, '')
    .split('/')
    .map(part => part.replace(/~1/g, '/').replace(/~0/g, '~'));
}

/**
 * Convert a string that might contain spaces or special characters to one that can safely be used
 * as a TypeScript interface or enum name.
 *
 * This function has been adapted and slightly modified from `json-schema-to-typescript`.
 *
 * @license MIT
 * @see {@link https://github.com/bcherny/json-schema-to-typescript}
 */
function toSafeString(str: string) {
  // identifiers in javaScript/ts:
  // First character: a-zA-Z | _ | $
  // Rest: a-zA-Z | _ | $ | 0-9

  // remove accents, umlauts, ... by their basic latin letters
  return (
    deburr(str)
      // if the string starts with a number, prefix it with character that typescript can accept
      // https://github.com/bcherny/json-schema-to-typescript/issues/489
      .replace(/^(\d){1}/, '$$1')
      // replace chars which are not valid for typescript identifiers with whitespace
      .replace(/(^\s*[^a-zA-Z_$])|([^a-zA-Z_$\d])/g, ' ')
      // uppercase leading underscores followed by lowercase
      .replace(/^_[a-z]/g, (match: string) => match.toUpperCase())
      // remove non-leading underscores followed by lowercase (convert snake_case)
      .replace(/_[a-z]/g, (match: string) => match.substr(1, match.length).toUpperCase())
      // uppercase letters after digits, dollars
      .replace(/([\d$]+[a-zA-Z])/g, (match: string) => match.toUpperCase())
      // uppercase first letter after whitespace
      .replace(/\s+([a-zA-Z])/g, (match: string) => match.toUpperCase().trim())
      // remove remaining whitespace
      .replace(/\s/g, '')
  );
}

export function generateTypeName(...parts: string[]) {
  let str: string | undefined;

  // If the end of our string ends with something like `2XX`, the combination of `startCase` and
  // `camelCase` will transform it into `2Xx`.
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (last.match(/^(\d)XX$/)) {
      str = startCase(camelCase(parts.slice(0, -1).join(' ')));
      str += ` ${last}`;
    }
  }

  if (!str) {
    str = startCase(camelCase(parts.join(' ')));
  }

  if (RESERVED_WORDS.includes(str.toLowerCase())) {
    str = `$${str}`;
  }

  return toSafeString(str);
}

/**
 * Turn an operation ID into a valid JS method name. `oas` camel-cases the path of a generated ID
 * but prefixes the raw HTTP method, so an OpenAPI 3.2 custom method like `M-SEARCH` comes back as
 * `m-searchDevices`. This camel-cases across any character that can't be in an identifier.
 *
 * @note This function also exists in `httpsnippet-client-api`.
 */
export function toAccessor(operationId: string): string {
  const accessor = operationId.replace(/[^\w$]+(.)?/g, (_, char?: string) => (char ? char.toUpperCase() : ''));
  return /^\d/.test(accessor) ? `_${accessor}` : accessor;
}

/**
 * The HTTP methods that an OpenAPI Path Item Object has fixed fields for.
 */
const FIXED_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];

/**
 * A key for an operation that `getOperationAccessors()` can be looked up by.
 */
export function operationKey(operation: Operation): string {
  // `oas` reports a fixed method in whatever case it was asked for (`get` or `GET`), but custom
  // OpenAPI 3.2 methods are case-sensitive (`COPY` and `Copy` are two operations), so those are
  // kept as written.
  const method = FIXED_METHODS.includes(operation.method.toLowerCase())
    ? operation.method.toLowerCase()
    : operation.method;

  return `${method} ${operation.path}`;
}

/**
 * Assign every operation in an API definition the method name it gets in a generated SDK.
 *
 * Two operations can end up with the same name once their IDs are made into valid identifiers
 * (`m-searchDevices` and `mSearchDevices`), so later ones get a numeric suffix. Operations with an
 * `operationId` of their own claim their names first.
 *
 * @note This function also exists in `httpsnippet-client-api`.
 */
export function getOperationAccessors(oas: Oas): Map<string, string> {
  const operations = Object.values(oas.getPaths()).flatMap(ops => Object.values(ops));
  const accessors = new Map<string, string>();
  const taken = new Set<string>();

  // This is every operation, ordered so the ones with an `operationId` of their own come first.
  // When two names collide the later one gets the suffix, and we'd rather that be a name we
  // generated from the method and path than one somebody chose. Path order is kept within each
  // group.
  [...operations.filter(op => op.hasOperationId()), ...operations.filter(op => !op.hasOperationId())].forEach(
    operation => {
      const base = toAccessor(operation.getOperationId({ camelCase: true }));
      let accessor = base;
      for (let i = 2; taken.has(accessor); i += 1) {
        accessor = `${base}${i}`;
      }

      taken.add(accessor);
      accessors.set(operationKey(operation), accessor);
    },
  );

  return accessors;
}
