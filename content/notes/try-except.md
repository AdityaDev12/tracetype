# Notes: try and except

Source chapters read: Learning Python, "Exception Basics" (catching
exceptions, resuming after the try), "Exception Coding Details" (the
try/except/else statement, how try statements work, the clause forms,
`except ... as`). My own summary, for py-51.

## Key ideas
- `try:` marks a block that might fail. `except SomeError:` is the plan for
  when it does.
- If a line in the try block fails with an error of that type, Python stops
  the try block at once and jumps to the except block. The rest of the try
  block is skipped.
- After the except block, the program carries on after the whole try
  statement. It never goes back to the failing line.
- If nothing fails, the except block is skipped.
- Name the type you expect (`except ValueError:`). Other errors are not
  caught and still stop the program, which is good: they are real bugs.
- Several except clauses are checked from the top; the first that matches
  runs.
- `except ValueError as e:` puts the error object in e. `print(e)` shows its
  message.
- The classic use: ask again until the answer is valid, with `while True:`,
  a try around `int(input(...))`, `break` when it works.

## Order to teach
1. int() of bad text with and without try. 2. as e. 3. The ask-again loop.

## Common beginner mistakes
- A bare `except:` that hides every bug, even typos in names.
- Putting too much code in the try block, so the except catches the wrong
  thing.
- Expecting the program to go back and retry the failing line by itself.
- Using the name from the try block in the except (it may never have been
  stored).
