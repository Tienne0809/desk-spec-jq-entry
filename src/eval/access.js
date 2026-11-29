// L06-access: access, `.foo`, `."foo"`, `.[e]` and slices `.[a:b]` on arrays, strings and null (DESIGN.md
// "Leaves"). The parse functions below read a field, a bracket index or a bracket slice onto a term and take one
// trailing `?` as the node's `optional` flag; the evaluators run the key (or the bounds, the start outermost) on
// the term's input before the term, so the key's outputs are outermost and the term's fastest, as jq's bytecode
// orders them. indexValue and sliceValue are the leaf's shared exports: one `.[key]` and one `.[from:to]` on one
// value, with jq-1.8.2's own answers and messages (src/jv.c jv_get and jv_slice at tag jq-1.8.2).

import { dumpTrunc } from '../core/dump.js';
import { JqError } from '../core/errors.js';
import { evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { hasKey, isObject, objectOf, typeOf } from '../core/value.js';
import { parseTemplate } from './basics.js';

/** jq's refusal of an index it cannot take: `Cannot index <type> with <type> (<the key, dumpTrunc-quoted>)`. */
function cannotIndex(value, key) {
  return new JqError(`Cannot index ${typeOf(value)} with ${typeOf(key)} (${dumpTrunc(key)})`);
}

/** jq's refusal of a slice whose bound is present but no integer: one message for every bad bound. */
function sliceTypeError() {
  return new JqError('Array/string slice indices must be integers');
}

/** jq's equality of two values (jv_equal): numbers by value, containers member by member. */
function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => hasKey(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

/** `.[key]` with a string key: an object's field, null on null, an error on anything else. */
function indexByString(value, key) {
  if (value === null) return null;
  if (isObject(value)) return hasKey(value, key) ? value[key] : null;
  throw cannotIndex(value, key);
}

/**
 * The array position of a numeric key: jq converts the double as C's (int) cast does (truncation, and the
 * indefinite -2^31 for a NaN or a value outside int's range), then a negative counts back from the end.
 */
function arrayIndex(key, length) {
  let index = Math.trunc(key);
  if (Number.isNaN(index) || index > 2147483647 || index < -2147483648) index = -2147483648;
  return index < 0 ? index + length : index;
}

/** `.[key]` with a numeric key: an array's element (null outside it), null on null, an error otherwise. */
function indexByNumber(value, key) {
  if (value === null) return null;
  if (Array.isArray(value)) {
    const index = arrayIndex(key, value.length);
    return index >= 0 && index < value.length ? value[index] : null;
  }
  throw cannotIndex(value, key);
}

/** `.[key]` with an array key: the positions of that sub-array in an array, overlapping, in order. */
function indexByArray(value, key) {
  if (!Array.isArray(value)) throw cannotIndex(value, key);
  const found = [];
  if (key.length === 0) return found;
  for (let start = 0; start + key.length <= value.length; start += 1) {
    if (key.every((item, offset) => deepEqual(value[start + offset], item))) found.push(start);
  }
  return found;
}

/** One slice bound as a position: open is the end it names, a negative counts back, start floors, end ceils. */
function sliceBound(bound, length, isEnd) {
  if (bound === null) return isEnd ? length : 0;
  let position = bound < 0 ? bound + length : bound;
  position = isEnd ? Math.ceil(position) : Math.floor(position);
  if (position < 0) return 0;
  return position > length ? length : position;
}

/** `.[from:to]` on an array or a string (code points), both bounds already the values they evaluated to. */
function sliceOn(value, from, to) {
  if ((from !== null && typeof from !== 'number') || (to !== null && typeof to !== 'number')) {
    throw sliceTypeError();
  }
  if (Array.isArray(value)) {
    return value.slice(sliceBound(from, value.length, false), sliceBound(to, value.length, true));
  }
  const points = [...value];
  return points.slice(sliceBound(from, points.length, false), sliceBound(to, points.length, true)).join('');
}

/** `.[key]` with an object key: a slice, whose spec is the object's own `start` and `end`, both required. */
function indexByObject(value, key) {
  if (value === null) return null;
  if (!Array.isArray(value) && typeof value !== 'string') throw cannotIndex(value, key);
  if (!hasKey(key, 'start') || !hasKey(key, 'end')) throw sliceTypeError();
  return sliceOn(value, key.start, key.end);
}

/**
 * indexValue(value, key): jq's `.[key]` on one value. A string key reads an object's field, a numeric key an
 * array's element, an array key the indices of that sub-array, and an object key a slice; null answers null to a
 * string, a number or an object, and every other pairing is jq's `Cannot index` error.
 */
export function indexValue(value, key) {
  if (typeof key === 'string') return indexByString(value, key);
  if (typeof key === 'number') return indexByNumber(value, key);
  if (Array.isArray(key)) return indexByArray(value, key);
  if (isObject(key)) return indexByObject(value, key);
  throw cannotIndex(value, key);
}

/**
 * sliceValue(value, from, to): jq's `.[from:to]` on one value, `null` for an open end. Null slices to null,
 * whatever the bounds; an array or a string slices by position or code point; anything else meets the object
 * `{start, end}` the parser builds for a slice, and cannot be indexed with it.
 */
export function sliceValue(value, from, to) {
  if (value === null) return null;
  if (Array.isArray(value) || typeof value === 'string') return sliceOn(value, from, to);
  throw cannotIndex(value, objectOf([['start', from], ['end', to]]));
}

/** The Index node of `target[key]`, taking one trailing `?` as its optional flag. */
function makeIndex(p, target, key) {
  const node = { kind: 'Index', target, key };
  if (p.accept('?')) node.optional = true;
  return node;
}

/** The Slice node of `target[from:to]`, a null bound for an open end, one trailing `?` as its flag. */
function makeSlice(p, target, from, to) {
  const node = { kind: 'Slice', target, from, to };
  if (p.accept('?')) node.optional = true;
  return node;
}

/** The key node of a `."..."` suffix: a plain string is a Literal, an interpolated one a Template. */
function stringKey(p, token) {
  if (token.value.length === 1 && typeof token.value[0] === 'string') {
    return { kind: 'Literal', value: token.value[0] };
  }
  return parseTemplate(p, token, (node) => node);
}

/** A bracket suffix, the `[` already read: `[e]`, `[e1:e2]`, `[e:]`, `[:e2]` or `[:]`, each with its `?`. */
function parseBracket(p, left) {
  if (p.accept(':')) {
    const to = p.at(']') ? null : p.parseQuery();
    p.expect(']');
    return makeSlice(p, left, null, to);
  }
  const first = p.parseQuery();
  if (p.accept(':')) {
    const to = p.at(']') ? null : p.parseQuery();
    p.expect(']');
    return makeSlice(p, left, first, to);
  }
  p.expect(']');
  return makeIndex(p, left, first);
}

/** One index or slice step: an optional step drops the JqError the step itself raises, and no other. */
function* step(node, take) {
  if (!node.optional) {
    yield take();
    return;
  }
  try {
    yield take();
  } catch (err) {
    if (!(err instanceof JqError)) throw err;
  }
}

function* evaluateIndex(node, input, env) {
  for (const key of evaluate(node.key, input, env)) {
    for (const target of evaluate(node.target, input, env)) {
      yield* step(node, () => indexValue(target, key));
    }
  }
}

function* evaluateSlice(node, input, env) {
  const froms = node.from === null ? [null] : evaluate(node.from, input, env);
  for (const from of froms) {
    const tos = node.to === null ? [null] : evaluate(node.to, input, env);
    for (const to of tos) {
      for (const target of evaluate(node.target, input, env)) {
        yield* step(node, () => sliceValue(target, from, to));
      }
    }
  }
}

defineSyntax('prefix', 'field', (p, token) => makeIndex(p, { kind: 'Identity' }, { kind: 'Literal', value: token.value }));
defineSyntax('postfix', 'field', (p, left, token) => makeIndex(p, left, { kind: 'Literal', value: token.value }));
defineSyntax('postfix', '[', parseBracket);
defineSyntax('postfix', 'dotstring', (p, left, token) => makeIndex(p, left, stringKey(p, token)));
defineNode('Index', evaluateIndex);
defineNode('Slice', evaluateSlice);
