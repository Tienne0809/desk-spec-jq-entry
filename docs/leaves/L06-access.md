# L06-access: `.foo`, `."foo"`, `.[e]` and slices `.[a:b]`

Weight 5, layer eval, parent L04-basics. Main file `src/eval/access.js`; tests in
`test/L06-access.test.js`. This leaf is the first landing after G01-pipeline whose cases the desk can
credit: its parent has landed (head `9c8ea8b`), its wave (1) is posted, and every other open wave-1 leaf
of weight 5 or more (L16-def, L26-paths) still waits on parents that have not landed.

## What it registers

- Syntax: prefix `field` (a term that starts `.foo`), postfix `field` (a `.foo` after a term), postfix
  `[` (a bracket index or slice) and postfix `dotstring` (a `."..."` after a term, the `.` already read).
- Nodes: `Index` (`{target, key, optional?}`) and `Slice` (`{target, from, to, optional?}`, a null bound
  for an open end).
- Shared exports: `indexValue(value, key)` and `sliceValue(value, from, to)`, which the leaves below
  (L08-collections, L09-additive, L26-paths, …) import.

The parse functions take one `?` straight after the field, the bracket or the string and set the node's
`optional` flag, as jq's grammar does (`INDEX_OPT`, `EACH_OPT`): an optional step drops only the error the
step itself raises, never an error of the term before it or of the key or the bounds, which are evaluated
first and propagate.

## How it answers

The evaluators run the key (or the bounds, the start outermost) on the term's input before the term, so
the key's outputs are outermost and the term's fastest: `(.a, .b)[(0, 1)]` on
`{"a":[10,11],"b":[20,21]}` is `10, 20, 11, 21`, as jq orders it.

`indexValue` is jq-1.8.2's `jv_get`:

- a string key reads an object's field (null when absent) and answers null on null;
- a number key reads an array's element: the double is converted as C's `(int)` cast converts it
  (truncation toward zero; a NaN or a value outside int's range becomes the indefinite -2^31), a negative
  counts back from the end, and outside the array is null; on null it answers null;
- an array key answers the positions of that sub-array in an array, overlapping, in order (`[]` for an
  empty sub-array), compared with jq's equality;
- an object key is a slice spec: its `start` and `end` must both be present and each a number or null,
  else the slice error below;
- every other pairing raises `Cannot index <type> with <type> (<key>)`, the key quoted as `dumpTrunc`
  quotes it — jq-1.8.2's `Cannot index %s with %s (%s)`.

`sliceValue` is jq's `jv_slice`: null slices to null whatever the bounds; an array or a string (by code
points) clamps both bounds into its length, a negative counting back first, the start rounding down and
the end rounding up (`[1.5:2.5]` of `[10,20,30,40]` is `[20,30]`); a bound that is present and neither a
number nor null raises `Array/string slice indices must be integers`; and any other value meets the
`{start, end}` object a slice compiles to, so `1 | .[0:2]` raises
`Cannot index number with object ({"start":0,"end":2})`.

## Checking

- `node tools/run.mjs --cases examples` on the merged tree: every example whose `needs` are within
  G01-pipeline and this leaf passes, and no example that passed on the head regresses.
- A differential run of some 1,900 generated `(filter, input)` pairs against the jq binary: outputs and
  error presence agree everywhere both can run; the pairs that cannot run yet are the ones whose filters
  need a leaf that has not landed (a unary `-`, an array or object constructor, `true`/`false`/`null` as
  a key, `.[]`).
