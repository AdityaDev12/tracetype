# Notes: functions that call functions

Source chapters read: Learning Python, "Function Basics" (why use functions:
splitting a task into pieces) and "Advanced Function Topics" (function design
concepts: one job per function, arguments in and return out, small functions,
avoid globals). My own summary, for py-42.

## Key ideas
- A function body can call other functions. Each call puts a new frame on the
  stack; the caller waits on its line. When the inner call returns, its frame
  goes and the caller carries on with the value.
- Several frames can be waiting at once, each with its own locals, even with
  the same parameter names. They never mix.
- Breaking a problem into small functions: each one does one job you can say
  in a short sentence, takes its inputs as parameters and returns its result.
- A `main()` function holds the top-level steps, and one call at the bottom
  starts everything. Reading top-down: read main first, then each helper.
- Functions can be defined in any order as long as they all exist before the
  first call runs (a call inside a body only looks the name up when it runs).

## Order to teach
1. One function calling another (two frames). 2. Using a helper twice.
3. Three levels deep. 4. Splitting a task, main() at the bottom.

## Common beginner mistakes
- Printing in a helper instead of returning, so the caller gets None.
- Calling main() before a helper's def has run.
- Expecting a helper to see the caller's local names.
