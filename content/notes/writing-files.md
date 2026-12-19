# Notes: writing and appending

Source chapter read: Learning Python, "Tuples, Files, and Everything Else"
(Files: modes, write, files in action, storing objects as text). My own
summary, for py-56.

## Key ideas
- The mode is the second argument of open: "r" read (the default), "w" write,
  "a" append.
- "w" creates the file if it is missing and **empties it at once** if it is
  there, before anything is written. Opening a file with "w" by mistake loses
  what was in it.
- "a" also creates a missing file, but keeps the old text and adds to the end.
- `write(text)` takes one string. It does **not** add a newline: two writes
  run together on one line unless you put `\n` in yourself.
- write only takes str: numbers go through `str()` or an f-string first
  (`f.write(42)` is a TypeError).
- write gives back how many characters it wrote (only seen in the shell).
- Writing is buffered: the text is only sure to be in the file after
  `close()`. Close the file before reading it back.
- Reading a file that was opened with "w" fails (io.UnsupportedOperation).

## Order to teach
1. "w" makes a new file, with the newline left out then put in.
2. "w" on an existing file empties it (knob on the mode: "w" or "a").
3. "a" adds lines, a small log. 4. Writing numbers with f-strings.

## Common beginner mistakes
- Forgetting `\n`, so everything ends up on one line.
- Using "w" when "a" was meant, losing the old text.
- `write(5)` with a number instead of a string.
