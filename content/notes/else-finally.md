# Notes: else and finally

Source chapters read: Learning Python, "Exception Coding Details" (the try
else clause, the try/finally statement, unified try/except/finally and the
order of its parts). My own summary, for py-52.

## Key ideas
- The full order is try, then except clauses, then else, then finally. Python
  refuses any other order, and else needs at least one except.
- `else:` runs only when the try block finished with no error. It is the
  place for "it worked" code, kept out of the try so its own errors are not
  caught by mistake.
- `finally:` runs every time on the way out: no error, an error that was
  caught, or an error nobody caught. In the last case the error carries on
  after the finally block and still stops the program.
- Good uses for finally: a goodbye message, closing or tidying up.
- Four paths to know: no error (try, else, finally), caught (try, except,
  finally), not caught (try, finally, then the program stops), and an except
  that does not match is passed by.

## Order to teach
1. else with a working and a failing value (a knob: make it fail or work).
2. finally on both paths. 3. All four together. 4. An error that is not
caught still gets the finally.

## Common beginner mistakes
- Putting else before except (SyntaxError).
- Thinking finally stops the error.
- Putting the "it worked" code after the whole try, where it also runs after
  a caught error.
