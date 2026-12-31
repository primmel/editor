# Canonical LML profile demo

The canonical LML examples for Primmel Studio (editor issue #97):

- `profile.lml` — the `primmel::Profile` manifest (name, version,
  namespace `primmel`, URI `urn:primmel:vocab:`, evaluator
  `urn:primmel:evaluator:ocl`, constructs).
- `package.primmel` — the `primmel::Package` manifest (canonical LML).
- `model/load-cell.lml` — a canonical LML model: attributes, subject,
  structured expressions (`primmel::Formula`, `primmel::Constraint`,
  `primmel::ExpressionNode`, `primmel::InputBinding`), requirements,
  limits and quantities.
- `foreign-profile.lml` — a mixed `primmel` + `selm` document; the
  formatter preserves the `selm` namespace and instances byte-for-byte.
- `legacy-model.prl` — a legacy `.prl` input for the migration hints.

Open any `.lml` file with the Studio's **Open** button: the editor
switches to the `primmel-lml` language mode with profile completion,
diagnostics (`E-PROFILE-*`, `I-PROFILE-FOREIGN-PRESERVED`), go-to
definition / references for `ref:(...)`, canonical formatting and
legacy migration hints. See [`docs/canonical-lml.md`](../../docs/canonical-lml.md).

**Kernel dependency:** the installed `@primmel/primmel` kernel owns the
legacy `.prl` parser. The canonical LML kernel API (`load`/`dump`/`fmt`/
`validateProfile` over canonical LML profile documents) is pending in
`primmel/primmel-ts#324`–`#327`; the editor's canonical LML language
service implements the contract locally (`src/lib/canonical-lml.ts`)
and records the dependency in `src/lib/kernel-canonical.ts`.
