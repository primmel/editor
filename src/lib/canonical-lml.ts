// ─────────────────────────────────────────────────────────────────────
// The canonical LML profile language service (primmel/editor#97).
//
// Primmel is a canonical LML profile: LML core grammar unchanged, and
// Primmel-greater constructs are classes/instances in the `primmel`
// namespace (URI urn:primmel:vocab:, profile version 1.0). A document
// declares the namespace and `require "primmel/1.0"`.
//
// The editor's kernel (`@primmel/primmel` ^1.21.87) owns the legacy
// .prl grammar; the canonical LML kernel API is landing in
// primmel/primmel-ts#324–#327 (load/dump/fmt + profile model package).
// This module implements the editor-side contract now: a structural
// canonical LML parser (spans included), profile-aware diagnostics,
// completion, definition/reference navigation, canonical formatting
// that preserves foreign-profile data and comments, and legacy .prl
// migration hints. When the kernel exposes its canonical LML surface,
// this is the one seam to swap (see kernel-canonical.ts).
// ─────────────────────────────────────────────────────────────────────

import { KERNEL_CANONICAL_LML } from './kernel-canonical';

export const PRIMMEL_PROFILE = {
  name: 'primmel',
  version: '1.0',
  namespace: 'primmel',
  uri: 'urn:primmel:vocab:',
  evaluator: 'urn:primmel:evaluator:ocl',
  require: 'primmel/1.0',
} as const;

export const SELAGRAPH_PROFILE = {
  name: 'selm',
  version: '1.0',
  namespace: 'selm',
  uri: 'https://www.selagraph.org/ns/selm#',
  evaluator: 'urn:selagraph:evaluator:document',
  require: 'selm/1.0',
} as const;

export const FOREIGN_NAMESPACES: Readonly<Record<string, { uri: string; evaluator?: string }>> = {
  selm: { uri: SELAGRAPH_PROFILE.uri, evaluator: SELAGRAPH_PROFILE.evaluator },
  selagraph: { uri: SELAGRAPH_PROFILE.uri, evaluator: SELAGRAPH_PROFILE.evaluator },
};

// ── the profile class catalog (mirrors the primmel profile model) ──
export interface ProfileClassSpec {
  /** Class name inside the primmel namespace (e.g. Requirement). */
  name: string;
  /** Profile construct token used in manifests/capabilities. */
  construct: string;
  /** Attribute names the profile model declares. */
  attributes: readonly string[];
}

const BASE_EXPRESSION_ATTRS = [
  'id', 'context', 'stereotype', 'signature', 'body', 'inputs', 'output',
  'violation', 'source',
] as const;

export const PRIMMEL_PROFILE_CLASSES: readonly ProfileClassSpec[] = [
  { name: 'Profile', construct: 'profile', attributes: ['name', 'version', 'namespace', 'uri', 'evaluator', 'constructs'] },
  { name: 'Capability', construct: 'capability', attributes: ['name', 'version', 'constructs', 'evaluator', 'semantics_provider'] },
  { name: 'Package', construct: 'package', attributes: ['id', 'kind', 'title', 'version', 'editions', 'base_urn', 'uses', 'requires', 'provides', 'supersedes', 'validity', 'status', 'description', 'source_collection', 'default_spelling', 'profile'] },
  { name: 'Validity', construct: 'validity', attributes: ['from', 'to'] },
  { name: 'Subject', construct: 'subject', attributes: ['id', 'name', 'extends', 'is', 'has', 'does', 'provenance', 'design_parameters', 'designed_conditions', 'promises', 'attributes', 'dimensions', 'state', 'characteristics', 'environmental_context', 'behaviors', 'source'] },
  { name: 'AttributeDefinition', construct: 'attribute_definition', attributes: ['id', 'name', 'data_type', 'unit', 'kind', 'irdi', 'origin', 'definition'] },
  { name: 'Requirement', construct: 'requirement', attributes: ['id', 'name', 'statement', 'modality', 'binds_to', 'limit', 'refs', 'provenance', 'source'] },
  { name: 'Limit', construct: 'limit', attributes: ['expression', 'uses'] },
  { name: 'Expression', construct: 'expression', attributes: BASE_EXPRESSION_ATTRS },
  { name: 'Formula', construct: 'formula', attributes: [...BASE_EXPRESSION_ATTRS, 'display'] },
  { name: 'Constraint', construct: 'constraint', attributes: BASE_EXPRESSION_ATTRS },
  { name: 'ExpressionNode', construct: 'expression_node', attributes: ['kind', 'operator', 'name', 'value', 'source_text', 'left', 'right', 'args'] },
  { name: 'InputBinding', construct: 'input_binding', attributes: ['name', 'binding', 'from'] },
  { name: 'Output', construct: 'output', attributes: ['symbol', 'unit', 'quantity_kind'] },
  { name: 'QuantityValue', construct: 'quantity_value', attributes: ['value', 'unit', 'uncertainty', 'tolerance', 'kind'] },
  { name: 'Symbol', construct: 'symbol', attributes: ['id', 'kind', 'unit', 'quantity_kind'] },
  { name: 'Calculation', construct: 'calculation', attributes: ['id', 'expression', 'inputs'] },
  { name: 'Ref', construct: 'ref', attributes: ['predicate', 'target', 'note'] },
  { name: 'Document', construct: 'document', attributes: ['id', 'urn', 'extract_of', 'fragments'] },
  { name: 'Fragment', construct: 'fragment', attributes: ['id', 'document', 'kind', 'normative', 'title', 'sentences'] },
  { name: 'Sentence', construct: 'sentence', attributes: ['id', 'text'] },
  { name: 'Map', construct: 'map', attributes: ['id', 'kind', 'pairs'] },
  { name: 'MapPair', construct: 'map_pair', attributes: ['from', 'to', 'description', 'justification', 'coverage'] },
  { name: 'Text', construct: 'text', attributes: ['target', 'spellings'] },
  { name: 'Spelling', construct: 'spelling', attributes: ['code', 'value', 'via'] },
  { name: 'Term', construct: 'term', attributes: ['id', 'designation', 'definition', 'source'] },
  { name: 'Process', construct: 'process', attributes: ['id', 'name', 'signature', 'state', 'executor', 'preconditions', 'activity_kind', 'registers', 'flow', 'segregation', 'source'] },
  { name: 'Form', construct: 'form', attributes: ['id', 'name', 'fields'] },
  { name: 'Verdict', construct: 'verdict', attributes: ['id', 'requirement', 'outcome', 'expression'] },
  { name: 'EvidenceRecord', construct: 'evidence_record', attributes: ['id', 'registry', 'subject', 'value'] },
  { name: 'TestRun', construct: 'test_run', attributes: ['id', 'test', 'subject', 'outcome'] },
  { name: 'Passport', construct: 'passport', attributes: ['id', 'identifier', 'public', 'authority'] },
  { name: 'Endpoint', construct: 'endpoint', attributes: ['id', 'profile', 'operations', 'access_public', 'access_registered', 'access_authority'] },
  { name: 'Operation', construct: 'operation', attributes: ['id', 'kind', 'serves', 'does'] },
  { name: 'ServeBinding', construct: 'serve_binding', attributes: ['aspect', 'operation', 'fresh_within'] },
  { name: 'Monitor', construct: 'monitor', attributes: ['id', 'target', 'triggers', 'evaluate', 'emit', 'escalate'] },
  { name: 'Check', construct: 'check', attributes: ['id', 'schema', 'link', 'invariants', 'coverage', 'text_coverage'] },
  { name: 'AllowlistEntry', construct: 'allowlist_entry', attributes: ['rule', 'match', 'reason', 'audit_ref'] },
  { name: 'Projection', construct: 'projection', attributes: ['id', 'of', 'carry', 'drop', 'vocabulary', 'gate', 'note'] },
  { name: 'DiscrepancyRecord', construct: 'discrepancy_record', attributes: ['id', 'status', 'summary', 'sources', 'resolution', 'rationale'] },
  { name: 'Instance', construct: 'instance', attributes: ['id', 'of', 'attributes'] },
  { name: 'Variable', construct: 'variable', attributes: ['id', 'notation', 'unit', 'kind', 'source', 'body', 'calculation'] },
  { name: 'Table', construct: 'table', attributes: ['id', 'columns', 'rows'] },
  { name: 'Reconstruction', construct: 'reconstruction', attributes: ['document', 'of', 'order', 'checks'] },
  { name: 'Diff', construct: 'diff', attributes: ['from', 'to', 'added', 'removed', 'changed', 'moved', 'clause_drift', 'mappings'] },
  { name: 'Edition', construct: 'edition', attributes: ['id', 'of', 'pin', 'diff', 'supersedes', 'validity_from'] },
  { name: 'Component', construct: 'component', attributes: ['id', 'product', 'endpoint', 'serial', 'certificate'] },
  { name: 'Composition', construct: 'composition', attributes: ['id', 'revision', 'components', 'decomposition'] },
  { name: 'ModuleBinding', construct: 'module_binding', attributes: ['id', 'module', 'forms'] },
];

const CLASS_BY_NAME = new Map(PRIMMEL_PROFILE_CLASSES.map(c => [c.name, c]));

export function profileClass(name: string): ProfileClassSpec | undefined {
  return CLASS_BY_NAME.get(name);
}

// ── source spans ────────────────────────────────────────────────────
export interface SourceSpan {
  /** 0-based offsets, end exclusive. */
  start: number;
  end: number;
  /** 1-based positions for Monaco and diagnostics. */
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
}

export interface LmlDiagnostic {
  code: string;
  message: string;
  severity: 'error' | 'warning' | 'info';
  span: SourceSpan;
  hint?: string;
}

// ── tokens ──────────────────────────────────────────────────────────
type TokenKind = 'ident' | 'string' | 'number' | 'punct' | 'comment' | 'newline';

interface Token {
  kind: TokenKind;
  value: string;
  raw: string;
  start: number;
  end: number;
  line: number;
  column: number;
  quote?: '"' | "'";
}

function decodeString(raw: string, quote: '"' | "'"): string {
  let out = '';
  for (let i = 1; i < raw.length - 1; i++) {
    const c = raw[i];
    if (c === '\\' && i + 1 < raw.length - 1) {
      const n = raw[i + 1];
      if (n === quote || n === '\\') { out += n; i++; continue; }
    }
    out += c;
  }
  return out;
}

function tokenize(text: string): { tokens: Token[]; errors: { message: string; start: number; line: number; column: number }[] } {
  const tokens: Token[] = [];
  const errors: { message: string; start: number; line: number; column: number }[] = [];
  let i = 0;
  let line = 1;
  let column = 1;
  const advance = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (text[i] === '\n') { line++; column = 1; } else column++;
      i++;
    }
  };
  while (i < text.length) {
    const c = text[i] as string;
    const start = i;
    const startLine = line;
    const startColumn = column;
    if (c === '\n') {
      tokens.push({ kind: 'newline', value: '\n', raw: '\n', start, end: i + 1, line: startLine, column: startColumn });
      advance();
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') { advance(); continue; }
    if (c === '/' && text[i + 1] === '/') {
      let j = i + 2;
      while (j < text.length && text[j] !== '\n') j++;
      const raw = text.slice(start, j);
      tokens.push({ kind: 'comment', value: raw, raw, start, end: j, line: startLine, column: startColumn });
      advance(j - i);
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      if (close === -1) {
        errors.push({ message: 'unterminated block comment', start, line: startLine, column: startColumn });
        const raw = text.slice(start);
        tokens.push({ kind: 'comment', value: raw, raw, start, end: text.length, line: startLine, column: startColumn });
        advance(text.length - i);
        continue;
      }
      const end = close + 2;
      const raw = text.slice(start, end);
      tokens.push({ kind: 'comment', value: raw, raw, start, end, line: startLine, column: startColumn });
      advance(end - i);
      continue;
    }
    if (c === '"' || c === "'") {
      const quote = c;
      let j = i + 1;
      let closed = false;
      while (j < text.length) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === quote) { j++; closed = true; break; }
        j++;
      }
      if (!closed) {
        errors.push({ message: 'unterminated string literal', start, line: startLine, column: startColumn });
      }
      const raw = text.slice(start, Math.min(j, text.length));
      tokens.push({
        kind: 'string',
        value: closed ? decodeString(raw, quote) : raw.slice(1),
        raw,
        start,
        end: Math.min(j, text.length),
        line: startLine,
        column: startColumn,
        quote,
      });
      advance(Math.min(j, text.length) - i);
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < text.length) {
        const ch = text[j] as string;
        if (/[A-Za-z0-9_-]/.test(ch)) { j++; continue; }
        if (ch === ':' && text[j + 1] === ':') { j += 2; continue; }
        break;
      }
      const raw = text.slice(start, j);
      tokens.push({ kind: 'ident', value: raw, raw, start, end: j, line: startLine, column: startColumn });
      advance(j - i);
      continue;
    }
    if (/[0-9]/.test(c) || (c === '-' && /[0-9]/.test(text[i + 1] ?? ''))) {
      let j = i + 1;
      while (j < text.length && /[0-9.]/.test(text[j] as string)) j++;
      const raw = text.slice(start, j);
      tokens.push({ kind: 'number', value: raw, raw, start, end: j, line: startLine, column: startColumn });
      advance(j - i);
      continue;
    }
    tokens.push({ kind: 'punct', value: c, raw: c, start, end: i + 1, line: startLine, column: startColumn });
    advance();
  }
  return { tokens, errors };
}

// ── document model ──────────────────────────────────────────────────
export type LmlValue =
  | { kind: 'string'; value: string; raw: string; span: SourceSpan }
  | { kind: 'bare'; value: string; raw: string; span: SourceSpan }
  | { kind: 'number'; value: string; raw: string; span: SourceSpan }
  | { kind: 'boolean'; value: boolean; raw: string; span: SourceSpan }
  | { kind: 'null'; raw: string; span: SourceSpan }
  | { kind: 'reference'; collection: string; id: string; raw: string; span: SourceSpan }
  | { kind: 'list'; items: LmlValue[]; raw: string; span: SourceSpan }
  | { kind: 'map'; entries: { key: string; value: LmlValue }[]; raw: string; span: SourceSpan }
  | { kind: 'raw'; raw: string; span: SourceSpan };

export interface LmlAttribute {
  name: string;
  value: LmlValue;
  raw: string;
  span: SourceSpan;
}

export type InstanceKind = 'profile' | 'profile-unknown' | 'foreign' | 'standard';

export interface LmlInstance {
  kind: InstanceKind;
  /** The authored type name, e.g. primmel::Requirement or CeramicTile. */
  typeName: string;
  /** Namespace prefix when the type is qualified (primmel, selm, ...). */
  namespace?: string;
  className: string;
  /** Instance name (the quoted id in `instance "id" Type`). */
  id: string;
  /** Enclosing `instances <Name>` collection, when any. */
  collection?: string;
  attributes: LmlAttribute[];
  /** True when the instance is a foreign-profile declaration. */
  foreignProfile?: string;
  span: SourceSpan;
  bodyStart: number;
  bodyEnd: number;
}

export interface LmlReference {
  collection: string;
  id: string;
  span: SourceSpan;
  owner?: LmlInstance;
}

export interface LmlNamespace {
  name: string;
  uri?: string;
  prefix?: string;
  span: SourceSpan;
  foreign: boolean;
}

export interface LmlRequire {
  value: string;
  span: SourceSpan;
}

export interface TopLevelItem {
  kind: 'prologue' | 'require' | 'namespace' | 'include' | 'instance' | 'instances' | 'declaration' | 'other';
  span: SourceSpan;
  /** Index into the corresponding parsed collection when applicable. */
  index?: number;
}

export interface LmlDocument {
  text: string;
  hasPrologue: boolean;
  prologue?: string;
  requires: LmlRequire[];
  namespaces: LmlNamespace[];
  includes: string[];
  instances: LmlInstance[];
  references: LmlReference[];
  declarations: { kind: string; name: string; span: SourceSpan }[];
  comments: { raw: string; span: SourceSpan }[];
  topLevel: TopLevelItem[];
  errors: { code: string; message: string; span: SourceSpan }[];
}

export function offsetToPosition(text: string, offset: number): { line: number; column: number } {
  const end = Math.max(0, Math.min(offset, text.length));
  let line = 1;
  let column = 1;
  for (let i = 0; i < end; i++) {
    if (text[i] === '\n') { line++; column = 1; } else column++;
  }
  return { line, column };
}

export function positionToOffset(text: string, line: number, column: number): number {
  let l = 1;
  let i = 0;
  while (l < line && i < text.length) {
    if (text[i] === '\n') l++;
    i++;
  }
  return Math.min(text.length, i + Math.max(0, column - 1));
}

function spanFor(text: string, start: number, end: number): SourceSpan {
  const a = offsetToPosition(text, start);
  const b = offsetToPosition(text, end);
  return { start, end, line: a.line, column: a.column, endLine: b.line, endColumn: b.column };
}

export function splitTypeName(typeName: string): { namespace?: string; className: string } {
  const idx = typeName.indexOf('::');
  if (idx === -1) return { className: typeName };
  return { namespace: typeName.slice(0, idx), className: typeName.slice(idx + 2) };
}

function isForeignPrefix(docNamespaces: LmlNamespace[], prefix: string | undefined): { foreign: boolean; declared: LmlNamespace | undefined; known: { uri: string; evaluator?: string } | undefined } {
  if (!prefix) return { foreign: false, declared: undefined, known: undefined };
  const declared = docNamespaces.find(n => n.name === prefix || n.prefix === prefix);
  const known = FOREIGN_NAMESPACES[prefix];
  const uri = declared?.uri ?? known?.uri;
  const foreign = prefix !== PRIMMEL_PROFILE.namespace && !(uri === PRIMMEL_PROFILE.uri);
  return { foreign, declared, known: known ?? (uri ? { uri } : undefined) };
}

export function parseCanonicalLml(text: string): LmlDocument {
  const { tokens, errors: scanErrors } = tokenize(text);
  const doc: LmlDocument = {
    text,
    hasPrologue: false,
    requires: [],
    namespaces: [],
    includes: [],
    instances: [],
    references: [],
    declarations: [],
    comments: [],
    topLevel: [],
    errors: [],
  };
  for (const e of scanErrors) {
    doc.errors.push({ code: 'E-LML-SYNTAX', message: e.message, span: spanFor(text, e.start, e.start + 1) });
  }
  for (const t of tokens) {
    if (t.kind === 'comment') doc.comments.push({ raw: t.raw, span: spanFor(text, t.start, t.end) });
  }

  // Significant-token cursor (comments and newlines skipped for structure).
  const sig: Token[] = tokens.filter(t => t.kind !== 'comment' && t.kind !== 'newline');
  let pos = 0;
  const peek = (offset = 0): Token | undefined => sig[pos + offset];
  const next = (): Token | undefined => sig[pos++];
  const isIdent = (t: Token | undefined, v?: string): boolean =>
    t?.kind === 'ident' && (v === undefined || t.value === v);
  const isPunct = (t: Token | undefined, v: string): boolean => t?.kind === 'punct' && t.value === v;

  const fail = (code: string, message: string, at: Token | undefined, hint?: string, severitySpan?: SourceSpan): void => {
    const t = at ?? sig[sig.length - 1];
    const start = t?.start ?? 0;
    doc.errors.push({
      code,
      message,
      span: severitySpan ?? spanFor(text, start, t?.end ?? start + 1),
      ...(hint ? { hint } : {}),
    });
  };

  // skip a balanced brace block starting at the current `{` token.
  const skipBraceBlock = (): { start: number; end: number } => {
    const open = peek();
    let depth = 0;
    let startOffset = open?.start ?? 0;
    let endOffset = open?.end ?? 0;
    while (pos < sig.length) {
      const t = next();
      if (!t) break;
      if (t.kind === 'punct' && t.value === '{') {
        if (depth === 0) startOffset = t.start;
        depth++;
      } else if (t.kind === 'punct' && t.value === '}') {
        depth--;
        if (depth === 0) { endOffset = t.end; return { start: startOffset, end: endOffset }; }
      } else {
        endOffset = t.end;
      }
    }
    fail('E-LML-SYNTAX', 'unclosed brace block', open);
    return { start: startOffset, end: endOffset };
  };

  const parseReferenceAt = (): { collection: string; id: string; start: number; end: number } | undefined => {
    const refTok = peek();
    if (!isIdent(refTok)) return undefined;
    const name = refTok?.value;
    if (name !== 'ref' && name !== 'reference') return undefined;
    if (!isPunct(peek(1), ':') || !isPunct(peek(2), '(')) return undefined;
    const start = refTok!.start;
    pos += 3;
    const first = peek();
    if (!first || (first.kind !== 'ident' && first.kind !== 'string')) return undefined;
    pos++;
    let collection = first.kind === 'string' ? first.value : first.value;
    let id = '';
    if (isPunct(peek(), '.') || isPunct(peek(), ':')) {
      pos++;
      const second = peek();
      if (second && (second.kind === 'ident' || second.kind === 'string')) {
        id = second.kind === 'string' ? second.value : second.value;
        pos++;
      }
    } else {
      id = collection;
      collection = '';
    }
    // Additional dotted segments belong to the id (collections may nest).
    while (isPunct(peek(), '.') || isPunct(peek(), ':')) {
      pos++;
      const seg = peek();
      if (seg && (seg.kind === 'ident' || seg.kind === 'string')) { id = id ? `${id}.${seg.value}` : seg.value; pos++; }
    }
    let end = peek(-1)?.end ?? start;
    if (!isPunct(peek(), ')')) {
      fail('E-LML-SYNTAX', 'unclosed reference (expected `)`)', refTok);
    } else {
      const close = next();
      end = close?.end ?? end;
    }
    return { collection, id, start, end };
  };

  const parseValue = (depth = 0): LmlValue => {
    const t = peek();
    const start = t?.start ?? 0;
    if (!t) return { kind: 'raw', raw: '', span: spanFor(text, start, start) };
    if (t.kind === 'string') {
      pos++;
      return { kind: 'string', value: t.value, raw: t.raw, span: spanFor(text, t.start, t.end) };
    }
    if (t.kind === 'number') {
      pos++;
      return { kind: 'number', value: t.value, raw: t.raw, span: spanFor(text, t.start, t.end) };
    }
    if (isPunct(t, '[')) {
      pos++;
      const items: LmlValue[] = [];
      while (pos < sig.length) {
        const cur = peek();
        if (!cur) break;
        if (isPunct(cur, ']')) { const close = next()!; return { kind: 'list', items, raw: text.slice(t.start, close.end), span: spanFor(text, t.start, close.end) }; }
        if (isPunct(cur, ',')) { pos++; continue; }
        const before = pos;
        items.push(parseValue(depth + 1));
        if (pos === before) pos++;
      }
      fail('E-LML-SYNTAX', 'unclosed list (expected `]`)', t);
      return { kind: 'list', items, raw: text.slice(t.start, sig[sig.length - 1]?.end ?? t.end), span: spanFor(text, t.start, sig[sig.length - 1]?.end ?? t.end) };
    }
    if (isPunct(t, '{')) {
      pos++;
      const entries: { key: string; value: LmlValue }[] = [];
      while (pos < sig.length) {
        const cur = peek();
        if (!cur) break;
        if (isPunct(cur, '}')) { const close = next()!; return { kind: 'map', entries, raw: text.slice(t.start, close.end), span: spanFor(text, t.start, close.end) }; }
        if (isPunct(cur, ',')) { pos++; continue; }
        if (cur.kind !== 'ident' && cur.kind !== 'string') { pos++; continue; }
        const key = next()!.value;
        if (isPunct(peek(), '=') || isPunct(peek(), ':')) pos++;
        const value = parseValue(depth + 1);
        entries.push({ key, value });
      }
      fail('E-LML-SYNTAX', 'unclosed map (expected `}`)', t);
      return { kind: 'map', entries, raw: text.slice(t.start, sig[sig.length - 1]?.end ?? t.end), span: spanFor(text, t.start, sig[sig.length - 1]?.end ?? t.end) };
    }
    const ref = parseReferenceAt();
    if (ref) {
      return { kind: 'reference', collection: ref.collection, id: ref.id, raw: text.slice(ref.start, ref.end), span: spanFor(text, ref.start, ref.end) };
    }
    if (t.kind === 'ident') {
      pos++;
      if (t.value === 'true' || t.value === 'false') {
        return { kind: 'boolean', value: t.value === 'true', raw: t.raw, span: spanFor(text, t.start, t.end) };
      }
      if (t.value === 'null') return { kind: 'null', raw: t.raw, span: spanFor(text, t.start, t.end) };
      // Bare identifiers include possibly-dotted/hyphenated paths.
      let raw = t.raw;
      let end = t.end;
      while ((isPunct(peek(), '.') || isPunct(peek(), '-') || isPunct(peek(), '/')) && peek(1)) {
        const sep = next()!;
        const seg = next()!;
        raw += sep.raw + seg.raw;
        end = seg.end;
      }
      return { kind: 'bare', value: raw, raw, span: spanFor(text, t.start, end) };
    }
    // fallback: consume one token as raw
    pos++;
    return { kind: 'raw', raw: t.raw, span: spanFor(text, t.start, t.end) };
  };

  const parseBodyAttributes = (): LmlAttribute[] => {
    const attrs: LmlAttribute[] = [];
    while (pos < sig.length) {
      const t = peek();
      if (!t) break;
      if (isPunct(t, '}')) { pos++; break; }
      if (isPunct(t, ',')) { pos++; continue; }
      if (t.kind !== 'ident' && t.kind !== 'string') { pos++; continue; }
      const keyTok = next()!;
      const key = keyTok.value;
      let value: LmlValue;
      if (isPunct(peek(), '=') || isPunct(peek(), ':')) {
        pos++;
        value = parseValue();
      } else if (isPunct(peek(), '{')) {
        // A grouping block inside an instance body: preserve raw.
        const blk = skipBraceBlock();
        value = { kind: 'raw', raw: text.slice(blk.start, blk.end), span: spanFor(text, blk.start, blk.end) };
      } else if (peek() && peek()!.line === keyTok.line) {
        value = parseValue();
      } else {
        value = { kind: 'raw', raw: '', span: spanFor(text, keyTok.end, keyTok.end) };
      }
      const end = value.span.end;
      attrs.push({
        name: key,
        value,
        raw: text.slice(keyTok.start, end),
        span: spanFor(text, keyTok.start, end),
      });
    }
    return attrs;
  };

  const makeInstance = (
    typeName: string,
    id: string,
    collection: string | undefined,
    headerStart: number,
    bodyStart: number,
    bodyEnd: number,
    endOffset: number,
    attributes: LmlAttribute[],
  ): LmlInstance => {
    const { namespace, className } = splitTypeName(typeName);
    const { foreign, known } = isForeignPrefix(doc.namespaces, namespace);
    let kind: InstanceKind;
    if (namespace === PRIMMEL_PROFILE.namespace) {
      kind = profileClass(className) ? 'profile' : 'profile-unknown';
    } else if (namespace && (foreign || !known)) {
      kind = 'foreign';
    } else if (namespace) {
      kind = 'foreign';
    } else {
      kind = 'standard';
    }
    const inst: LmlInstance = {
      kind,
      typeName,
      ...(namespace ? { namespace } : {}),
      className,
      id,
      ...(collection ? { collection } : {}),
      attributes,
      ...(kind === 'foreign' ? { foreignProfile: namespace ?? 'unknown' } : {}),
      span: spanFor(text, headerStart, endOffset),
      bodyStart,
      bodyEnd,
    };
    return inst;
  };

  const collectReferences = (inst: LmlInstance, value: LmlValue): void => {
    if (value.kind === 'reference') {
      doc.references.push({ collection: value.collection, id: value.id, span: value.span, owner: inst });
    } else if (value.kind === 'list') {
      for (const item of value.items) collectReferences(inst, item);
    } else if (value.kind === 'map') {
      for (const e of value.entries) collectReferences(inst, e.value);
    }
  };

  const parseInstanceNamed = (collection?: string): LmlInstance | undefined => {
    const startTok = next(); // 'instance'
    if (!startTok) return undefined;
    let id = '';
    let typeName = '';
    const t = peek();
    if (t?.kind === 'string') {
      id = next()!.value;
      const typeTok = peek();
      if (typeTok && typeTok.kind === 'ident' && !isPunct(typeTok, '{')) typeName = next()!.value;
    } else if (t?.kind === 'ident') {
      typeName = next()!.value;
    }
    if (typeName === '' && isPunct(peek(), '{')) {
      // `instance Type { ... }` without an id: name from the type.
      id = splitTypeName(typeName).className.toLowerCase();
    }
    if (!isPunct(peek(), '{')) {
      return undefined;
    }
    const open = next()!;
    const attrs = parseBodyAttributes();
    const closeTok = sig[pos - 1];
    const endOffset = closeTok && closeTok.start >= open.start ? closeTok.end : open.end;
    const inst = makeInstance(typeName, id, collection, startTok.start, open.end, closeTok?.start ?? open.end, endOffset, attrs);
    doc.instances.push(inst);
    for (const a of attrs) collectReferences(inst, a.value);
    return inst;
  };

  const parseInstancesCollection = (): LmlInstance[] => {
    const startTok = next(); // 'instances'
    if (!startTok) return [];
    let collection = '';
    const nameTok = peek();
    if (nameTok && (nameTok.kind === 'ident' || nameTok.kind === 'string')) {
      collection = next()!.value;
    }
    if (!isPunct(peek(), '{')) return [];
    const open = next()!;
    const created: LmlInstance[] = [];
    while (pos < sig.length) {
      const t = peek();
      if (!t) break;
      if (isPunct(t, '}')) { pos++; break; }
      if (isPunct(t, ',')) { pos++; continue; }
      if (isIdent(t, 'instance')) {
        const inst = parseInstanceNamed(collection);
        if (inst) created.push(inst);
        continue;
      }
      if (t.kind === 'ident') {
        // class_instance: `Type "id" [extends "parent"] { ... }`
        const typeTok = next()!;
        const idTok = peek();
        if (idTok?.kind === 'string') {
          const id = next()!.value;
          if (isIdent(peek(), 'extends')) { pos++; if (peek()?.kind === 'string') pos++; }
          if (isPunct(peek(), '{')) {
            const bodyOpen = next()!;
            const attrs = parseBodyAttributes();
            const closeTok = sig[pos - 1];
            const endOffset = closeTok && closeTok.start >= bodyOpen.start ? closeTok.end : bodyOpen.end;
            const inst = makeInstance(typeTok.value, id, collection, typeTok.start, bodyOpen.end, closeTok?.start ?? bodyOpen.end, endOffset, attrs);
            doc.instances.push(inst);
            for (const a of attrs) collectReferences(inst, a.value);
            created.push(inst);
            continue;
          }
        }
        // Unknown content: skip a block if present.
        if (isPunct(peek(), '{')) skipBraceBlock();
        continue;
      }
      pos++;
    }
    void open;
    return created;
  };

  let lastItemIndex = 0;
  while (pos < sig.length) {
    const t = peek();
    if (!t) break;
    const itemStart = t.start;
    if (isPunct(t, '}')) { pos++; continue; }
    if (isIdent(t, 'lml') && peek(1)?.kind === 'string') {
      pos++;
      const v = next()!;
      doc.hasPrologue = true;
      doc.prologue = v.value;
      doc.topLevel.push({ kind: 'prologue', span: spanFor(text, itemStart, v.end) });
      continue;
    }
    if (isIdent(t, 'require') && peek(1)?.kind === 'string') {
      pos++;
      const v = next()!;
      const idx = doc.requires.length;
      doc.requires.push({ value: v.value, span: spanFor(text, itemStart, v.end) });
      doc.topLevel.push({ kind: 'require', span: spanFor(text, itemStart, v.end), index: idx });
      continue;
    }
    if (isIdent(t, 'include') && peek(1)?.kind === 'string') {
      pos++;
      const v = next()!;
      doc.includes.push(v.value);
      doc.topLevel.push({ kind: 'include', span: spanFor(text, itemStart, v.end) });
      continue;
    }
    if (isIdent(t, 'namespace')) {
      pos++;
      const nameTok = peek();
      if (nameTok?.kind === 'string') {
        // namespace "uri" prefix "p" (inline form inside a class/mapping)
        const uriTok = next()!;
        let prefix: string | undefined;
        if (isIdent(peek(), 'prefix') && peek(1)?.kind === 'string') { pos++; prefix = next()!.value; }
        const end = sig[pos - 1]?.end ?? uriTok.end;
        const ns: LmlNamespace = {
          name: prefix ?? uriTok.value,
          uri: uriTok.value,
          ...(prefix ? { prefix } : {}),
          span: spanFor(text, itemStart, end),
          foreign: false,
        };
        doc.namespaces.push(ns);
        doc.topLevel.push({ kind: 'namespace', span: ns.span, index: doc.namespaces.length - 1 });
        continue;
      }
      const nsName = nameTok && nameTok.kind === 'ident' ? next()!.value : '';
      let uri: string | undefined;
      let prefix: string | undefined;
      let end = nsName ? (sig[pos - 1]?.end ?? itemStart) : itemStart;
      if (isPunct(peek(), '{')) {
        pos++;
        while (pos < sig.length) {
          const inner = peek();
          if (!inner) break;
          if (isPunct(inner, '}')) { const close = next()!; end = close.end; break; }
          if (isIdent(inner, 'uri') && peek(1)) {
            pos++;
            const v = next()!;
            uri = v.value;
            end = v.end;
            continue;
          }
          if (isIdent(inner, 'prefix') && peek(1)) {
            pos++;
            const v = next()!;
            prefix = v.value;
            end = v.end;
            continue;
          }
          pos++;
        }
      }
      const foreign = nsName !== PRIMMEL_PROFILE.namespace && (uri !== PRIMMEL_PROFILE.uri);
      const ns: LmlNamespace = {
        name: nsName,
        ...(uri ? { uri } : {}),
        ...(prefix ? { prefix } : {}),
        span: spanFor(text, itemStart, end),
        foreign,
      };
      doc.namespaces.push(ns);
      doc.topLevel.push({ kind: 'namespace', span: ns.span, index: doc.namespaces.length - 1 });
      continue;
    }
    if (isIdent(t, 'instance')) {
      const before = doc.instances.length;
      parseInstanceNamed();
      if (doc.instances.length > before) {
        const inst = doc.instances[doc.instances.length - 1] as LmlInstance;
        doc.topLevel.push({ kind: 'instance', span: inst.span, index: doc.instances.length - 1 });
      } else {
        pos++;
      }
      continue;
    }
    if (isIdent(t, 'instances')) {
      const before = doc.instances.length;
      const created = parseInstancesCollection();
      const end = created.length ? created[created.length - 1]!.span.end : itemStart + t.raw.length;
      doc.topLevel.push({ kind: 'instances', span: spanFor(text, itemStart, end), index: before });
      continue;
    }
    if (isIdent(t, 'models') || isIdent(t, 'package') || isIdent(t, 'view') || isIdent(t, 'diagram')) {
      const kind = next()!.value;
      const nameTok = peek();
      let name = '';
      if (nameTok && nameTok.kind === 'ident') { name = next()!.value; }
      let end = itemStart + 16;
      if (isPunct(peek(), '{')) {
        const blk = skipBraceBlock();
        end = blk.end;
      }
      doc.declarations.push({ kind, name, span: spanFor(text, itemStart, end) });
      doc.topLevel.push({ kind: 'declaration', span: spanFor(text, itemStart, end) });
      continue;
    }
    if (isIdent(t, 'class') || isIdent(t, 'enum') || isIdent(t, 'data_type') || isIdent(t, 'primitive')) {
      const kind = next()!.value;
      const nameTok = peek();
      let name = '';
      if (nameTok && (nameTok.kind === 'ident' || nameTok.kind === 'string')) { name = next()!.value; }
      let end = sig[pos - 1]?.end ?? itemStart;
      if (isPunct(peek(), '{')) {
        const blk = skipBraceBlock();
        end = blk.end;
      }
      doc.declarations.push({ kind, name, span: spanFor(text, itemStart, end) });
      doc.topLevel.push({ kind: 'declaration', span: spanFor(text, itemStart, end) });
      continue;
    }
    // Skip unknown top-level tokens (preserve them as best-effort: the
    // parser records their span so formatting keeps foreign constructs).
    pos++;
    const nextTok = peek();
    if (isPunct(nextTok, '{')) {
      const blk = skipBraceBlock();
      doc.topLevel.push({ kind: 'other', span: spanFor(text, itemStart, blk.end) });
    } else {
      lastItemIndex++;
      doc.topLevel.push({ kind: 'other', span: spanFor(text, itemStart, t.end) });
    }
  }
  void lastItemIndex;
  // Sort top-level items by offset (they are authored in order already,
  // but unknown tokens can interleave).
  doc.topLevel.sort((a, b) => a.span.start - b.span.start);
  return doc;
}

/** Public alias with the editor-friendly name. */
export function parseLml(text: string): LmlDocument {
  return parseCanonicalLml(text);
}

// ── document kind detection ─────────────────────────────────────────
export type DocumentKind = 'canonical-lml' | 'legacy-prl' | 'empty' | 'unknown';

export function isCanonicalLmlText(text: string): boolean {
  if (/^\s*lml\s+"1\.0"/m.test(text)) return true;
  if (/^\s*require\s+"primmel\/1\.0"/m.test(text)) return true;
  if (/\b(?:instance\s+"[^"]*"\s+)?primmel::[A-Za-z_]\w*\s*\{/.test(text)) return true;
  if (/^\s*namespace\s+primmel\s*\{/m.test(text)) return true;
  return false;
}

export function detectDocumentKind(text: string): DocumentKind {
  if (text.trim() === '') return 'empty';
  if (isCanonicalLmlText(text)) return 'canonical-lml';
  if (legacyHints(text).length > 0) return 'legacy-prl';
  return 'unknown';
}

// ── legacy .prl migration hints ─────────────────────────────────────
export interface LegacyHint {
  line: number;
  column: number;
  construct: string;
  canonical: string;
  hint: string;
}

const SNAKE = (s: string): string =>
  s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'item';

type HintRule = {
  re: RegExp;
  construct: string;
  canonical: (m: RegExpExecArray) => string;
  hint: string;
};

const LEGACY_HINT_RULES: readonly HintRule[] = [
  { re: /^\s*subject\s+([A-Za-z_][\w-]*)\s*\{/, construct: 'subject', canonical: m => `instance "${SNAKE(m[1] ?? 'subject')}" primmel::Subject {`, hint: 'Wrap the subject as a primmel::Subject instance in a canonical LML document with lml "1.0", require "primmel/1.0" and the primmel namespace.' },
  { re: /^\s*requirement\s+(\/\S+)\s*\{/, construct: 'requirement', canonical: m => `instance "${SNAKE((m[1] ?? '/req').split('/').pop() ?? 'req')}" primmel::Requirement { id = "${m[1] ?? ''}" ... }`, hint: 'Wrap the requirement as a primmel::Requirement instance; keep the path in the id attribute and arrays for binds_to/source.' },
  { re: /^\s*process\s+([A-Za-z_][\w-]*)\s*\{/, construct: 'process', canonical: m => `instance "${SNAKE(m[1] ?? 'process')}" primmel::Process { id = "${m[1] ?? ''}" ... }`, hint: 'Wrap the process as a primmel::Process instance (chapter 19).' },
  { re: /^\s*package\s*\{/, construct: 'package', canonical: () => 'instance "<id>" primmel::Package { ... }', hint: 'The package manifest package.primmel is a canonical LML primmel::Package instance; add lml "1.0", require "primmel/1.0" and the primmel namespace.' },
  { re: /^\s*map_profile\s+([A-Za-z_][\w-]*)\s*\{/, construct: 'map_profile', canonical: m => `instance "${SNAKE(m[1] ?? 'map')}" primmel::Map { id = "${m[1] ?? ''}" pairs = [ref:(MapPairs....)] }`, hint: 'A map is a primmel::Map instance with primmel::MapPair instances (canonical LML maps/*.lml; legacy .prm maps migrate).' },
  { re: /^\s*data_class\s+([A-Za-z_][\w-]*)\s*\{/, construct: 'data_class', canonical: m => `class ${m[1] ?? 'DataClass'} { attribute ... }`, hint: 'LML-native data constructs stay canonical LML: use a standard LML class with attribute declarations.' },
  { re: /^\s*class\s+([A-Za-z_][\w-]*)#data\b/, construct: 'class#data', canonical: m => `class ${m[1] ?? 'Class'} { attribute ... }`, hint: 'Use the LML class declaration form (class Name { attribute name, Type }).' },
  { re: /^\s*derive\s+([A-Za-z_][\w-]*)\s+on\s+([A-Za-z_][\w-]*)/, construct: 'derive', canonical: m => `instance "${SNAKE(m[1] ?? 'derive')}" primmel::Formula { context = "${m[2] ?? ''}" stereotype = "derive" ... }`, hint: 'A derive statement is a primmel::Formula instance with structured inputs, output and body.' },
  { re: /^\s*inv\s+([A-Za-z_][\w-]*)\s+on\s+([A-Za-z_][\w-]*)/, construct: 'inv', canonical: m => `instance "${SNAKE(m[1] ?? 'inv')}" primmel::Constraint { context = "${m[2] ?? ''}" stereotype = "inv" ... }`, hint: 'An inv statement is a primmel::Constraint instance; the violation text is its violation attribute.' },
  { re: /^\s*document\s+(\S+)\s*\{/, construct: 'document', canonical: m => `instance "${SNAKE(m[1] ?? 'document')}" primmel::Document { ... }`, hint: 'A fragment document is a canonical LML document in fragments/*.lml with primmel::Document, primmel::Fragment and primmel::Sentence instances.' },
  { re: /^\s*ref\s+([A-Za-z_][\w-]*)\s+"/, construct: 'ref', canonical: m => `instance "${SNAKE(m[1] ?? 'ref')}" primmel::Ref { predicate = "${m[1] ?? ''}" target = "..." }`, hint: 'A ref is a primmel::Ref instance with predicate, target and optional note.' },
  { re: /^\s*variable\s+([A-Za-z_][\w-]*)/, construct: 'variable', canonical: m => `instance "${SNAKE(m[1] ?? 'variable')}" primmel::Variable { ... }`, hint: 'Represent the variable as a primmel::Variable profile instance.' },
  { re: /^\s*table\s+([A-Za-z_][\w-]*)/, construct: 'table', canonical: m => `instance "${SNAKE(m[1] ?? 'table')}" primmel::Table { ... }`, hint: 'Represent the table as a primmel::Table profile instance.' },
  { re: /^\s*check\s+(\S+)/, construct: 'check', canonical: m => `instance "${SNAKE(m[1] ?? 'check')}" primmel::Check { ... }`, hint: 'Represent the validation plan as a primmel::Check instance.' },
  { re: /^\s*allowlist_entry\s*\{/, construct: 'allowlist_entry', canonical: () => 'instance "<id>" primmel::AllowlistEntry { ... }', hint: 'Represent the allowlist entry as a primmel::AllowlistEntry instance.' },
  { re: /^\s*projection\s+(\S+)/, construct: 'projection', canonical: m => `instance "${SNAKE(m[1] ?? 'projection')}" primmel::Projection { ... }`, hint: 'Represent the projection as a primmel::Projection instance.' },
  { re: /^\s*endpoint\s+([A-Za-z_][\w-]*)/, construct: 'endpoint', canonical: m => `instance "${SNAKE(m[1] ?? 'endpoint')}" primmel::Endpoint { ... }`, hint: 'Represent the endpoint as a primmel::Endpoint instance with primmel::Operation references.' },
  { re: /^\s*serve\s+(\S+)/, construct: 'serve', canonical: () => 'instance "<id>" primmel::ServeBinding { aspect = "..." operation = "..." fresh_within = "..." }', hint: 'Represent the serve binding as a primmel::ServeBinding instance.' },
  { re: /^\s*monitor\s+([A-Za-z_][\w-]*)/, construct: 'monitor', canonical: m => `instance "${SNAKE(m[1] ?? 'monitor')}" primmel::Monitor { ... }`, hint: 'Represent the monitor as a primmel::Monitor instance.' },
  { re: /^\s*discrepancy_record\s+(\S+)/, construct: 'discrepancy_record', canonical: () => 'instance "<id>" primmel::DiscrepancyRecord { ... }', hint: 'Represent the discrepancy record as a primmel::DiscrepancyRecord instance.' },
  { re: /^\s*reconstruct\s+(\S+)/, construct: 'reconstruct', canonical: () => 'instance "<id>" primmel::Reconstruction { ... }', hint: 'Represent the reconstruction as a primmel::Reconstruction instance.' },
  { re: /^\s*text\s+(?!=)([^\s{]+)\s*\{/, construct: 'text', canonical: () => 'instance "<id>" primmel::Text { target = "..." spellings = [...] }', hint: 'Represent localized prose as a primmel::Text instance with primmel::Spelling references.' },
  { re: /^\s*root\s+\S+/, construct: 'root', canonical: () => 'lml "1.0" + require "primmel/1.0" + namespace primmel { ... }', hint: 'Legacy .prl header: canonical LML starts with lml "1.0", require "primmel/1.0" and the primmel namespace.' },
  { re: /^\s*metadata\s*\{/, construct: 'metadata', canonical: () => 'instance "<id>" primmel::Package { ... }', hint: 'Legacy metadata block: the canonical manifest is a primmel::Package instance.' },
  { re: /^\s*instance\s+(\S+)\s+of\s+(\S+)/, construct: 'instance of', canonical: m => `instance "${SNAKE(m[1] ?? 'instance')}" primmel::Instance { id = "${m[1] ?? ''}" of = "${m[2] ?? ''}" ... }`, hint: 'Legacy instance declaration: use a primmel::Instance profile instance.' },
];

export function legacyHints(text: string): LegacyHint[] {
  const out: LegacyHint[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    for (const rule of LEGACY_HINT_RULES) {
      const m = rule.re.exec(line);
      if (m) {
        out.push({
          line: i + 1,
          column: line.length - trimmed.length + 1,
          construct: rule.construct,
          canonical: rule.canonical(m),
          hint: rule.hint,
        });
        break;
      }
    }
  }
  return out;
}

/** Marker-friendly legacy hints (Monaco severity info/warning). */
export function legacyHintDiagnostics(text: string): LmlDiagnostic[] {
  return legacyHints(text).map(h => ({
    code: 'M-LEGACY-PRL',
    message: `Legacy .prl \`${h.construct}\`: ${h.hint} Canonical form: ${h.canonical}`,
    severity: 'warning' as const,
    span: spanFor(text, positionToOffset(text, h.line, h.column), positionToOffset(text, h.line, h.column) + h.construct.length),
    hint: h.canonical,
  }));
}

// ── diagnostics ─────────────────────────────────────────────────────
const PROFILE_REQUIRED_ATTRS = ['name', 'version', 'namespace', 'uri', 'evaluator', 'constructs'] as const;

function walkValues(value: LmlValue, fn: (v: LmlValue) => void): void {
  fn(value);
  if (value.kind === 'list') for (const item of value.items) walkValues(item, fn);
  else if (value.kind === 'map') for (const e of value.entries) walkValues(e.value, fn);
}

export function diagnoseCanonicalLml(text: string): LmlDiagnostic[] {
  const doc = parseCanonicalLml(text);
  const diags: LmlDiagnostic[] = [];

  for (const e of doc.errors) {
    diags.push({ code: e.code, message: e.message, severity: 'error', span: e.span });
  }

  if (!doc.hasPrologue) {
    diags.push({
      code: 'E-LML-PROLOGUE',
      message: 'Missing canonical LML prologue: start the document with `lml "1.0"`.',
      severity: 'error',
      span: spanFor(text, 0, Math.min(text.length, 1)),
      hint: 'lml "1.0"',
    });
  } else if (doc.prologue !== '1.0') {
    diags.push({
      code: 'W-LML-VERSION',
      message: `LML prologue version "${doc.prologue ?? ''}" is not the canonical 1.0 profile interchange version.`,
      severity: 'warning',
      span: doc.topLevel.find(i => i.kind === 'prologue')?.span ?? spanFor(text, 0, 1),
    });
  }

  for (const req of doc.requires) {
    if (req.value.startsWith('primmel/') && req.value !== PRIMMEL_PROFILE.require) {
      diags.push({
        code: 'E-PROFILE-VERSION',
        message: `Unsupported Primmel profile version "${req.value}"; this editor supports "${PRIMMEL_PROFILE.require}".`,
        severity: 'error',
        span: req.span,
        hint: PRIMMEL_PROFILE.require,
      });
    }
  }

  const usesPrimmel = /\bprimmel::/.test(text) || doc.instances.some(i => i.namespace === PRIMMEL_PROFILE.namespace);
  if (usesPrimmel) {
    if (!doc.requires.some(r => r.value === PRIMMEL_PROFILE.require)) {
      diags.push({
        code: 'E-PROFILE-REQUIRE',
        message: 'Document uses the primmel:: profile but does not declare `require "primmel/1.0"`.',
        severity: 'error',
        span: spanFor(text, 0, Math.min(text.length, 1)),
        hint: 'require "primmel/1.0"',
      });
    }
    const ns = doc.namespaces.find(n => n.name === PRIMMEL_PROFILE.namespace);
    if (!ns) {
      diags.push({
        code: 'E-PROFILE-NAMESPACE',
        message: 'Document uses the primmel:: profile without declaring the primmel namespace.',
        severity: 'error',
        span: spanFor(text, 0, Math.min(text.length, 1)),
        hint: `namespace primmel { uri "${PRIMMEL_PROFILE.uri}" prefix "primmel" }`,
      });
    } else if (ns.uri !== PRIMMEL_PROFILE.uri) {
      diags.push({
        code: 'E-PROFILE-NAMESPACE',
        message: `The primmel namespace must bind URI "${PRIMMEL_PROFILE.uri}" (found "${ns.uri ?? ''}").`,
        severity: 'error',
        span: ns.span,
        hint: `uri "${PRIMMEL_PROFILE.uri}"`,
      });
    }
  }

  // Foreign-profile preservation notices and undeclared namespaces.
  const foreignSeen = new Set<string>();
  for (const ns of doc.namespaces) {
    if (ns.foreign) {
      const key = ns.name;
      if (!foreignSeen.has(key)) {
        foreignSeen.add(key);
        diags.push({
          code: 'I-PROFILE-FOREIGN-PRESERVED',
          message: `Profile "${ns.name}" (${ns.uri ?? 'namespace URI undeclared'}) is preserved losslessly; semantics are not executed without an evaluator adapter.`,
          severity: 'info',
          span: ns.span,
        });
      }
    }
  }
  for (const inst of doc.instances) {
    if (inst.kind === 'foreign') {
      const prefix = inst.namespace ?? 'unknown';
      if (!foreignSeen.has(prefix)) {
        foreignSeen.add(prefix);
        const declared = doc.namespaces.find(n => n.name === prefix);
        diags.push({
          code: declared ? 'I-PROFILE-FOREIGN-PRESERVED' : 'W-PROFILE-NAMESPACE-UNDECLARED',
          message: declared
            ? `Foreign profile "${prefix}" data is preserved losslessly; semantics are preserved but not executed.`
            : `Foreign profile prefix "${prefix}" has no namespace declaration; data is preserved but the URI is unresolved.`,
          severity: declared ? 'info' : 'warning',
          span: inst.span,
        });
      }
    }
  }

  // Duplicate ids per collection.
  const seenIds = new Map<string, LmlInstance>();
  for (const inst of doc.instances) {
    const key = `${inst.collection ?? ''}#${inst.id}`;
    if (inst.id !== '') {
      if (seenIds.has(key)) {
        diags.push({
          code: 'E-PROFILE-DUPLICATE-ID',
          message: `Duplicate instance id "${inst.id}"${inst.collection ? ` in collection ${inst.collection}` : ''}.`,
          severity: 'error',
          span: inst.span,
        });
      } else {
        seenIds.set(key, inst);
      }
    }
  }

  // Profile instance checks.
  for (const inst of doc.instances) {
    if (inst.namespace !== PRIMMEL_PROFILE.namespace) continue;
    const spec = profileClass(inst.className);
    if (!spec) {
      diags.push({
        code: 'E-PROFILE-CLASS-UNKNOWN',
        message: `Unknown primmel profile class "${inst.className}".`,
        severity: 'error',
        span: inst.span,
        hint: `primmel::Profile classes: ${PRIMMEL_PROFILE_CLASSES.map(c => c.name).slice(0, 8).join(', ')}, ...`,
      });
      continue;
    }
    const allowed = new Set(spec.attributes);
    for (const attr of inst.attributes) {
      if (!allowed.has(attr.name)) {
        diags.push({
          code: 'W-PROFILE-ATTR-UNKNOWN',
          message: `Attribute "${attr.name}" is not declared on primmel::${spec.name}.`,
          severity: 'warning',
          span: attr.span,
        });
      }
    }
    if (inst.className === 'Profile') {
      const present = new Set(inst.attributes.map(a => a.name));
      for (const req of PROFILE_REQUIRED_ATTRS) {
        if (!present.has(req)) {
          diags.push({
            code: 'E-PROFILE-MANIFEST',
            message: `primmel::Profile manifest is missing required attribute "${req}".`,
            severity: 'error',
            span: inst.span,
            hint: `${req} = "..."`,
          });
        }
      }
    }
  }

  // References: an in-document collection must resolve the id; unknown
  // collections are external references (other files/packages).
  const collections = new Map<string, Set<string>>();
  for (const inst of doc.instances) {
    if (!inst.collection) continue;
    if (!collections.has(inst.collection)) collections.set(inst.collection, new Set());
    collections.get(inst.collection)?.add(inst.id);
  }
  for (const ref of doc.references) {
    const ids = collections.get(ref.collection);
    if (ids && !ids.has(ref.id)) {
      diags.push({
        code: 'E-PROFILE-REF-UNKNOWN',
        message: `Unresolved reference ref:(${ref.collection}.${ref.id}); no such instance in collection ${ref.collection}.`,
        severity: 'error',
        span: ref.span,
      });
    }
  }

  // Legacy syntax inside a canonical LML document.
  for (const h of legacyHints(text)) {
    diags.push({
      code: 'E-LEGACY-SYNTAX',
      message: `Legacy .prl construct at line ${h.line}: ${h.hint}`,
      severity: 'error',
      span: spanFor(text, positionToOffset(text, h.line, h.column), positionToOffset(text, h.line, h.column) + h.construct.length),
      hint: h.canonical,
    });
  }

  return diags;
}

/** The diagnostic set for editor text: canonical diagnostics for a
 *  canonical document; migration hints for a legacy .prl document. */
export function documentDiagnostics(text: string): LmlDiagnostic[] {
  if (isCanonicalLmlText(text)) return diagnoseCanonicalLml(text);
  if (detectDocumentKind(text) === 'legacy-prl') return legacyHintDiagnostics(text);
  return [];
}

// ── completion ──────────────────────────────────────────────────────
export type CanonicalCompletionContext =
  | { kind: 'top-level' }
  | { kind: 'require' }
  | { kind: 'profile-class' }
  | { kind: 'instance-type' }
  | { kind: 'attribute'; typeName: string; existing: string[] }
  | { kind: 'value'; attribute?: string }
  | { kind: 'ref-collection' }
  | { kind: 'ref-id'; collection: string }
  | { kind: 'namespace-key' }
  | { kind: 'none' };

const TOP_LEVEL_KEYWORDS = [
  'lml "1.0"', 'require "primmel/1.0"', 'namespace primmel {', 'include "',
  'models ', 'package ', 'class ', 'enum ', 'data_type ',
  'instance "', 'instances ',
] as const;

const PROFILE_ATTR_ENUMS: Readonly<Record<string, readonly string[]>> = {
  modality: ['shall', 'should', 'may'],
  stereotype: ['inv', 'derive', 'def', 'init'],
  kind: ['rec', 'module', 'core', 'product_reference', 'certification_program', 'literal', 'identifier', 'navigation', 'binary_op', 'unary_op', 'call', 'collection', 'conditional'],
  status: ['current', 'preview', 'superseded', 'withdrawn'],
  resolution: ['annotated_only', 'follows_clause_x'],
};

function lastLine(text: string): string {
  return text.split('\n').pop() ?? '';
}

/** Find the innermost open profile instance in the text before the cursor. */
function enclosingInstance(textBefore: string): { typeName: string; attrs: string[] } | undefined {
  const lines = textBefore.split('\n');
  const stack: { typeName: string; attrs: string[]; depth: number }[] = [];
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const trimmed = line.trim();
    const m = /^(?:instance\s+"[^"]*"\s+)?([A-Za-z_][\w-]*(?:::[A-Za-z_][\w-]*)?)\s*"([^"]*)"\s*\{/.exec(trimmed)
      ?? /^instance\s+"[^"]*"\s+([A-Za-z_][\w-]*(?:::[A-Za-z_][\w-]*)?)\s*\{/.exec(trimmed)
      ?? /^instances\s+[A-Za-z_]\w*\s*\{/.exec(trimmed);
    if (m) {
      const typeName = m[1] ?? '';
      stack.push({ typeName, attrs: [], depth: depth + 1 });
    }
    depth += (trimmed.match(/\{/g) ?? []).length;
    depth -= (trimmed.match(/\}/g) ?? []).length;
    while (stack.length && depth < stack[stack.length - 1]!.depth) stack.pop();
    // Record attribute keys at the innermost profile instance depth.
    const top = stack[stack.length - 1];
    if (top && depth === top.depth) {
      const am = /^([A-Za-z_][\w-]*)\s*=/.exec(trimmed);
      if (am) top.attrs.push(am[1] as string);
    }
  }
  const top = stack[stack.length - 1];
  if (!top || depth < top.depth) return undefined;
  return { typeName: top.typeName, attrs: top.attrs };
}

export function canonicalCompletionContext(textBefore: string): CanonicalCompletionContext {
  const line = lastLine(textBefore);
  const trimmed = line.trimStart();

  if (/^require\s+"?[^"]*$/.test(trimmed)) return { kind: 'require' };
  if (/^namespace\s+[A-Za-z_]\w*\s*\{/.test(trimmed) && !trimmed.includes('}')) {
    if (!/\b(uri|prefix)\b/.test(trimmed)) return { kind: 'namespace-key' };
  }
  // Inside a namespace block: uri/prefix at line start.
  const nsOpen = (textBefore.match(/namespace\s+[A-Za-z_]\w*\s*\{/g) ?? []).length;
  const nsClose = (textBefore.match(/\}/g) ?? []).length;
  if (nsOpen > 0 && trimmed === '' ) {
    // handled below by generic attribute check; fall through.
  }
  void nsClose;

  if (/ref:\(\s*[A-Za-z_]\w*\.\s*[A-Za-z_]*$/.test(textBefore)) {
    const m = /ref:\(\s*([A-Za-z_]\w*)\.\s*[A-Za-z_]*$/.exec(textBefore);
    return { kind: 'ref-id', collection: m?.[1] ?? '' };
  }
  if (/ref:\(\s*[A-Za-z_]*$/.test(textBefore)) return { kind: 'ref-collection' };

  if (/primmel::[A-Za-z_]*$/.test(trimmed)) return { kind: 'profile-class' };
  if (/^instance\s+"[^"]*"\s+[A-Za-z_]*$/.test(trimmed)) return { kind: 'instance-type' };

  const enc = enclosingInstance(textBefore);
  if (enc) {
    if (/=\s*[A-Za-z_]*$/.test(trimmed) || /=\s*$/.test(trimmed)) {
      const attrMatch = /^([A-Za-z_][\w-]*)\s*=/.exec(trimmed);
      return { kind: 'value', ...(attrMatch ? { attribute: attrMatch[1] } : {}) };
    }
    if (/^[A-Za-z_][\w-]*$/.test(trimmed) || trimmed === '') {
      if (enc.typeName.startsWith('primmel::')) {
        return { kind: 'attribute', typeName: enc.typeName, existing: enc.attrs };
      }
      return { kind: 'attribute', typeName: enc.typeName, existing: enc.attrs };
    }
  }

  if (/^\s*$/.test(line) || /^\s*[A-Za-z_]*$/.test(line)) {
    if (enc === undefined && /^\s*/.test(line)) {
      // Inside a namespace block, complete uri/prefix.
      const before = textBefore.slice(0, textBefore.length - line.length);
      if (/namespace\s+[A-Za-z_]\w*\s*\{[^}]*$/.test(before)) return { kind: 'namespace-key' };
      return { kind: 'top-level' };
    }
  }
  return { kind: 'none' };
}

export interface CanonicalCompletionItem {
  label: string;
  kind: 'keyword' | 'type' | 'profile' | 'attribute' | 'id' | 'value';
  detail?: string;
  insertText?: string;
}

export function canonicalCompletionItems(
  context: CanonicalCompletionContext,
  doc: LmlDocument | undefined,
): CanonicalCompletionItem[] {
  switch (context.kind) {
    case 'require':
      return [
        { label: PRIMMEL_PROFILE.require, kind: 'value', detail: `profile ${PRIMMEL_PROFILE.name} ${PRIMMEL_PROFILE.version} (${PRIMMEL_PROFILE.uri})` },
        { label: SELAGRAPH_PROFILE.require, kind: 'value', detail: 'foreign profile selm 1.0 (preserved, not executed)' },
      ];
    case 'namespace-key':
      return [
        { label: 'uri', kind: 'keyword', detail: `"${PRIMMEL_PROFILE.uri}"` },
        { label: 'prefix', kind: 'keyword', detail: `"${PRIMMEL_PROFILE.namespace}"` },
      ];
    case 'profile-class':
    case 'instance-type':
      return PRIMMEL_PROFILE_CLASSES.map(c => ({
        label: c.name,
        kind: 'profile' as const,
        detail: `primmel::${c.name} (${c.construct})`,
        insertText: c.name,
      }));
    case 'attribute': {
      const { className } = splitTypeName(context.typeName);
      const spec = profileClass(className);
      const attrs = spec ? spec.attributes : [];
      const existing = new Set(context.existing);
      return attrs.filter(a => !existing.has(a)).map(a => ({
        label: a,
        kind: 'attribute' as const,
        detail: `primmel::${className}.${a}`,
        insertText: `${a} = `,
      }));
    }
    case 'value': {
      const attr = context.attribute;
      const enums = attr ? PROFILE_ATTR_ENUMS[attr] : undefined;
      const items: CanonicalCompletionItem[] = [];
      if (enums) for (const v of enums) items.push({ label: `"${v}"`, kind: 'value', detail: `${attr} enum value` });
      if (attr === 'uri') items.push({ label: `"${PRIMMEL_PROFILE.uri}"`, kind: 'value' });
      if (attr === 'namespace') items.push({ label: `"${PRIMMEL_PROFILE.namespace}"`, kind: 'value' });
      if (attr === 'version') items.push({ label: `"${PRIMMEL_PROFILE.version}"`, kind: 'value' });
      if (attr === 'evaluator') items.push({ label: `"${PRIMMEL_PROFILE.evaluator}"`, kind: 'value' });
      if (attr === 'profile') items.push({ label: 'ref:(Profiles.primmel)', kind: 'id' });
      return items;
    }
    case 'ref-collection': {
      const collections = new Set<string>();
      for (const inst of doc?.instances ?? []) if (inst.collection) collections.add(inst.collection);
      return [...collections].map(c => ({ label: c, kind: 'id' as const, detail: `collection (${c})` }));
    }
    case 'ref-id': {
      const ids = (doc?.instances ?? []).filter(i => i.collection === context.collection).map(i => i.id);
      return ids.map(id => ({ label: id, kind: 'id' as const, detail: `${context.collection}.${id}` }));
    }
    case 'top-level':
      return TOP_LEVEL_KEYWORDS.map(k => ({ label: k, kind: 'keyword' as const }));
    case 'none':
      return [];
  }
}

/** The completion context + items for a Monaco provider. */
export function canonicalCompletions(textBefore: string, fullText: string): CanonicalCompletionItem[] {
  const doc = isCanonicalLmlText(fullText) ? parseCanonicalLml(fullText) : undefined;
  return canonicalCompletionItems(canonicalCompletionContext(textBefore), doc);
}

// ── navigation ──────────────────────────────────────────────────────
export function instanceAtOffset(doc: LmlDocument, offset: number): LmlInstance | undefined {
  let found: LmlInstance | undefined;
  for (const inst of doc.instances) {
    if (offset >= inst.span.start && offset <= inst.span.end) {
      if (!found || inst.span.end - inst.span.start < found.span.end - found.span.start) found = inst;
    }
  }
  return found;
}

export function referenceAtOffset(doc: LmlDocument, offset: number): LmlReference | undefined {
  for (const ref of doc.references) {
    if (offset >= ref.span.start && offset <= ref.span.end) return ref;
  }
  return undefined;
}

export function resolveReference(doc: LmlDocument, ref: LmlReference): LmlInstance | undefined {
  return doc.instances.find(i => i.collection === ref.collection && i.id === ref.id);
}

export interface NavigationTarget {
  span: SourceSpan;
  instance: LmlInstance;
}

/** Definition under the cursor: a reference target, or the instance itself. */
export function definitionAtOffset(doc: LmlDocument, offset: number): NavigationTarget | undefined {
  const ref = referenceAtOffset(doc, offset);
  if (ref) {
    const target = resolveReference(doc, ref);
    return target ? { span: target.span, instance: target } : undefined;
  }
  const inst = instanceAtOffset(doc, offset);
  return inst ? { span: inst.span, instance: inst } : undefined;
}

/** Every reference that resolves to the given instance. */
export function referencesForOffset(doc: LmlDocument, offset: number): LmlReference[] {
  const ref = referenceAtOffset(doc, offset);
  const target = ref ? resolveReference(doc, ref) : instanceAtOffset(doc, offset);
  if (!target) return [];
  return doc.references.filter(r => {
    const t = resolveReference(doc, r);
    return t === target;
  });
}

/** The profile namespace URI of an instance type (primmel or foreign). */
export function profileUriForType(doc: LmlDocument, typeName: string): string | undefined {
  const { namespace } = splitTypeName(typeName);
  if (!namespace) return undefined;
  if (namespace === PRIMMEL_PROFILE.namespace) return PRIMMEL_PROFILE.uri;
  const ns = doc.namespaces.find(n => n.name === namespace || n.prefix === namespace);
  if (ns?.uri) return ns.uri;
  return FOREIGN_NAMESPACES[namespace]?.uri;
}

/** The profile URI of the symbol under the cursor (for hover). */
export function profileUriAtOffset(doc: LmlDocument, offset: number): { uri: string; typeName: string; className: string } | undefined {
  const inst = instanceAtOffset(doc, offset);
  if (!inst) return undefined;
  const uri = profileUriForType(doc, inst.typeName);
  if (!uri) return undefined;
  return { uri, typeName: inst.typeName, className: inst.className };
}

// ── canonical formatting ────────────────────────────────────────────
const INDENT = '  ';

function quoteString(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function formatValue(value: LmlValue, indent: string): string {
  switch (value.kind) {
    case 'string': return quoteString(value.value);
    case 'number': return value.value;
    case 'boolean': return value.value ? 'true' : 'false';
    case 'null': return 'null';
    case 'bare': return value.value;
    case 'raw': return value.raw;
    case 'reference': return `ref:(${value.collection}.${value.id})`;
    case 'list': {
      if (value.items.length === 0) return '[]';
      const inlineItems = value.items.map(item => formatValue(item, indent));
      const inline = `[${inlineItems.join(', ')}]`;
      const simple = value.items.every(i => i.kind === 'string' || i.kind === 'number' || i.kind === 'boolean' || i.kind === 'null' || i.kind === 'bare' || i.kind === 'reference');
      if (simple && inline.length + indent.length <= 78) return inline;
      const inner = indent + INDENT;
      const lines = value.items.map(item => `${inner}${formatValue(item, inner)}`);
      return `[\n${lines.join(',\n')}\n${indent}]`;
    }
    case 'map': {
      if (value.entries.length === 0) return '{}';
      const inlineParts = value.entries.map(e => `${e.key} = ${formatValue(e.value, indent)}`);
      const inline = `{ ${inlineParts.join(' ')} }`;
      const simple = value.entries.every(e => e.value.kind !== 'map' && e.value.kind !== 'list');
      if (simple && inline.length + indent.length <= 78) return inline;
      const inner = indent + INDENT;
      const lines = value.entries.map(e => `${inner}${e.key} = ${formatValue(e.value, inner)}`);
      return `{\n${lines.join('\n')}\n${indent}}`;
    }
  }
}

function formatNamespace(ns: LmlNamespace): string {
  return `namespace ${ns.name} {\n${INDENT}uri ${quoteString(ns.uri ?? '')}\n${INDENT}prefix ${quoteString(ns.prefix ?? ns.name)}\n}`;
}

function normalizeQuoteString(raw: string): string {
  // Keep canonical double quotes; primitive strings are re-quoted by value.
  const m = /^(["'])([\s\S]*)\1$/.exec(raw);
  if (!m) return raw;
  return quoteString(decodeString(raw, m[1] as '"' | "'"));
}

function commentText(raw: string): string {
  return raw.trim();
}

export interface FormatResult {
  text: string;
  /** True when the input was canonical LML and was formatted. */
  formatted: boolean;
  /** Raw foreign-profile blocks preserved byte-for-byte. */
  foreignBlocks: string[];
}

export function formatCanonicalLmlDetailed(text: string): FormatResult {
  if (!isCanonicalLmlText(text)) {
    return { text, formatted: false, foreignBlocks: [] };
  }
  const doc = parseCanonicalLml(text);
  const foreignBlocks: string[] = [];
  const parts: string[] = [];
  const usedComments = new Set<number>();
  const sortedComments = [...doc.comments].sort((a, b) => a.span.start - b.span.start);
  // Comments inside foreign blocks are preserved with the raw block.
  const insideForeign = (offset: number): boolean =>
    doc.instances.some(i => i.kind === 'foreign' && offset > i.span.start && offset < i.span.end)
    || doc.namespaces.some(n => n.foreign && offset > n.span.start && offset < n.span.end);

  let cursor = 0;
  const takeCommentsBefore = (offset: number): { raw: string; span: SourceSpan }[] => {
    const out: { raw: string; span: SourceSpan }[] = [];
    for (let i = 0; i < sortedComments.length; i++) {
      const c = sortedComments[i] as { raw: string; span: SourceSpan };
      if (c.span.start < cursor || c.span.start >= offset) break;
      if (insideForeign(c.span.start)) continue;
      if (!usedComments.has(i)) {
        usedComments.add(i);
        out.push(c);
      }
    }
    return out;
  };
  const emitLeadingComments = (offset: number, indent: string): void => {
    const cs = takeCommentsBefore(offset);
    for (const c of cs) {
      const raw = commentText(c.raw);
      const lines = raw.split('\n');
      for (const l of lines) parts.push(`${indent}${l.trim()}`);
    }
  };

  /** Format an owned (non-foreign) instance, preserving its comments in
   *  place (leading, trailing and standalone) and marking them used. */
  const formatOwned = (inst: LmlInstance, indent: string): string => {
    const inner = indent + INDENT;
    const lines: string[] = [];
    const head = inst.id
      ? `instance ${quoteString(inst.id)} ${inst.typeName} {`
      : `instance ${inst.typeName} {`;
    lines.push(`${indent}${head}`);
    const bodyComments = sortedComments
      .map((c, idx) => ({ c, idx }))
      .filter(({ c, idx }) => !usedComments.has(idx) && c.span.start > inst.bodyStart && c.span.start < inst.bodyEnd);
    let ci = 0;
    for (const attr of inst.attributes) {
      while (ci < bodyComments.length && bodyComments[ci]!.c.span.start < attr.span.start) {
        const { c, idx } = bodyComments[ci]!;
        usedComments.add(idx);
        for (const l of commentText(c.raw).split('\n')) lines.push(`${inner}${l.trim()}`);
        ci++;
      }
      const val = formatValue(attr.value, inner);
      const valLines = val.split('\n');
      let attrLine = `${inner}${attr.name} = ${valLines[0]}`;
      // An inline trailing comment stays on the attribute's last line.
      while (ci < bodyComments.length) {
        const { c, idx } = bodyComments[ci]!;
        if (c.span.line === attr.span.endLine && c.span.start >= attr.span.end) {
          attrLine += ` ${commentText(c.raw)}`;
          usedComments.add(idx);
          ci++;
        } else break;
      }
      lines.push(attrLine);
      for (let k = 1; k < valLines.length; k++) lines.push(valLines[k] as string);
    }
    while (ci < bodyComments.length) {
      const { c, idx } = bodyComments[ci]!;
      usedComments.add(idx);
      for (const l of commentText(c.raw).split('\n')) lines.push(`${inner}${l.trim()}`);
      ci++;
    }
    lines.push(`${indent}}`);
    return lines.join('\n');
  };

  const itemKindOrder: Record<TopLevelItem['kind'], number> = {
    prologue: 0, require: 1, namespace: 2, include: 3, instances: 4, instance: 4,
    declaration: 4, other: 5,
  };
  const items = [...doc.topLevel];
  // Keep authored order, but group consecutive requires/namespaces.
  items.sort((a, b) => a.span.start - b.span.start || itemKindOrder[a.kind] - itemKindOrder[b.kind]);

  let lastWasBlock = false;
  const pushBlock = (block: string): void => {
    if (parts.length > 0) parts.push('');
    parts.push(block);
    lastWasBlock = true;
  };
  const pushLine = (line: string, group: 'prologue' | 'require'): void => {
    if (group === 'require' && lastWasBlock) { parts.push(''); lastWasBlock = false; }
    parts.push(line);
  };

  let handledInstances = new Set<number>();

  for (const item of items) {
    if (item.span.start < cursor && item.kind !== 'prologue') {
      // overlapping item already emitted via an enclosing construct
      if (item.kind === 'instances') {
        // emit the collection containing instances at its index
      }
      if (item.kind === 'instance' && handledInstances.has(item.span.start)) continue;
    }
    switch (item.kind) {
      case 'prologue': {
        emitLeadingComments(item.span.start, '');
        pushLine(`lml ${quoteString(doc.prologue ?? '1.0')}`, 'prologue');
        cursor = item.span.end;
        break;
      }
      case 'require': {
        emitLeadingComments(item.span.start, '');
        const req = item.index !== undefined ? doc.requires[item.index] : undefined;
        if (req) {
          if (parts.length > 0 && (parts[parts.length - 1] ?? '').startsWith('lml ')) parts.push('');
          parts.push(`require ${quoteString(req.value)}`);
          lastWasBlock = false;
        }
        cursor = item.span.end;
        break;
      }
      case 'namespace': {
        emitLeadingComments(item.span.start, '');
        const ns = item.index !== undefined ? doc.namespaces[item.index] : undefined;
        if (!ns) break;
        if (ns.foreign) {
          const raw = text.slice(ns.span.start, ns.span.end);
          foreignBlocks.push(raw);
          pushBlock(raw);
        } else if (ns.name === PRIMMEL_PROFILE.namespace || ns.uri) {
          pushBlock(formatNamespace(ns));
        }
        cursor = item.span.end;
        break;
      }
      case 'include': {
        emitLeadingComments(item.span.start, '');
        const raw = text.slice(item.span.start, item.span.end);
        parts.push(raw.trim());
        lastWasBlock = false;
        cursor = item.span.end;
        break;
      }
      case 'instances': {
        // Emit one collection containing every instance whose span lies
        // inside this collection span (and no earlier instance was emitted).
        const contained = doc.instances.filter(inst => inst.span.start >= item.span.start && inst.span.end <= item.span.end + 1);
        const collectionName = contained.find(i => i.collection)?.collection;
        emitLeadingComments(item.span.start, '');
        const lines: string[] = [`instances${collectionName ? ` ${collectionName}` : ''} {`];
        let first = true;
        let prevEnd = item.span.start;
        for (const inst of contained) {
          // Comments between collection members (outside an instance body).
          for (let k = 0; k < sortedComments.length; k++) {
            const c = sortedComments[k] as { raw: string; span: SourceSpan };
            if (usedComments.has(k) || c.span.start <= prevEnd || c.span.start >= inst.span.start) continue;
            if (insideForeign(c.span.start)) continue;
            usedComments.add(k);
            for (const l of commentText(c.raw).split('\n')) lines.push(`${INDENT}${l.trim()}`);
          }
          handledInstances.add(inst.span.start);
          if (inst.kind === 'foreign') {
            const raw = text.slice(inst.span.start, inst.span.end);
            foreignBlocks.push(raw);
            if (!first) lines.push('');
            // Preserve the foreign block's bytes verbatim (only the
            // enclosing collection indentation is added before the block).
            lines.push(INDENT + raw);
          } else {
            if (!first) lines.push('');
            lines.push(formatOwned(inst, INDENT));
          }
          prevEnd = inst.span.end;
          first = false;
        }
        lines.push('}');
        pushBlock(lines.join('\n'));
        cursor = Math.max(cursor, item.span.end);
        break;
      }
      case 'instance': {
        const inst = item.index !== undefined ? doc.instances[item.index] : undefined;
        if (!inst) break;
        if (handledInstances.has(inst.span.start)) break;
        emitLeadingComments(inst.span.start, '');
        if (inst.kind === 'foreign') {
          const raw = text.slice(inst.span.start, inst.span.end);
          foreignBlocks.push(raw);
          pushBlock(raw);
        } else {
          pushBlock(formatOwned(inst, ''));
        }
        handledInstances.add(inst.span.start);
        cursor = Math.max(cursor, inst.span.end);
        break;
      }
      case 'declaration':
      case 'other': {
        emitLeadingComments(item.span.start, '');
        const raw = text.slice(item.span.start, item.span.end);
        pushBlock(raw.trim());
        cursor = Math.max(cursor, item.span.end);
        break;
      }
    }
  }

  // Any trailing comments not yet emitted.
  const trailing = takeCommentsBefore(text.length);
  for (const c of trailing) parts.push(commentText(c.raw));

  let out = parts.join('\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  if (out !== '') out += '\n';
  return { text: out, formatted: true, foreignBlocks };
}

/** Canonical LML formatter. Non-canonical (legacy .prl) text is returned
 *  unchanged so the kernel's legacy formatter remains the caller's path. */
export function formatCanonicalLml(text: string): string {
  return formatCanonicalLmlDetailed(text).text;
}

/** Foreign-profile blocks (namespace declarations and instances) in
 *  source order as raw slices. */
export function foreignProfileBlocks(text: string): string[] {
  const doc = parseCanonicalLml(text);
  const spans = [
    ...doc.namespaces.filter(n => n.foreign).map(n => n.span),
    ...doc.instances.filter(i => i.kind === 'foreign').map(i => i.span),
  ].sort((a, b) => a.start - b.start);
  return spans.map(s => text.slice(s.start, s.end));
}

/** A short status line for the editor chrome. */
export function canonicalLmlStatus(text: string): string {
  const doc = parseCanonicalLml(text);
  const profile = doc.requires.find(r => r.value.startsWith('primmel/'));
  const foreign = doc.namespaces.filter(n => n.foreign).map(n => n.name);
  const diags = isCanonicalLmlText(text) ? diagnoseCanonicalLml(text) : [];
  const errors = diags.filter(d => d.severity === 'error').length;
  const warnings = diags.filter(d => d.severity === 'warning').length;
  return [
    `canonical LML ${profile ? profile.value : 'document'}`,
    `${doc.instances.length} instances`,
    foreign.length ? `foreign: ${foreign.join(', ')}` : '',
    errors ? `${errors} errors` : warnings ? `${warnings} warnings` : 'valid',
    KERNEL_CANONICAL_LML.pending ? 'kernel canonical parser pending (primmel-ts#324)' : '',
  ].filter(Boolean).join(' · ');
}
