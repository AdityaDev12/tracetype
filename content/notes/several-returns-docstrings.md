# Notes: returning several values, docstrings and help()

Source chapters read: Learning Python, "Function Basics", "Arguments"
(sending back several results in a tuple) and "The Documentation Interlude"
(comments, docstrings and __doc__, help). My own summary, for py-43.

## Key ideas
- `return low, high` returns one tuple holding both values. The caller can
  keep the tuple or unpack it: `lo, hi = spread(nums)` (link back to tuple
  unpacking). The count of names must match.
- A docstring is a string on the first line of the body, usually in triple
  quotes. It says what the function does, what it takes and what it gives
  back. Python keeps it on the function as `__doc__`.
- `help(name)` prints the function's header line and its docstring. Works on
  built-ins too, like `help(len)`.
- Comments with # are for the reader of the code; docstrings are for the user
  of the function.

## Order to teach
1. Return two values, print the tuple. 2. Unpack into two names.
3. Write a docstring and read it with __doc__. 4. help().

## Common beginner mistakes
- Unpacking into the wrong number of names (ValueError).
- `return a` then `return b` on the next line (the second never runs).
- Putting the docstring after other code (then it is not the docstring).
