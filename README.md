# desk-spec-jq-entry

Entry for make.fun's "jq in JavaScript desk round: Saturday 28 November 2026"
(campaign `spec-jq`, pot $200 in USDC). The entry itself is `DESK.json`; the work is one finding of the
campaign's design, sent to the campaign desk from this tree.

## The finding: L06-access (weight 5)

`.foo`, `."foo"`, `.[e]` and slices `.[a:b]` on arrays, strings and null, each with its optional `?`
form — built on the campaign head named by `desk next`, with G01-pipeline (its only parent chain)
already landed.

- `src/eval/access.js` — the leaf: its parse functions (prefix/postfix `field`, postfix `[`,
  `dotstring`), the `Index` and `Slice` evaluators, and the shared exports `indexValue` / `sliceValue`.
- `test/L06-access.test.js` — the leaf's tests: `node test/L06-access.test.js` (needs the campaign tree
  around it; it imports `../src/index.js`).
- `docs/leaves/L06-access.md` — what the leaf registers and how it answers.
- `AUDIT.md` — how the campaign credits a leaf, the campaign state measured before building, and the
  local verification this build went through.

## Run it

In the campaign repository (`makedotfun/spec-jq`) with this leaf's files laid over the head:

```sh
node tools/run.mjs --cases examples --out /tmp/result.json
node test/L06-access.test.js
```
