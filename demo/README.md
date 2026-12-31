# The Primmel Studio demos

Worked examples of real models built with Primmel Studio.

## [canonical-lml](canonical-lml/)

The canonical LML profile examples: the `primmel::Profile` manifest,
the `primmel::Package` manifest, a model with subjects, requirements,
limits, structured expressions and quantities, a mixed `primmel` +
`selm` document proving foreign-profile preservation in the formatter,
and a legacy `.prl` input for the migration hints. The kernel canonical
LML parser is pending `primmel/primmel-ts#324`–`#327`; the editor's
language services implement the contract locally (see
[`docs/canonical-lml.md`](../docs/canonical-lml.md)).

## [r7-clinical-thermometer](r7-clinical-thermometer/)

OIML R 7 (1979) — Clinical thermometers (mercury-in-glass, with
maximum device): the complete tutorial model — subject, requirements
with clause URNs, conformance tests, the simulatable verification
workflow, and the doc map back onto the source document. The dual
demo with the [smart-r60
classroom](https://github.com/oimlsmart/smart-r60): r60 teaches the
methodology; R 7 proves you can apply it.
