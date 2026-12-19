# Notes: assert and testing your functions

Source chapters read: Learning Python, "Exception Coding Details" (the assert
statement as a conditional raise, the optional message, using it for checks
during development), "Designing with Exceptions" (core language summary,
what to wrap). My own summary, for py-54.

## Key ideas
- `assert test, "message"` does nothing when the test is True. When it is
  False it raises AssertionError with the message.
- A test of a function is a call with a known answer: `assert add(2, 3) == 5`.
- Write several: a normal case, then edge cases (zero, an empty list, a
  negative number, one item).
- When a check fails, the message and the compared values tell you what came
  out wrong. Then fix the function, not the test (unless the test is wrong).
- Asserts are for checking your own code while you write it. Python can be
  run with them switched off, so they are not for checking user input; use
  if and raise for that.

## Order to teach
1. assert passing and failing. 2. A list of checks for one function.
3. Edge cases find a bug. 4. A test function with several asserts.

## Common beginner mistakes
- `assert(x == 1, "msg")`: brackets make a tuple, which is always True.
- Comparing with = instead of ==.
- Only testing the easy case.
- Using assert to check what the user typed.
