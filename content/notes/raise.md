# Notes: raise, your own errors

Source chapters read: Learning Python, "Exception Coding Details" (the raise
statement, passing a message, what the as name receives, propagating
errors). My own summary, for py-53.

## Key ideas
- `raise ValueError("a message")` stops the function right there with an
  error, exactly like the ones Python makes.
- Use it to check arguments: if a value makes no sense, refuse it with a
  clear message instead of giving back a wrong answer.
- The error travels up: the function stops, its caller stops at the calling
  line, and so on, until a try with a matching except is found. If none, the
  program stops with a traceback.
- The caller decides what to do: one function finds the problem, another
  handles it.
- The message given to raise is what `print(e)` shows in the except.
- Pick a fitting built-in type: ValueError for a bad value, TypeError for a
  wrong type.

## Order to teach
1. raise in a function, not caught (traceback). 2. Caught by the caller.
3. Two levels of calls: the error passes through a function that has no try.

## Common beginner mistakes
- `raise "text"` (only error objects can be raised: TypeError).
- Returning an error message string instead of raising.
- Forgetting that code after raise in the same block never runs.
