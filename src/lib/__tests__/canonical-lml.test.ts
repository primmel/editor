// ─────────────────────────────────────────────────────────────────────
// primmel/editor#97 — the canonical LML language service's proofs:
//   - profile constants and document detection;
//   - parsing instances, namespaces, requires, references and spans;
//   - profile-aware diagnostics (manifest, class, attribute, refs,
//     foreign-profile preservation, legacy syntax in a canonical doc);
//   - completion contexts and items (profile classes, attributes,
//     references, values, namespace keys, top-level constructs);
//   - definition / references navigation and profile URIs;
//   - canonical formatting (fixed point), comment preservation and
//     byte-exact foreign-profile blocks;
//   - legacy .prl migration hints.
// ─────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  PRIMMEL_PROFILE, SELAGRAPH_PROFILE, PRIMMEL_PROFILE_CLASSES, profileClass,
  parseCanonicalLml, detectDocumentKind, isCanonicalLmlText,
  legacyHints, legacyHintDiagnostics, diagnoseCanonicalLml, documentDiagnostics,
  canonicalCompletionContext, canonicalCompletionItems, canonicalCompletions,
  referenceAtOffset, definitionAtOffset, referencesForOffset, profileUriAtOffset,
  profileUriForType, formatCanonicalLml, formatCanonicalLmlDetailed,
  foreignProfileBlocks, canonicalLmlStatus,
} from '../canonical-lml';
import { KERNEL_CANONICAL_LML } from '../kernel-canonical';

const DOC = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

instances Requirements {
  instance "measuring_range_max" primmel::Requirement {
    id = "/req/metrological/measuring-range-max"
    name = "Maximum load"
    modality = "shall"
    binds_to = ["sample.test_context.d_max", "model.parameters.e_max"]
    limit = ref:(Limits.measuring_range_max)
  }
}

instances Limits {
  instance "measuring_range_max" primmel::Limit {
    uses = ["sample.test_context.d_max", "model.parameters.e_max"]
  }
}
`;

const MANIFEST = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

instance "primmel" primmel::Profile {
  name = "primmel"
  version = "1.0"
  namespace = "primmel"
  uri = "urn:primmel:vocab:"
  evaluator = "urn:primmel:evaluator:ocl"
  constructs = ["profile", "requirement"]
}
`;

const MIXED = `lml "1.0"
require "primmel/1.0"
require "selm/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

namespace selm {
  uri "https://www.selagraph.org/ns/selm#"
  prefix "selm"
}

instances Requirements {
  instance "req_a" primmel::Requirement {
    id = "/req/a"
    modality = "shall"
  }
}

instances SelagraphDocuments {
  instance "doc" selm::Document {
    id = "doc"
      title = "Weird   spacing preserved"
  }
}
`;

const LEGACY = `subject LoadCell {
  is { metadata { name "Load cell" } }
}
requirement /req/metrological/m {
  limit { expression ocl{ x } }
}
map_profile StdS {
  mapping { OpA -> StdS#Process5 }
}
derive e_l on LoadCell {
  expression ocl{ avg / f }
}
inv coherent on LoadCell {
  expression ocl{ d_min >= e_min }
}
package {
  id oiml-r60
}
document R60-1 {
  urn "urn:oiml:pub:r:60-1:2021"
}
ref report-format "urn:oiml:pub:r:60-3:2021#clause-4.7"
`;

describe('97 — the profile contract', () => {
  it('carries the primmel profile identity', () => {
    expect(PRIMMEL_PROFILE).toMatchObject({
      name: 'primmel',
      version: '1.0',
      namespace: 'primmel',
      uri: 'urn:primmel:vocab:',
      evaluator: 'urn:primmel:evaluator:ocl',
      require: 'primmel/1.0',
    });
    expect(SELAGRAPH_PROFILE.uri).toBe('https://www.selagraph.org/ns/selm#');
    expect(profileClass('Requirement')?.attributes).toContain('binds_to');
    expect(PRIMMEL_PROFILE_CLASSES.length).toBeGreaterThan(30);
  });

  it('the kernel canonical LML API dependency is documented as pending', () => {
    expect(KERNEL_CANONICAL_LML.pending).toBe(true);
    expect(KERNEL_CANONICAL_LML.issue).toBe('primmel/primmel-ts#324');
    expect(KERNEL_CANONICAL_LML.contract.join(' ')).toContain('canonical LML');
  });

  it('detects canonical, legacy and empty documents', () => {
    expect(detectDocumentKind(DOC)).toBe('canonical-lml');
    expect(detectDocumentKind(LEGACY)).toBe('legacy-prl');
    expect(detectDocumentKind('')).toBe('empty');
    expect(detectDocumentKind('just some words')).toBe('unknown');
    expect(isCanonicalLmlText(DOC)).toBe(true);
    expect(isCanonicalLmlText(LEGACY)).toBe(false);
  });
});

describe('97 — parsing canonical LML', () => {
  it('reads prologue, requires, namespaces, collections, instances and attributes', () => {
    const doc = parseCanonicalLml(DOC);
    expect(doc.hasPrologue).toBe(true);
    expect(doc.prologue).toBe('1.0');
    expect(doc.requires.map(r => r.value)).toEqual(['primmel/1.0']);
    expect(doc.namespaces).toMatchObject([
      { name: 'primmel', uri: 'urn:primmel:vocab:', prefix: 'primmel', foreign: false },
    ]);
    expect(doc.instances.map(i => `${i.collection}.${i.id}:${i.typeName}`)).toEqual([
      'Requirements.measuring_range_max:primmel::Requirement',
      'Limits.measuring_range_max:primmel::Limit',
    ]);
    const req = doc.instances[0]!;
    expect(req.kind).toBe('profile');
    expect(req.className).toBe('Requirement');
    const binds = req.attributes.find(a => a.name === 'binds_to');
    expect(binds?.value.kind).toBe('list');
    const limit = req.attributes.find(a => a.name === 'limit');
    expect(limit?.value).toMatchObject({ kind: 'reference', collection: 'Limits', id: 'measuring_range_max' });
    expect(doc.references).toHaveLength(1);
    expect(doc.instances[0]!.span.line).toBe(10);
  });

  it('parses the named-instance form and the profile manifest', () => {
    const doc = parseCanonicalLml(MANIFEST);
    expect(doc.instances).toHaveLength(1);
    const profile = doc.instances[0]!;
    expect(profile.typeName).toBe('primmel::Profile');
    expect(profile.id).toBe('primmel');
    expect(profile.attributes.map(a => a.name)).toEqual([
      'name', 'version', 'namespace', 'uri', 'evaluator', 'constructs',
    ]);
    expect(profile.attributes.find(a => a.name === 'constructs')?.value.kind).toBe('list');
  });
});

describe('97 — profile-aware diagnostics', () => {
  it('the canonical document is clean; the manifest is clean', () => {
    expect(diagnoseCanonicalLml(DOC).filter(d => d.severity === 'error')).toEqual([]);
    expect(diagnoseCanonicalLml(MANIFEST).filter(d => d.severity === 'error')).toEqual([]);
  });

  it('reports missing prologue, profile require and namespace binding', () => {
    const diags = diagnoseCanonicalLml(`instance "x" primmel::Requirement {
  id = "/req/x"
}
`);
    const codes = diags.map(d => d.code);
    expect(codes).toContain('E-LML-PROLOGUE');
    expect(codes).toContain('E-PROFILE-REQUIRE');
    expect(codes).toContain('E-PROFILE-NAMESPACE');
  });

  it('reports a wrong namespace URI and an unsupported profile version', () => {
    const text = DOC
      .replace('require "primmel/1.0"', 'require "primmel/2.0"')
      .replace('uri "urn:primmel:vocab:"', 'uri "urn:other:vocab:"');
    const codes = diagnoseCanonicalLml(text).map(d => d.code);
    expect(codes).toContain('E-PROFILE-VERSION');
    expect(codes).toContain('E-PROFILE-NAMESPACE');
  });

  it('reports unknown profile classes and attributes', () => {
    const text = DOC.replace('primmel::Requirement {', 'primmel::NoSuchClass {')
      .replace('modality = "shall"', 'wobble = "x"');
    const codes = diagnoseCanonicalLml(text).map(d => d.code);
    expect(codes).toContain('E-PROFILE-CLASS-UNKNOWN');
    const attrDiags = diagnoseCanonicalLml(DOC.replace('modality = "shall"', 'wobble = "x"'));
    expect(attrDiags.map(d => d.code)).toContain('W-PROFILE-ATTR-UNKNOWN');
  });

  it('reports unresolved in-document references, but allows external collections', () => {
    const broken = DOC.replace('ref:(Limits.measuring_range_max)', 'ref:(Limits.missing)');
    expect(diagnoseCanonicalLml(broken).map(d => d.code)).toContain('E-PROFILE-REF-UNKNOWN');
    const external = DOC.replace('ref:(Limits.measuring_range_max)', 'ref:(Profiles.primmel)');
    expect(diagnoseCanonicalLml(external).map(d => d.code)).not.toContain('E-PROFILE-REF-UNKNOWN');
  });

  it('reports duplicate instance ids in a collection', () => {
    const dup = DOC.replace(
      'instances Limits {\n  instance "measuring_range_max" primmel::Limit {',
      'instances Limits {\n  instance "measuring_range_max" primmel::Limit {\n    uses = []\n  }\n\n  instance "measuring_range_max" primmel::Limit {',
    );
    expect(diagnoseCanonicalLml(dup).map(d => d.code)).toContain('E-PROFILE-DUPLICATE-ID');
  });

  it('validates the primmel::Profile manifest attributes', () => {
    const partial = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

instance "primmel" primmel::Profile {
  name = "primmel"
}
`;
    const manifestDiags = diagnoseCanonicalLml(partial).filter(d => d.code === 'E-PROFILE-MANIFEST');
    expect(manifestDiags.length).toBeGreaterThanOrEqual(5);
  });

  it('preserves foreign profiles with an explicit notice, not an error', () => {
    const diags = diagnoseCanonicalLml(MIXED);
    expect(diags.filter(d => d.severity === 'error')).toEqual([]);
    expect(diags.map(d => d.code)).toContain('I-PROFILE-FOREIGN-PRESERVED');
    const doc = parseCanonicalLml(MIXED);
    const foreign = doc.instances.find(i => i.typeName === 'selm::Document');
    expect(foreign?.kind).toBe('foreign');
    expect(foreign?.foreignProfile).toBe('selm');
  });

  it('reports legacy syntax inside a canonical LML document with a hint', () => {
    const mixed = `${DOC}\nsubject LoadCell {
}
`;
    const legacy = diagnoseCanonicalLml(mixed).filter(d => d.code === 'E-LEGACY-SYNTAX');
    expect(legacy).toHaveLength(1);
    expect(legacy[0]!.hint).toContain('primmel::Subject');
    expect(legacy[0]!.message).toContain('Legacy .prl construct');
  });

  it('documentDiagnostics returns migration hints for a legacy .prl document', () => {
    const diags = documentDiagnostics(LEGACY);
    expect(diags.length).toBeGreaterThanOrEqual(8);
    expect(diags.every(d => d.code === 'M-LEGACY-PRL')).toBe(true);
    expect(diags.some(d => d.message.includes('primmel::Subject'))).toBe(true);
  });
});

describe('97 — legacy .prl migration hints', () => {
  it('maps every legacy construct family to its canonical profile form', () => {
    const hints = legacyHints(LEGACY);
    const byConstruct = new Map(hints.map(h => [h.construct, h]));
    expect(byConstruct.get('subject')?.canonical).toContain('primmel::Subject');
    expect(byConstruct.get('requirement')?.canonical).toContain('primmel::Requirement');
    expect(byConstruct.get('map_profile')?.canonical).toContain('primmel::Map');
    expect(byConstruct.get('derive')?.canonical).toContain('primmel::Formula');
    expect(byConstruct.get('inv')?.canonical).toContain('primmel::Constraint');
    expect(byConstruct.get('package')?.canonical).toContain('primmel::Package');
    expect(byConstruct.get('document')?.canonical).toContain('primmel::Document');
    expect(byConstruct.get('ref')?.canonical).toContain('primmel::Ref');
    expect(legacyHintDiagnostics(LEGACY)[0]!.code).toBe('M-LEGACY-PRL');
  });
});

describe('97 — profile-aware completion', () => {
  it('completes requires, namespace keys and top-level constructs', () => {
    expect(canonicalCompletionContext('require "')).toEqual({ kind: 'require' });
    const reqs = canonicalCompletionItems({ kind: 'require' }, undefined).map(i => i.label);
    expect(reqs).toContain('primmel/1.0');
    expect(reqs).toContain('selm/1.0');

    expect(canonicalCompletionContext('namespace primmel {\n  ').kind).toBe('namespace-key');
    expect(canonicalCompletionItems({ kind: 'namespace-key' }, undefined).map(i => i.label))
      .toEqual(['uri', 'prefix']);

    const top = canonicalCompletionContext('');
    expect(top.kind).toBe('top-level');
    expect(canonicalCompletionItems(top, undefined).map(i => i.label)).toContain('lml "1.0"');
  });

  it('completes primmel profile classes after primmel::', () => {
    const ctx = canonicalCompletionContext('instance "x" primmel::');
    expect(ctx.kind).toBe('profile-class');
    const labels = canonicalCompletionItems(ctx, undefined).map(i => i.label);
    expect(labels).toContain('Requirement');
    expect(labels).toContain('Profile');
    expect(labels).toContain('Formula');
  });

  it('completes profile attributes inside an instance body, excluding used ones', () => {
    const before = `${DOC.slice(0, DOC.indexOf('    modality = "shall"'))}    `;
    const ctx = canonicalCompletionContext(before);
    expect(ctx.kind).toBe('attribute');
    if (ctx.kind === 'attribute') {
      expect(ctx.typeName).toBe('primmel::Requirement');
      expect(ctx.existing).toContain('id');
      expect(ctx.existing).toContain('name');
    }
    const labels = canonicalCompletionItems(ctx, parseCanonicalLml(DOC)).map(i => i.label);
    expect(labels).toContain('binds_to');
    expect(labels).toContain('limit');
    expect(labels).not.toContain('id');
  });

  it('completes enum values and references', () => {
    const valueCtx = canonicalCompletionContext(`${DOC.slice(0, DOC.indexOf('    modality = "shall"'))}    modality = `);
    expect(valueCtx.kind).toBe('value');
    expect(canonicalCompletionItems(valueCtx, parseCanonicalLml(DOC)).map(i => i.label))
      .toContain('"shall"');

    const collCtx = canonicalCompletionContext(`${DOC.slice(0, DOC.indexOf('ref:(Limits.'))}ref:(`);
    expect(collCtx.kind).toBe('ref-collection');
    const doc = parseCanonicalLml(DOC);
    expect(canonicalCompletions(`${DOC.slice(0, DOC.indexOf('ref:(Limits.'))}ref:(`, DOC).map(i => i.label))
      .toEqual(expect.arrayContaining(['Requirements', 'Limits']));

    const idCtx = canonicalCompletionContext(`${DOC.slice(0, DOC.indexOf('ref:(Limits.'))}ref:(Limits.`);
    expect(idCtx).toEqual({ kind: 'ref-id', collection: 'Limits' });
    expect(canonicalCompletionItems(idCtx, doc).map(i => i.label)).toContain('measuring_range_max');
  });
});

describe('97 — navigation and profile URIs', () => {
  it('resolves a reference to its definition and finds references back', () => {
    const doc = parseCanonicalLml(DOC);
    const refStart = DOC.indexOf('ref:(Limits.measuring_range_max)');
    const ref = referenceAtOffset(doc, refStart + 8);
    expect(ref).toMatchObject({ collection: 'Limits', id: 'measuring_range_max' });
    const def = definitionAtOffset(doc, refStart + 8);
    expect(def?.instance.collection).toBe('Limits');
    expect(def?.instance.id).toBe('measuring_range_max');
    expect(def?.span.line).toBe(20);

    const targetStart = DOC.indexOf('instance "measuring_range_max" primmel::Limit');
    const refs = referencesForOffset(doc, targetStart + 12);
    expect(refs).toHaveLength(1);
    expect(refs[0]!.collection).toBe('Limits');

    const atRef = referencesForOffset(doc, refStart + 8);
    expect(atRef).toHaveLength(1);
  });

  it('resolves profile URIs for primmel and foreign types', () => {
    const doc = parseCanonicalLml(MIXED);
    const reqStart = MIXED.indexOf('instance "req_a"');
    expect(profileUriAtOffset(doc, reqStart + 8)).toMatchObject({
      uri: 'urn:primmel:vocab:',
      typeName: 'primmel::Requirement',
      className: 'Requirement',
    });
    expect(profileUriForType(doc, 'selm::Document')).toBe(SELAGRAPH_PROFILE.uri);
    expect(profileUriForType(doc, 'primmel::Limit')).toBe(PRIMMEL_PROFILE.uri);
  });
});

describe('97 — canonical formatting', () => {
  it('canonicalises spacing and reaches a fixed point', () => {
    const messy = `lml "1.0"
require   "primmel/1.0"
namespace primmel { uri "urn:primmel:vocab:" prefix "primmel" }
instances Requirements {
instance "req_a" primmel::Requirement   {
      id='/req/a'
   modality =  "shall"
   binds_to = [ "a", "b" ]
  }
}
`;
    const once = formatCanonicalLml(messy);
    expect(once).toContain('lml "1.0"');
    expect(once).toContain('require "primmel/1.0"');
    expect(once).toContain('namespace primmel {\n  uri "urn:primmel:vocab:"\n  prefix "primmel"\n}');
    expect(once).toContain('    id = "/req/a"');
    expect(once).toContain('    binds_to = ["a", "b"]');
    expect(formatCanonicalLml(once)).toBe(once);
    expect(once.endsWith('\n')).toBe(true);
  });

  it('preserves comments: leading, inside, trailing and between constructs', () => {
    const commented = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

// the requirement block
instances Requirements {
  // leading comment
  instance "req_a" primmel::Requirement {
    // inside comment
    id = "/req/a" // trailing comment
    modality = "shall"
  }
}
`;
    const out = formatCanonicalLml(commented);
    expect(out).toContain('// the requirement block');
    expect(out).toContain('// leading comment');
    expect(out).toContain('// inside comment');
    expect(out).toContain('// trailing comment');
    expect(out).toMatch(/id = "\/req\/a" \/\/ trailing comment/);
    expect(formatCanonicalLml(out)).toBe(out);
  });

  it('preserves foreign-profile blocks byte-for-byte and reports them', () => {
    const result = formatCanonicalLmlDetailed(MIXED);
    expect(result.formatted).toBe(true);
    const doc = parseCanonicalLml(MIXED);
    const foreign = doc.instances.find(i => i.kind === 'foreign')!;
    const raw = MIXED.slice(foreign.span.start, foreign.span.end);
    expect(result.foreignBlocks).toContain(raw);
    expect(result.foreignBlocks).toEqual(foreignProfileBlocks(MIXED));
    expect(result.text).toContain(raw);
    expect(result.text).toContain('      title = "Weird   spacing preserved"');
    expect(foreignProfileBlocks(MIXED)).toContain(raw);
    expect(formatCanonicalLml(result.text)).toBe(result.text);
  });

  it('leaves legacy .prl text to the legacy formatter', () => {
    const result = formatCanonicalLmlDetailed(LEGACY);
    expect(result.formatted).toBe(false);
    expect(result.text).toBe(LEGACY);
  });

  it('reports a canonical LML status line with the kernel dependency', () => {
    const status = canonicalLmlStatus(DOC);
    expect(status).toContain('canonical LML primmel/1.0');
    expect(status).toContain('2 instances');
    expect(status).toContain('kernel canonical parser pending');
  });
});
