# Canonical LML and the Primmel profile

Primmel is a **canonical LML profile**: the LML core grammar is
unchanged, and every Primmel-greater construct (subject, requirement,
limit, formula, constraint, process, form, verdict, evidence, passport,
map, ...) is a standard LML instance of a class in the `primmel`
namespace (URI `urn:primmel:vocab:`, profile version `1.0`). A model
file is a `.lml` document; the package manifest (`package.primmel`) is
a `primmel::Package` instance.

Primmel Studio edits and reviews both surfaces:

- **canonical LML profile documents** (`.lml`, `package.primmel`) — the
  interchange form;
- **legacy `.prl` documents** — accepted during the migration window,
  with migration hints marking every legacy construct and naming its
  canonical form.

## A canonical LML document

```lml
lml "1.0"
require "primmel/1.0"

namespace primmel {
  uri "urn:primmel:vocab:"
  prefix "primmel"
}

instances Requirements {
  instance "measuring_range_max" primmel::Requirement {
    id = "/req/metrological/measuring-range-max"
    name = "Maximum load of the measuring range"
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
```

The profile class catalog (`src/lib/canonical-lml.ts`) mirrors the
`primmel` profile model: `Profile`, `Capability`, `Package`, `Subject`,
`AttributeDefinition`, `Requirement`, `Limit`, `Formula`, `Constraint`,
`ExpressionNode`, `InputBinding`, `Output`, `QuantityValue`, `Ref`,
`Document`, `Fragment`, `Sentence`, `Map`, `MapPair`, `Text`,
`Spelling`, `Process`, `Form`, `Verdict`, `EvidenceRecord`, `Passport`,
`Endpoint`, `ServeBinding`, `Monitor`, `Check`, `AllowlistEntry`,
`Projection`, `DiscrepancyRecord`, and the remaining classes.

## Language services

With a canonical LML document open, the code editor switches to the
`.lml` language mode (`src/lib/monaco-lml.ts`):

| Service | What it does |
|---|---|
| highlighting | LML core keywords, strings, comments, `primmel::` profile types, foreign profile types (`selm::`), `ref:(...)` references |
| completion | top-level constructs and the document prologue; profile classes after `primmel::`; the profile class's attributes inside an instance body (excluding already-written attributes); enum values after `=`; reference collections inside `ref:(` and instance ids after `ref:(Collection.`; `uri`/`prefix` inside a namespace block; profile requires (`primmel/1.0`, `selm/1.0`) |
| diagnostics | profile-aware markers `E-LML-PROLOGUE`, `E-PROFILE-REQUIRE`, `E-PROFILE-NAMESPACE`, `E-PROFILE-VERSION`, `E-PROFILE-CLASS-UNKNOWN`, `E-PROFILE-MANIFEST`, `E-PROFILE-REF-UNKNOWN`, `E-PROFILE-DUPLICATE-ID`, `W-PROFILE-ATTR-UNKNOWN`, `E-LEGACY-SYNTAX` (legacy construct inside a canonical document), `W-PROFILE-NAMESPACE-UNDECLARED`, and the informational `I-PROFILE-FOREIGN-PRESERVED` |
| go-to definition | a `ref:(Collection.id)` resolves to the instance it names |
| find references | every `ref:(...)` that resolves to the instance under the cursor |
| hover | the instance type and its profile URI (`urn:primmel:vocab:Requirement`) |
| formatting | canonical LML: one attribute per line, normalized spacing and quotes, long lists/maps broken with aligned indentation; comments preserved (leading, inside, trailing); **foreign-profile blocks preserved byte-for-byte** |

The Format button runs the canonical LML formatter for `.lml` documents
and the kernel's legacy serializer for `.prl` documents. Canonical
formatting is a fixed point: formatting the output again produces
identical bytes.

## Foreign-profile preservation

A document may carry profiles Primmel does not own, such as Selagraph's
`selm` profile (`https://www.selagraph.org/ns/selm#`). Studio parses,
completes and navigates the Primmel nodes, shows an informational
`I-PROFILE-FOREIGN-PRESERVED` notice for the foreign profile, and
re-emits the foreign namespace declaration and instances unchanged when
it formats the document. Execution of foreign semantics is delegated or
refused, never silently interpreted; the editor never rewrites foreign
profile data.

## Legacy `.prl` migration hints

Opening a legacy `.prl` document works through the kernel as before,
and the editor adds informational migration hint markers naming the
canonical LML form for each legacy construct:

| Legacy `.prl` | Canonical LML profile form |
|---|---|
| `subject LoadCell { ... }` | `instance "load_cell" primmel::Subject { ... }` |
| `requirement /req/... { ... }` | `instance "..." primmel::Requirement { id = "/req/..." ... }` |
| `process name { ... }` | `instance "name" primmel::Process { ... }` |
| `package { ... }` | `instance "<id>" primmel::Package { ... }` in `package.primmel` |
| `map_profile StdS { ... }` | `instance "std_s" primmel::Map { ... }` with `primmel::MapPair` instances |
| `data_class Foo { ... }`, `class Foo#data` | standard LML `class Foo { attribute ... }` |
| `derive e_l on LoadCell { ... }` | `instance "e_l" primmel::Formula { context = "LoadCell" stereotype = "derive" ... }` |
| `inv name on LoadCell { ... }` | `instance "name" primmel::Constraint { ... }` |
| `document R60-1 { ... }` | `instance "r60_1" primmel::Document { ... }` in `fragments/` |
| `ref predicate "urn:..."` | `instance "..." primmel::Ref { predicate = "..." target = "urn:..." }` |
| `variable`, `table`, `check`, `allowlist_entry`, `projection`, `endpoint`, `serve`, `monitor`, `text`, `instance X of Y` | the matching `primmel::*` profile instance |

The same hints appear as `E-LEGACY-SYNTAX` errors if a legacy construct
is pasted into a canonical `.lml` document. The migration is also
documented in Volume I, chapters 19 and 20 of the Primmel documentation.

## Kernel dependency (pending canonical LML API)

The installed kernel (`@primmel/primmel` 1.21.87) owns the legacy `.prl`
parser, serializer and validator (`load` / `dump` / `validate`). Its
canonical LML surface — parsing and emitting canonical LML profile
documents, formatting, profile-manifest validation and the published
`primmel` profile model package — is tracked in
`primmel/primmel-ts#324`–`#327` (canonical LML interchange program,
umbrella `primmel/spec#108`).

Until that kernel surface ships, the editor implements the contract
locally in `src/lib/canonical-lml.ts`; `src/lib/kernel-canonical.ts`
records the pending status, the expected kernel contract
(`load`/`dump`/`fmt`/`validateProfile`) and the related issues. While a
canonical `.lml` document is being edited, the text, diagnostics,
completion, navigation and formatting run through the canonical LML
language service, and the legacy AST/canvas stays on the last
parseable legacy document (the kernel cannot parse `.lml` yet). When
the kernel canonical LML API lands, the swap is one seam: replace the
structural parser calls in `src/lib/canonical-lml.ts` with the kernel
exports behind the same function names.

## Demo documents

`demo/canonical-lml/` contains the runnable examples:

- `profile.lml` — the `primmel::Profile` manifest;
- `package.primmel` — a canonical LML package manifest;
- `model/load-cell.lml` — subject, attributes, structured expressions,
  requirements, limits and quantities;
- `foreign-profile.lml` — mixed `primmel` + `selm` document preserved by
  the formatter;
- `legacy-model.prl` — a legacy input for the migration hints.

Open any of them with the editor's **Open** button (`.lml` and `.prl`
are both accepted).
