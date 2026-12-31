// ─────────────────────────────────────────────────────────────────────
// The canonical LML Monarch language definition (primmel/editor#97).
//
// The legacy PRL mode lives in monaco-language.ts (`primmel`); this is
// the `.lml` mode: LML core keywords, the `primmel::` profile type
// namespace, foreign profile types (`selm::`, ...), `ref:(...)`
// references, strings, comments and numbers.
// ─────────────────────────────────────────────────────────────────────

import type { languages } from 'monaco-editor';

export const CANONICAL_LML_LANGUAGE_ID = 'primmel-lml';

export const canonicalLmlLanguageDefinition: languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.lml',

  keywords: [
    'lml', 'require', 'include', 'namespace', 'uri', 'prefix',
    'models', 'package', 'class', 'enum', 'data_type', 'primitive',
    'attribute', 'value', 'definition', 'values', 'cardinality',
    'pattern', 'default', 'type', 'instance', 'instances', 'boolean',
    'string', 'integer', 'real', 'date', 'datetime', 'time',
    'ref', 'reference', 'extends', 'mapping', 'map', 'map_element',
    'map_attribute', 'map_content', 'map_key', 'map_value', 'to',
    'import', 'view', 'show', 'hide', 'association', 'owner', 'member',
    'owner_type', 'member_type', 'string_format', 'format', 'abstract',
    'visibility', 'true', 'false', 'null',
  ],

  typeKeywords: ['String', 'Integer', 'Real', 'Boolean', 'Float', 'DateTime'],

  operators: ['=', '::', '.', ','],

  symbols: /[=><!~?:&|+\-*/^%]+/,

  tokenizer: {
    root: [
      [/\/\/.*$/, 'comment'],
      [/\/\*/, 'comment', '@blockComment'],
      [/"([^"\\]|\\.)*$/, 'string.invalid'],
      [/"/, 'string', '@stringDouble'],
      [/'([^'\\]|\\.)*$/, 'string.invalid'],
      [/'/, 'string', '@stringSingle'],
      // Profile type names: primmel::Requirement
      [/\bprimmel::[A-Za-z_]\w*/, 'type.profile'],
      // Foreign profile type names: selm::Document, selagraph::Section
      [/\b[A-Za-z_]\w*::[A-Za-z_]\w*/, 'type.foreign'],
      // Reference literal: ref:(Collection.id)
      [/\b(?:ref|reference):\(/, 'tag'],
      [/\b(?:lml|require|include)\b/, 'keyword.directive'],
      [/[{}[\]()]/, '@brackets'],
      [/[A-Za-z_]\w*/, {
        cases: {
          '@keywords': 'keyword',
          '@typeKeywords': 'type',
          '@default': 'identifier',
        },
      }],
      [/\d+(\.\d+)?/, 'number'],
      [/[;,.]/, 'delimiter'],
      [/[^\s{}[\]()"';,.#a-zA-Z_0-9]/, 'operator'],
    ],

    blockComment: [
      [/[^/*]+/, 'comment'],
      [/\*\//, 'comment', '@pop'],
      [/[/*]/, 'comment'],
    ],

    stringDouble: [
      [/[^\\"]+/, 'string'],
      [/\\./, 'string.escape'],
      [/"/, 'string', '@pop'],
    ],

    stringSingle: [
      [/[^\\']+/, 'string'],
      [/\\./, 'string.escape'],
      [/'/, 'string', '@pop'],
    ],
  },
};
