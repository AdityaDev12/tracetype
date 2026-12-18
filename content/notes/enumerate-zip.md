# Notes: enumerate and zip

Source chapters read: Learning Python, "while and for Loops" (loop coding
techniques: counter loops, parallel traversals with zip, dictionary
construction with zip, offsets and items with enumerate) and "Iterations and
Comprehensions" (the iteration protocol, enumerate and zip as iterables). My
own summary, for py-44.

## Key ideas
- Beginners often write `for i in range(len(items)):` and then `items[i]`.
  `enumerate(items)` hands out pairs `(position, item)` instead, so the loop
  can unpack both: `for i, item in enumerate(items):`.
- Counting starts at 0 like indexes. `start=1` makes it count from 1, which is
  what people want for numbered lists on screen. Only the counter changes,
  not which items you get.
- `zip(a, b)` walks two lists side by side and hands out pairs
  `(a[0], b[0])`, `(a[1], b[1])`... It stops at the end of the **shorter**
  one, with no error. Extra items are silently left out.
- Both give their pairs one at a time (they are lazy). Printing `zip(a, b)`
  shows `<zip object ...>`; wrap it in `list(...)` to see the pairs.
- `dict(zip(keys, values))` builds a dictionary from two lists in one go.
- Unpacking in the for line must match the pair: two names for a pair.

## Order to teach
1. enumerate with a loop (index chips next to items). 2. `start=1`.
3. zip two lists in a loop. 4. zip stops at the shorter one.
5. `list(zip(...))` to see the pairs. 6. `dict(zip(...))`.

## Common beginner mistakes
- Swapping the order: `for item, i in enumerate(xs)` (index comes first).
- Expecting zip to complain when the lists differ in length.
- Printing a zip object and expecting a list.
- Using one name for the pair and then indexing it, instead of unpacking.
- Writing `enumerate(xs, 1)` is fine too, but forgetting it starts at 0.
