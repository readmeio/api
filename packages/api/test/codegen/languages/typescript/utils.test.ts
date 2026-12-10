import type { OpenAPIDocument } from 'oas/types';

import Oas from 'oas';
import { describe, expect, it } from 'vitest';

import {
  docblockEscape,
  generateTypeName,
  getOperationAccessors,
  jsonPointerToPath,
  toAccessor,
  wordWrap,
} from '../../../../src/codegen/languages/typescript/util.js';

describe('ts codegen utils', () => {
  describe('#docblockEscape', () => {
    it('should not touch a safe string', () => {
      expect(docblockEscape('This is a short sentence.')).toBe('This is a short sentence.');
    });

    it('should escape an unsafe docblock', () => {
      expect(docblockEscape('/* this in a docblock will break a JS file */')).toBe(
        '/\\* this in a docblock will break a JS file *\\/',
      );

      expect(docblockEscape('/** this in a docblock will break a JS file **/')).toBe(
        '/\\** this in a docblock will break a JS file **\\/',
      );

      expect(docblockEscape('**/myfiles/some_folder**')).toBe('**\\/myfiles/some_folder**');
    });
  });

  describe('#generateTypeName', () => {
    it('should generate safe names', () => {
      expect(generateTypeName('a')).toBe('A');
      expect(generateTypeName('abc')).toBe('Abc');
      expect(generateTypeName('ABcd')).toBe('ABcd');
      expect(generateTypeName('$Abc_123')).toBe('Abc123');
      expect(generateTypeName('123_$Abc')).toBe('$123Abc');
      expect(generateTypeName('Abc-de-f')).toBe('AbcDeF');
    });

    it('should generate a safe name from the string to constant work we have in codegen for $ref pointers', () => {
      expect(generateTypeName('::convert::Pet')).toBe('ConvertPet');
    });

    it('should sanitize reserved words', () => {
      expect(generateTypeName('const')).toBe('$Const');
      expect(generateTypeName('delete')).toBe('$Delete');
      expect(generateTypeName('let')).toBe('$Let');
      expect(generateTypeName('new')).toBe('$New');
    });
  });

  describe('#toAccessor', () => {
    it('should leave a valid accessor alone', () => {
      expect(toAccessor('getPetById')).toBe('getPetById');
      expect(toAccessor('get_pet$')).toBe('get_pet$');
    });

    it('should camel-case across characters that cannot be in an identifier', () => {
      expect(toAccessor('m-searchDevices')).toBe('mSearchDevices');
      expect(toAccessor('x.y--z')).toBe('xYZ');
    });

    it('should prefix an accessor that starts with a number', () => {
      expect(toAccessor('2fa-check')).toBe('_2faCheck');
    });

    it('should fall back to `operation` when nothing usable is left', () => {
      expect(toAccessor('*')).toBe('operation');
    });
  });

  describe('#getOperationAccessors', () => {
    it('should give later operations with a name that is already taken a suffix', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { title: 'custom', version: '1.0.0' },
        paths: {
          '/devices': { additionalOperations: { 'M-SEARCH': { responses: {} } } },
          '/other': { get: { operationId: 'mSearchDevices', responses: {} } },
          '/third': { get: { operationId: 'm-search-devices', responses: {} } },
        },
      } as unknown as OpenAPIDocument);

      expect(Object.fromEntries(getOperationAccessors(oas))).toStrictEqual({
        'M-SEARCH /devices': 'mSearchDevices',
        'get /other': 'mSearchDevices2',
        'get /third': 'mSearchDevices3',
      });
    });
  });

  describe('#getOperationAccessors (symbol-only methods)', () => {
    it('should give custom methods with no usable characters a valid name', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { title: 'custom', version: '1.0.0' },
        paths: { '/': { additionalOperations: { '*': { responses: {} }, '!': { responses: {} } } } },
      } as unknown as OpenAPIDocument);

      expect(Object.fromEntries(getOperationAccessors(oas))).toStrictEqual({
        '* /': 'operation',
        '! /': 'operation2',
      });
    });
  });

  describe('#getOperationAccessors (custom method casing)', () => {
    it('should tell apart custom methods that differ only in case', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { title: 'custom', version: '1.0.0' },
        paths: {
          '/files': {
            get: { operationId: 'getFiles', responses: {} },
            additionalOperations: {
              COPY: { operationId: 'copyFile', responses: {} },
              Copy: { operationId: 'copyFileLegacy', responses: {} },
            },
          },
        },
      } as unknown as OpenAPIDocument);

      expect(Object.fromEntries(getOperationAccessors(oas))).toStrictEqual({
        'get /files': 'getFiles',
        'COPY /files': 'copyFile',
        'Copy /files': 'copyFileLegacy',
      });
    });
  });

  describe('#jsonPointerToPath', () => {
    it('should convert JSON Pointers into lodash-compatible paths', () => {
      expect(jsonPointerToPath('/properties/category')).toStrictEqual(['properties', 'category']);
      expect(jsonPointerToPath('/properties/foo~1bar')).toStrictEqual(['properties', 'foo/bar']);
      expect(jsonPointerToPath('/properties/foo~0bar')).toStrictEqual(['properties', 'foo~bar']);
    });

    it('should return an empty path for the root pointer', () => {
      expect(jsonPointerToPath('')).toStrictEqual([]);
      expect(jsonPointerToPath('/')).toStrictEqual([]);
    });
  });

  describe('#wordwrap', () => {
    it('should not touch a short string', () => {
      expect(wordWrap('This is a short sentence.')).toBe('This is a short sentence.');
    });

    it('should wrap a long string', () => {
      expect(
        wordWrap(
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nulla feugiat ante sed porta viverra. Sed sagittis urna odio, id tempus massa facilisis non. Fusce a elit ante. Sed non velit at sapien posuere semper',
        ),
      ).toBe(
        [
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nulla feugiat ante sed porta',
          'viverra. Sed sagittis urna odio, id tempus massa facilisis non. Fusce a elit ante. Sed',
          'non velit at sapien posuere semper',
        ].join('\n'),
      );
    });
  });
});
