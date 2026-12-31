# Changelog

## Unreleased

### Added

- Canonical LML profile language support (`primmel/editor#97`): the
  `primmel-lml` Monaco language mode, profile-aware diagnostics
  (`E-PROFILE-*`, `I-PROFILE-FOREIGN-PRESERVED`), profile class and
  attribute completion, go-to-definition and find-references for
  `ref:(Collection.id)`, hover profile URIs, and canonical formatting
  that preserves comments and foreign-profile blocks byte-for-byte.
- Legacy `.prl` migration hint markers naming the canonical LML profile
  form for each legacy construct.
- `.lml` file acceptance in the code editor, save, import, diff and mapper
  file pickers; canonical LML mode in the model store (the legacy AST
  stays on the last parseable document while the kernel canonical LML
  parser is pending).
- Canonical LML demo documents under `demo/canonical-lml/` and the user
  guide page `docs/canonical-lml.md`.
- Kernel canonical LML dependency seam (`src/lib/kernel-canonical.ts`)
  documenting the pending kernel API (`primmel/primmel-ts#324`–`#327`).

The release version is the owner's decision. Swapping the local
canonical LML language service for the kernel canonical LML API
follows when that API is published.
