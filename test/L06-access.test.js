// L06-access tests: `.foo`, `."foo"`, `.[e]`, slices and their optional forms, run against src/index.js.
// A test throws on the first mismatch, so `node test/L06-access.test.js` fails loudly and passes silently.

import { jq } from '../src/index.js';

function run(filter, input) {
  const outputs = [];
  try {
    for (const value of jq(filter, input)) outputs.push(value);
    return { outputs };
  } catch (err) {
    if (err && err.name === 'JqCompileError') return { outputs, compile: true };
    if (err && err.name === 'JqError') return { outputs, error: err.value };
    throw err;
  }
}

function same(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => same(item, b[i]));
  }
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => same(a[k], b[k]));
  }
  return a === b;
}

function check(filter, input, expected) {
  const got = run(filter, input);
  if (!same(got, expected)) {
    throw new Error(`${filter} on ${JSON.stringify(input)}: got ${JSON.stringify(got)}, want ${JSON.stringify(expected)}`);
  }
}

const out = (outputs) => ({ outputs });
const err = (error) => ({ outputs: [], error });

// Fields and string keys.
check('.foo', { foo: 42, bar: 43 }, out([42]));
check('.foo.bar', { foo: { bar: 42 } }, out([42]));
check('.missing', { a: 1 }, out([null]));
check('."foo"', { foo: 7 }, out([7]));
check('.["foo"]', { foo: 7 }, out([7]));
check('.foo', null, out([null]));
check('.foo', [1, 2], err('Cannot index array with string ("foo")'));
check('.foo', 1, err('Cannot index number with string ("foo")'));
check('.foo', 's', err('Cannot index string with string ("foo")'));

// Number keys.
check('.[0]', [10, 20, 30], out([10]));
check('.[5]', [10, 20, 30], out([null]));
check('.[1.9]', [10, 20, 30], out([20]));
check('.[0]', { a: 1 }, err('Cannot index object with number (0)'));
check('.[0]', 'abc', err('Cannot index string with number (0)'));
check('.[0]', null, out([null]));
check('.["a"]', [1], err('Cannot index array with string ("a")'));

// Keys evaluated on the input, outermost; the term fastest.
check('.[.k]', { k: 'a', a: 9 }, out([9]));
check('(.a, .b)[(0, 1)]', { a: [10, 11], b: [20, 21] }, out([10, 20, 11, 21]));
check('.[(0, 1)]', [10, 20, 30], out([10, 20]));

// Array keys: the indices of a sub-array (the key arrives as a value here).
check('.v[.spec]', { spec: [20, 30], v: [10, 20, 30, 20, 30] }, out([[1, 3]]));
check('.v[.spec]', { spec: [99], v: [10, 20] }, out([[]]));
check('.v[.spec]', { spec: [], v: [10, 20] }, out([[]]));

// Object keys are slice specs, both ends required (the spec arrives as a value here).
check('.v[.spec]', { spec: { start: 1, end: 3 }, v: [10, 20, 30, 40] }, out([[20, 30]]));
check('.v[.spec]', { spec: { start: 1 }, v: [10, 20, 30, 40] }, err('Array/string slice indices must be integers'));

// Slices.
check('.[0:2]', [10, 20, 30, 40], out([[10, 20]]));
check('.[1:]', [10, 20, 30, 40], out([[20, 30, 40]]));
check('.[:2]', 'abcdef', out(['ab']));
check('.[1.5:2.5]', [10, 20, 30, 40], out([[20, 30]]));
check('.[0:2]', null, out([null]));
check('.[0:2]', 1, err('Cannot index number with object ({"start":0,"end":2})'));
check('.[0:2]', { a: 1 }, err('Cannot index object with object ({"start":0,"end":2})'));
check('.["a":2]', [1, 2], err('Array/string slice indices must be integers'));

// Optional steps drop only their own error.
check('.foo?', 1, out([]));
check('.foo?', { foo: 3 }, out([3]));
check('.[0]?', { a: 1 }, out([]));
check('.[0:2]?', 1, out([]));
check('.a.b?', 1, err('Cannot index number with string ("a")'));
check('.a.b?', { a: 1 }, out([]));
check('.missing.deep?', { a: 1 }, out([null]));
