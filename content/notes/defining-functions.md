# Notes: defining and calling functions

Source chapters read: Learning Python, "Function Basics" (why use functions,
coding functions, def runs at runtime, a first example, local variables) and
"Advanced Function Topics" (function design concepts). My own summary, for py-37.

## Key ideas
- A function is a named block of code. `def name():` plus an indented body
  makes it. The body does not run then: Python only remembers it under that name.
- `name()` calls it: the body runs from the top, then the program carries on
  right after the call. Call it again and the whole body runs again.
- def is a statement that runs like any other line, so a function must be
  defined above the line that calls it, or the call is a NameError.
- The brackets are the call. `name` on its own is just the function object
  (printing it shows `<function name ...>`), nothing runs.
- Why bother: write a piece of work once and use it many times, give a step a
  clear name so the main program reads like a list of steps, and fix a bug in
  one place instead of in every copy.
- While the body runs, the place that called it waits. A call stack is a pile
  of these waiting places: the main program at the bottom, the running call
  on top. When the body ends, the top frame goes away and the caller carries on.

## Order to teach
1. def does not run the body (nothing printed). 2. Calling once, twice.
3. Calling inside a loop. 4. The body can hold any code (a loop).
5. Calling before def. 6. Forgetting the brackets.

## Common beginner mistakes
- Expecting the body to run at the def line.
- Calling before the def (NameError).
- Forgetting the brackets, so nothing happens.
- Forgetting the colon or the indent of the body.
- Writing `def greet:` without brackets.
