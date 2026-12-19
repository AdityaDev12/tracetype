# Notes: with blocks

Source chapters read: Learning Python, "Exception Coding Details" (with/as
context managers, the protocol in short, several managers in one with) and
the file context manager note in "Tuples, Files, and Everything Else".
My own summary, for py-57.

## Key ideas
- `with open("a.txt") as f:` opens the file, names it f, runs the indented
  block, and **closes the file by itself** when the block ends.
- It also closes the file when an error happens inside the block. The error
  still carries on (a with block does not catch it), but the file is closed
  on the way out. It is the short way of writing try and finally with close.
- After the block, the name f still exists, but the file is closed:
  `f.closed` is True and reading from it gives ValueError: I/O operation on
  closed file.
- Python steps back to the with line when the block ends: that is the moment
  the file closes.
- Two files in one with: `with open(a) as src, open(b, "w") as dst:`.
- This is the normal way to work with files from now on.

## Order to teach
1. A with block reads a file, and f.closed after it.
2. Writing with a with block: the text is saved when the block ends.
3. An error inside the block: the file still closes (errorflow).
4. Two files at once: copy lines from one to another.

## Common beginner mistakes
- Using the file after the block (ValueError: I/O operation on closed file).
- Forgetting the colon or the indent of the block.
- Thinking with stops the error, like except does.
