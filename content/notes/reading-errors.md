# Notes: reading error messages

Source chapters read: Learning Python, "Exception Basics" (the default handler
and what it prints), "Exception Objects" (built-in exception classes and their
categories), "The Documentation Interlude" (common coding gotchas). My own
summary, for py-50.

## Key ideas
- When something goes wrong and nothing handles it, Python stops the program
  and prints a traceback. Nothing after the failing line runs.
- A traceback has three parts: the heading line, one File entry per call that
  was running (file name, line number, function name, then the code of that
  line), and the last line with the error type and its message.
- The File entries go from the oldest call (the main program, `<module>`) to
  the newest one. The newest is where the error really happened.
- So read it from the bottom up: the type first, then the message, then the
  last File entry for where, then the entries above it for how the program got
  there.
- The error type is a name that tells what kind of problem it is: NameError,
  TypeError, ValueError, IndexError, KeyError, ZeroDivisionError,
  AttributeError. SyntaxError is different: Python finds it before anything
  runs.
- The line number points at where Python noticed the problem. The real mistake
  can be earlier (for example the value was stored wrong a few lines up).

## Order to teach
1. One error in the main program: the three parts.
2. An error inside a function: two File entries, the stack at that moment.
3. A tour of the common types with a one-line meaning for each.

## Common beginner mistakes
- Reading only the top line and missing the type at the bottom.
- Fixing the line in the first File entry instead of the last one.
- Thinking the reported line is always the line to change.
- Ignoring the "Did you mean" hint at the end of a NameError.
