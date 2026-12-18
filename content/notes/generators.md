# Notes: generators, one item at a time

Source chapters read: Learning Python, "Comprehensions and Generations"
(generator functions: yield versus return, state suspension, the iteration
protocol, generator expressions, generators are single-pass). My own
summary, for py-49.

## Key ideas
- Round brackets instead of square ones make a generator expression:
  `(x * x for x in nums)`. It makes each value only when asked.
- Inside a call it needs no extra brackets: `sum(x * x for x in nums)`. Fine
  for totals and counts, no list is ever built.
- A function with `yield` in it is a generator function. Calling it runs
  **nothing**; it hands back a generator object.
- `next(g)` runs the body up to the next `yield`, hands that value back and
  pauses there, keeping its local names. The next `next(g)` carries on from
  right after the yield.
- A for loop calls next for you, and stops quietly when the generator ends.
- Calling next on a finished generator raises StopIteration.
- A generator is used up after one pass. To go again, call the generator
  function again for a fresh one.

## Order to teach
1. Generator expression in sum(). 2. A yield function with next(), paused.
3. A for loop over a generator. 4. Used up after one pass.

## Common beginner mistakes
- Expecting a generator to be a list (printing it, indexing it with [0]).
- Looping twice over the same generator.
- next() past the end: StopIteration.
- Using return instead of yield and getting one value only.
