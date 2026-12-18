# Notes: tuples and unpacking

Source chapters read: Learning Python, "Tuples, Files, and Everything Else"
(tuples) and "Assignments, Expressions, and Prints" (assignment statement
forms, sequence assignment, extended unpacking). My own summary, for py-32.

## Key ideas
- A tuple is a list that can never change: same positions, same `len`, `in`,
  indexing and slicing, but no append, no `t[0] = x`. Written with round
  brackets: `(3, 4)`.
- The comma makes the tuple, not the brackets. `(5)` is just 5, `(5,)` is a
  tuple with one item. `point = 3, 4` is a tuple too.
- Use a tuple for a fixed group of values that belong together (a point, a
  date, a name and a score). Use a list for a collection that grows.
- Adding to a tuple means building a new one: `t + (5,)`. The old name moves.
- Unpacking: `x, y = point` gives each name one item, by position. The number
  of names must match the number of items, or Python stops with a ValueError
  (too many / not enough values to unpack).
- Unpacking works on any sequence on the right: a list, a string, a tuple.
- Swap: `a, b = b, a`. The right side is worked out first (a tuple of the old
  values), then the names are filled, so no temp variable is needed.
- A star collects the rest: `first, *rest = items`. The starred name always
  gets a list, even when it gets one item or nothing. Only one star per line.
- Unpacking in a for loop: `for name, score in pairs:` unpacks each pair.
- Tuples have `count` and `index`, and `sorted(t)` gives a list.
- One level only: a list inside a tuple can still change (mention, do not
  build on it).

## Order to teach
1. Make a tuple, read by position, len, in (same as lists).
2. It cannot change: the TypeError, and making a new tuple instead.
3. One-item tuples need the comma.
4. Unpacking into names, the count must match.
5. Swapping. 6. `*rest`. 7. Unpacking pairs in a for loop.

## Common beginner mistakes
- `t.append(x)` or `t[0] = x` on a tuple.
- `(5)` expecting a tuple.
- Wrong number of names when unpacking.
- Swapping with `a = b` then `b = a` (both end up the same).
- Expecting `*rest` to be a tuple (it is a list).
