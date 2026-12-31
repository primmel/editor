// ─────────────────────────────────────────────────────────────────────
// primmel/editor#97 — the canonical LML Monarch language definition's
// proofs: the LML core keywords, the primmel:: profile type namespace,
// the foreign-profile type tokens, references and directives.
// ─────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  CANONICAL_LML_LANGUAGE_ID, canonicalLmlLanguageDefinition,
} from '../monaco-lml';

function rootRulesMatch(sample: string): boolean {
  const rules = canonicalLmlLanguageDefinition.tokenizer.root as unknown[];
  for (const rule of rules) {
    if (!Array.isArray(rule)) continue;
    const re = rule[0];
    if (!(re instanceof RegExp)) continue;
    const reNoFlags = new RegExp(re.source);
    if (reNoFlags.test(sample)) return true;
  }
  return false;
}

describe('97 — the canonical LML Monarch definition', () => {
  it('registers the primmel-lml language id and .lml postfix', () => {
    expect(CANONICAL_LML_LANGUAGE_ID).toBe('primmel-lml');
    expect(canonicalLmlLanguageDefinition.tokenPostfix).toBe('.lml');
  });

  it('highlights the LML core constructs', () => {
    const keywords = new Set(canonicalLmlLanguageDefinition.keywords ?? []);
    for (const kw of [
      'lml', 'require', 'namespace', 'uri', 'prefix', 'models', 'package',
      'class', 'enum', 'data_type', 'attribute', 'instance', 'instances',
      'value', 'definition', 'ref', 'include', 'extends', 'include',
    ]) {
      expect(keywords, `canonical LML monarch is missing ${kw}`).toContain(kw);
    }
    const types = new Set(canonicalLmlLanguageDefinition.typeKeywords ?? []);
    for (const t of ['String', 'Integer', 'Real', 'Boolean']) expect(types).toContain(t);
  });

  it('tokenizes primmel:: profile types and foreign profile types', () => {
    const rules = canonicalLmlLanguageDefinition.tokenizer.root as unknown[];
    const entries = rules.filter((r): r is unknown[] => Array.isArray(r));
    const profileRule = entries.find((r) => r[0] instanceof RegExp && (r[0] as RegExp).test('primmel::Requirement'));
    expect(profileRule).toBeTruthy();
    const foreignRule = entries.find((r) => r[0] instanceof RegExp && (r[0] as RegExp).test('selm::Document'));
    expect(foreignRule).toBeTruthy();
    expect(rootRulesMatch('primmel::Requirement')).toBe(true);
    expect(rootRulesMatch('selm::Document')).toBe(true);
    expect(rootRulesMatch('lml "1.0"')).toBe(true);
    expect(rootRulesMatch('ref:(Limits.measuring_range_max)')).toBe(true);
    expect(rootRulesMatch('// a comment')).toBe(true);
  });
});
