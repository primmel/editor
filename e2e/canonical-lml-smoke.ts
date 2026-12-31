import puppeteer from 'puppeteer'

// ─────────────────────────────────────────────────────────────────────
// primmel/editor#97 — the canonical LML profile mode end to end:
//   1. an .lml document loads with the canonical LML language mode
//      (no kernel parse error; status line names the profile/dependency);
//   2. formatting canonicalises owned data, preserves comments and keeps
//      foreign-profile blocks byte-for-byte (fixed point);
//   3. unresolved references produce profile-aware error markers;
//   4. a legacy .prl document stays on the legacy mode with migration
//      hint markers.
// ─────────────────────────────────────────────────────────────────────

const VP = (process.env.E2E_VIEWPORT === 'mobile') ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1440, height: 950 }
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport(VP)
page.on('pageerror', e => console.log('PAGEERROR:', String(e)))
await page.goto(process.env.E2E_BASE ?? 'http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await new Promise(r => setTimeout(r, 2500))

const fail = async (why: string) => {
  console.log('CANONICAL-LML FAILED:', why)
  await browser.close()
  process.exit(1)
}

// 1. Mount Monaco (the Code tab).
await page.evaluate(`(() => {
  const btns = Array.from(document.querySelectorAll('button'))
  btns.find((b) => b.textContent.trim() === 'Code')?.click()
})()`)
// The Code tab mounts Monaco asynchronously (the dev hook lands when the
// editor is created); poll for it instead of a fixed sleep.
let editorReady = false
for (let i = 0; i < 60; i++) {
  editorReady = await page.evaluate(`!!window.__editor`)
  if (editorReady) break
  await new Promise(r => setTimeout(r, 500))
}
if (!editorReady) await fail('the Monaco editor hook never appeared')
await new Promise(r => setTimeout(r, 800))

const CANONICAL = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

instances Requirements {
  instance "measuring_range_max" primmel::Requirement {
    id = "/req/metrological/measuring-range-max"
    modality = "shall"
    limit = ref:(Limits.measuring_range_max)
  }
}

instances Limits {
  instance "measuring_range_max" primmel::Limit {
    uses = ["sample.test_context.d_max", "model.parameters.e_max"]
  }
}
`

await page.evaluate(`(() => { window.__stores.model.loadText(${JSON.stringify(CANONICAL)}) })()`)
await new Promise(r => setTimeout(r, 1200))
let state = await page.evaluate(`(() => {
  const m = window.__stores.model
  return {
    canonical: m.canonicalLml,
    parseError: m.parseError,
    errorBar: !!document.querySelector('.error-bar'),
    language: window.__editor?.getModel?.()?.getLanguageId?.() ?? null,
    status: document.querySelector('.success-bar')?.textContent ?? '',
    value: window.__editor?.getValue?.() ?? '',
  }
})()`)
console.log('canonical load:', JSON.stringify({ ...state, value: state.value.length, status: state.status.trim() }))
if (!state.canonical) await fail('the canonical LML document was not accepted as canonical mode')
if (state.parseError || state.errorBar) await fail('a canonical LML document showed a kernel parse error')
if (state.language !== 'primmel-lml') await fail(`expected the primmel-lml language mode, got ${state.language}`)
if (!state.status.includes('canonical LML')) await fail('the status line did not name canonical LML')
if (!state.status.includes('primmel-ts#324')) await fail('the status line did not state the pending kernel dependency')
if (state.value !== CANONICAL) await fail('the editor value does not match the canonical document')

// 2. Formatting: canonical spacing, comments preserved, foreign block
//    byte-for-byte, fixed point.
const MESSY = `lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

namespace selm {
  uri "https://www.selagraph.org/ns/selm#"
  prefix "selm"
}

// keep this comment
instances Requirements {
  // leading comment
instance "req_a" primmel::Requirement   {
  id = "/req_a"
   modality   =   "shall"
  }
}

instances SelagraphDocuments {
  instance "doc" selm::Document {
    id = "doc"
        title = "kept   verbatim"
  }
}
`
await page.evaluate(`(() => { window.__stores.model.loadText(${JSON.stringify(MESSY)}) })()`)
await new Promise(r => setTimeout(r, 600))
await page.evaluate(`(() => { window.__stores.model.format() })()`)
await new Promise(r => setTimeout(r, 900))
state = await page.evaluate(`(() => {
  const m = window.__stores.model
  const once = m.rawText
  m.format()
  return {
    canonical: m.canonicalLml,
    comment: once.includes('// keep this comment') && once.includes('// leading comment'),
    spacing: once.includes('modality = "shall"'),
    foreignBytes: once.includes('        title = "kept   verbatim"'),
    fixedPoint: once === m.rawText,
    editorSynced: window.__editor?.getValue?.() === m.rawText,
  }
})()`)
console.log('format:', JSON.stringify(state))
if (!state.canonical) await fail('formatting left canonical mode')
if (!state.comment) await fail('formatting dropped a comment')
if (!state.spacing) await fail('formatting did not canonicalise spacing')
if (!state.foreignBytes) await fail('formatting changed the foreign-profile block bytes')
if (!state.fixedPoint) await fail('canonical formatting is not a fixed point')
if (!state.editorSynced) await fail('the editor did not sync to the formatted text')

// 3. Profile-aware diagnostics: an unresolved reference marks an error.
const BAD = CANONICAL.replace('ref:(Limits.measuring_range_max)', 'ref:(Limits.missing)')
await page.evaluate(`(() => { window.__stores.model.loadText(${JSON.stringify(BAD)}) })()`)
await new Promise(r => setTimeout(r, 400))
// Monaco virtualises off-viewport lines: scroll the unresolved reference
// (line 13) into view before reading the squiggle decorations from the DOM.
await page.evaluate(`(() => {
  const ed = window.__editor
  ed.setPosition({ lineNumber: 13, column: 20 })
  ed.revealLineInCenter(13)
})()`)
await new Promise(r => setTimeout(r, 1200))
state = await page.evaluate(`(() => ({
  parseError: window.__stores.model.parseError,
  markers: document.querySelectorAll('.monaco-editor .squiggly-error').length,
  status: document.querySelector('.success-bar')?.textContent ?? '',
}))()`)
console.log('diagnostics:', JSON.stringify(state))
if (state.parseError) await fail('the bad canonical document produced a kernel parse error')
if (state.markers === 0) await fail('the unresolved reference produced no error marker')
if (!state.status.includes('error')) await fail('the status line did not report the diagnostic error')

// 4. Legacy .prl stays on the legacy language mode with migration hints.
const LEGACY = `root Root

version "v1.0.0-dev1"

metadata {
  title "T"
  schema "Primmel 0.1"
  namespace "N"
}

subject LoadCell {
  is { metadata { name "Load cell" } }
}
`
await page.evaluate(`(() => { window.__stores.model.loadText(${JSON.stringify(LEGACY)}) })()`)
await new Promise(r => setTimeout(r, 1600))
state = await page.evaluate(`(() => ({
  canonical: window.__stores.model.canonicalLml,
  parseError: window.__stores.model.parseError,
  language: window.__editor?.getModel?.()?.getLanguageId?.() ?? null,
  hints: document.querySelectorAll('.monaco-editor .squiggly-info, .monaco-editor .squiggly-warning').length,
  status: document.querySelector('.success-bar')?.textContent ?? '',
}))()`)
console.log('legacy hints:', JSON.stringify(state))
if (state.canonical) await fail('a legacy .prl document was misclassified as canonical LML')
if (state.parseError) await fail('the legacy fixture did not parse with the kernel')
if (state.language !== 'primmel') await fail(`expected the legacy primmel language mode, got ${state.language}`)
if (state.hints === 0) await fail('legacy .prl showed no migration hint markers')

console.log('CANONICAL-LML OK')
await browser.close()
process.exit(0)
