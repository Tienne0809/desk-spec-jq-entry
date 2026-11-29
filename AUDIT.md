# AUDIT — desk-spec-jq-20261127, finding L06-access

## The finding

- Campaign `spec-jq` (a jq 1.8.2 clone in plain JavaScript), round of Saturday 28 November 2026,
  $200 over 50 places, entries close 2026-12-01T19:00:00Z. Entry fee: none.
- Finding: leaf **L06-access** (weight **5**), built on campaign head
  `9c8ea8b84ee7758f0e39f7ea0bfd8e36008db613` of `makedotfun/spec-jq`, the head `desk next` named.
- Files sent (3, all inside the leaf's owned paths): `src/eval/access.js`,
  `test/L06-access.test.js`, `docs/leaves/L06-access.md`. No `src/core/` change, no other leaf's file.

## How credit is computed (from competition.yaml / DESIGN.md / design/dag.json)

- Points are the weights of the leaves the desk credits to the account from submissions received inside
  the round. A leaf's credit goes to the **first valid build by receipt** across the whole campaign; a
  later valid build of the same leaf is a duplicate and scores nothing (and is no refused check).
- A build is valid when every hidden case of the leaf newly passes against jq 1.8.2's outputs, no case
  the head already passed fails, the leaf's parents have all landed, every file is the leaf's own or the
  shared core's, the code quality gate passes, and the leaf weighs at least 2. L06 weighs 5.
- Hidden cases are posted by wave; **wave 1 is posted** (L01–L20). L06 is wave 1.
- Rank: points, then fewer refused checks, then earlier receipt of the final submission. The final
  re-checks every credit; a credit that fails is removed and the next valid build by receipt takes it.

## Campaign state measured before building

- `desk next --campaign spec-jq`: open campaign, no unit to lease; allowed paths `src/**/*.js`,
  `test/**/*.js`, `docs/leaves/*.md`, `docs/perf/*.md`; open unit
  `01a213e6-23d0-744a-ab57-39b40f95fa90`; head `9c8ea8b8…`.
- The head's own log and the repo's `MANIFEST.jsonl` show exactly one landing so far: **G01-pipeline**
  (L01-api, L02-lexer, L03-parser, L04-basics; group weight 8), credited 2026-11-28T19:55:30Z.
- Open leaves whose parents have all landed: L05-vars (2), **L06-access (5)**, L07-iterate (2),
  L12-call (3). The other weight-5 leaves (L16-def, L26-paths) still wait on unlanded parents, so a
  build of either now would be refused `out_of_scope` and charged as a refused check. **L06-access is
  the highest-weight leaf the desk can credit right now.**

## Legitimate edges used

1. **Leaf choice by the credit rules, not by taste**: the maximum-weight leaf whose parents have landed
   and whose wave is posted, taken while it is still uncredited — credit is by receipt, so an early
   valid build is worth more than a later perfect one.
2. **Free local rehearsal**: the design gives every entrant `tools/run.mjs` and the public examples and
   states a local run starts no check and never counts. The build was rehearsed locally (examples plus a
   differential run against the jq binary) so the desk's first look is at a build already known to
   answer like jq — protecting the account's refused-check count, which is both the board's tie-break
   and a limit on how many checks the account may start.
3. **Exactly one leaf, three files**: the submission cannot be refused `not_isolated` (two leaves at
   once) or `out_of_scope` (a file outside the leaf's paths); it touches no core file, so it cannot
   regress a landed leaf through a shared change.
4. **Nothing special-cased**: the implementation computes jq's answers from the values alone (no lookup
   of inputs, no reading of case files, no branch on a filter's text), as the rules require.

## Local verification (before the desk sees it)

- `node tools/run.mjs --cases examples` on the head: 7 of 444 examples pass. With this leaf laid over:
  14 pass — all 7 of `examples/L06-access.json` newly pass — and **0 regress**. No example whose
  `needs` lie within G01-pipeline + L06-access fails.
- `node test/L06-access.test.js`: passes (fields, string/number/array/object keys, slices, optional
  forms, jq's exact error messages).
- Differential run against the jq binary: 1,916 generated `(filter, input)` pairs over the access
  surface. Everywhere both implementations can run, outputs and error presence agree; the only text
  differences against the machine's jq 1.7 are the error-message format changes jq 1.8.2 itself made
  (this build follows DESIGN.md's jq-1.8.2 wording, `Cannot index %s with %s (%s)` with the key quoted by
  `dumpTrunc`). The pairs that cannot run yet are exactly those whose filters need a leaf that has not
  landed (unary `-` is L09, array/object constructors are L08, `true`/`false`/`null` keys are L12, `.[]`
  is L07) — no hidden case of L06 can use them either, since a case's constructs are bounded by the
  leaves it needs.
