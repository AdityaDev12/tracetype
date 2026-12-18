# Notes: list comprehensions

Source chapters read: Learning Python, "Iterations and Comprehensions" (list
comprehensions: basics, on files, filter clauses, nested for clauses) and
"Comprehensions and Generations" (comprehensions versus map, adding tests,
keep it simple). My own summary, for py-45.

## Key ideas
- A list comprehension builds a new list in one expression:
  `[expression for name in source]`. Read it as "the expression, for every
  name in the source".
- It is the same as: an empty list, a for loop, and `append` of the
  expression each round. Showing the loop version side by side is the best
  way in for a beginner.
- `[expr for x in source if test]` keeps only the items whose test is True.
  The `if` is a filter gate: it decides which items go on; the expression on
  the left decides what each kept item becomes.
- The source is not changed. The result is a brand new list.
- The loop name lives only inside the brackets (in Python 3), so it does not
  overwrite a variable with the same name outside.
- Keep them short. If it needs several steps or prints, use a normal loop.

## Order to teach
1. Transform only (`x * 2`). 2. The same as a loop with append.
3. With an `if` filter. 4. Filter and transform together, on text.
5. When a normal loop is clearer.

## Common beginner mistakes
- Putting the `if` before the `for` (a SyntaxError) unless it is a full
  `a if test else b` expression.
- Using `print` or `append` inside a comprehension to "do" something.
- Round brackets instead of square ones (that makes a generator, py-49).
- Forgetting that the filter test sees the original item, not the new value.
