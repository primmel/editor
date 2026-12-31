#!/bin/bash
# ─────────────────────────────────────────────────────────────────────
# The e2e suite (TODO.editor/19) — every leg, in order, against the
# dev server (npm run dev on :5173; override with E2E_BASE when the
# port is taken). Any leg's failure stops the run.
# ─────────────────────────────────────────────────────────────────────
set -euo pipefail
cd "$(dirname "$0")/.."

# E2E_VIEWPORT=mobile runs every leg at 390x844 (TODO.editor/51's R5,
# the third pass: the full suite at BOTH widths, not a sample).
E2E_VIEWPORT="${E2E_VIEWPORT:-desktop}"
echo "viewport: $E2E_VIEWPORT"

for leg in \
  leg1-create-edit-serialize \
  palette-smoke \
  inspector-smoke \
  data-editors-smoke \
  pages-smoke \
  mapper-smoke \
  coverage-smoke \
  multi-map-smoke \
  document-smoke \
  automap-smoke \
  diff-smoke \
  simulation-smoke \
  monaco-smoke \
  canonical-lml-smoke \
  new-model-smoke \
  data-section-smoke \
  comments-smoke \
  measurement-smoke \
  import-smoke \
  plugin-smoke \
  capability-walk \
  r7-smoke \
  oiml-cs-smoke \
  scale-smoke \
  save-smoke \
  package-smoke \
  comment-save-smoke \
  viewer-smoke \
  twin-smoke \
  api-source-smoke \
  workspace-data-smoke \
  responsive-smoke \
  canvas-touch-smoke \
  page-switch-smoke \
  ui-surfaces-smoke \
  undo-smoke \
  data-flow-smoke \
  readings-smoke \
  analysis-smoke \
  document-sdc-smoke \
  v3-terms-smoke \
  v3-constraints-smoke \
  v3-calculations-smoke \
  v3-tables-smoke \
  v3-state-machines-smoke \
  v3-test-ordering-smoke \
  v3-subjects-smoke \
  v3-compliance-smoke \
  v3-subject-chain-smoke \
  v3-vocabulary-smoke \
  v3-quantities-smoke \
  v3-reference-materials-smoke \
  v3-instruments-smoke \
  v3-conformance-classes-smoke \
  v3-instances-smoke \
  v3-twin-smoke \
  v3-registries-smoke \
  v3-governance-smoke \
  v3-compliance-seams-smoke \
  v3-forms-smoke \
  workspace-smoke \
  check-smoke \
  layers-smoke \
  copy-up-smoke \
  edition-smoke
do
  echo "── $leg"
  npx tsx "e2e/$leg.ts" | tail -1
done

echo "ALL E2E LEGS GREEN"
