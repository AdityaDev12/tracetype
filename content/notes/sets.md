# Notes: sets

Source chapters read: Learning Python, "Numeric Types" (other numeric types:
sets, set literals, why sets) and "Introducing Python Object Types". My own
summary, for py-35.

## Key ideas
- A set is a bag of unique items: each item is in it at most once. Adding an
  item that is already there changes nothing.
- Written with curly brackets and no colons: `{3, 1, 2}`. An empty set is
  `set()`, because `{}` is an empty dictionary.
- `set(items)` turns a list (or text) into a set, dropping duplicates. The
  quick way to remove repeats: `set(names)`, then `sorted(...)` to get a list
  back in order.
- A set has no positions: no `s[0]`. Order is not fixed. For text items the
  printed order can change between runs, so print `sorted(s)` when the order
  matters. (TraceType shows set items sorted so they are easy to read.)
- `add(x)` adds one item, `remove(x)` takes one out (KeyError if missing),
  `discard(x)` does not fail. `len`, `in` work.
- `in` on a set is very fast compared with a long list.
- Math on sets: `a | b` everything in either (union), `a & b` only what is in
  both (intersection), `a - b` in a but not in b (difference). `^` in one but
  not both (mention).
- Items must never change (text, numbers, tuples), like dictionary keys.
- `==` on sets ignores order.

## Order to teach
1. Duplicates vanish (make a set from a list). 2. add, and adding a repeat.
3. in, len, sorted. 4. | & - with two sets (venn). 5. remove vs discard.

## Common beginner mistakes
- `{}` for an empty set.
- `s[0]` on a set.
- Expecting a fixed order when printing a set of text.
- `remove` of an item that is not there.
- `s.append(x)` (it is add).
