// ─────────────────────────────────────────────────────────────────────
// The kernel dependency seam for canonical LML (primmel/editor#97).
//
// `@primmel/primmel` ^1.21.87 implements the legacy .prl parser,
// serializer and validator (`load` / `dump` / `validate`). The
// canonical LML kernel surface — canonical LML parse/serialize/format
// and the published `primmel` profile model package — lands in
// primmel/primmel-ts#324–#327 (canonical LML interchange program,
// umbrella primmel/spec#108).
//
// Until that surface is published, the editor owns the canonical LML
// language service locally in `canonical-lml.ts` and exposes this
// status so the UI and docs state the dependency honestly. When the
// kernel ships, the swap is one seam: `load` / `dump` / `fmt` /
// `validateProfile` imported from `@primmel/primmel` replace the
// structural parser behind the same exported function names.
// ─────────────────────────────────────────────────────────────────────

/** The canonical LML contract the editor expects from the kernel. */
export interface CanonicalKernelContract {
  /** Parse canonical LML (core + the `primmel` profile) into the AST. */
  load: (text: string) => unknown;
  /** Emit canonical LML from the AST (deterministic fixed point). */
  dump: (ast: unknown) => string;
  /** Format canonical LML, preserving foreign-profile data. */
  fmt: (text: string) => string;
  /** Validate a profile manifest + document profiles. */
  validateProfile: (text: string) => readonly unknown[];
}

export interface CanonicalKernelStatus {
  /** True while the kernel canonical LML API is pending upstream. */
  pending: boolean;
  /** The upstream implementation issue. */
  issue: string;
  /** The related upstream issues of the canonical LML program. */
  relatedIssues: readonly string[];
  /** The expected kernel surface. */
  contract: readonly string[];
  /** A one-line explanation for the UI / docs. */
  note: string;
}

export const KERNEL_CANONICAL_LML: CanonicalKernelStatus = {
  pending: true,
  issue: 'primmel/primmel-ts#324',
  relatedIssues: [
    'primmel/primmel-ts#324', // PARG/parser/serializer to canonical LML
    'primmel/primmel-ts#325', // profile model package + capability manifest
    'primmel/primmel-ts#326', // expressions/limits/checks/quantities structures
    'primmel/primmel-ts#327', // corpus + foreign-profile fixtures
  ],
  contract: [
    'load(text) -> AST for canonical LML profile documents',
    'dump(ast) -> canonical LML (fixed point)',
    'fmt(text) -> canonical formatting preserving foreign profiles',
    'validateProfile(text) -> structured profile diagnostics',
  ],
  note:
    'The editor canonical LML/profile language service implements the ' +
    'interchange contract locally; the kernel canonical LML API is ' +
    'pending in primmel/primmel-ts#324–#327 and is the one seam to swap.',
};

export function kernelCanonicalLmlStatus(): CanonicalKernelStatus {
  return KERNEL_CANONICAL_LML;
}
