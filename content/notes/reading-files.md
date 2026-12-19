# Notes: reading a text file

Source chapters read: Learning Python, "Tuples, Files, and Everything Else"
(the Files part: opening, the common methods, files in action) and
"Iterations and Comprehensions" (file iterators). My own summary, for py-55.

## Key ideas
- `open(name)` gives back a file object: a link to the file, not its text.
  The default mode is "r" (read). The text only arrives when you ask for it.
- Ways to ask: `read()` gives the whole file as one string, `readline()` the
  next line, `readlines()` a list of every line, and `for line in f` one line
  per round. The loop is the usual way: simple and it never holds the whole
  file at once.
- A file object remembers where it is (a read cursor). Every read moves it
  forward. Reading again after the end gives `""` (readline, read) or an empty
  list, it never starts over by itself.
- Each line keeps its `\n` at the end. `print(line)` then shows an empty line
  after each one, because print adds its own newline. `line.strip()` (or
  `rstrip()`) takes it off. The last line may have no `\n`.
- What comes out of a file is always text (str). Numbers must go through
  `int()` or `float()`; int and float accept the `\n` around digits.
- A name that does not exist gives `FileNotFoundError`. The files live in the
  folder the program runs in (here: a small virtual folder in the browser).
- `close()` when done. (py-57 shows the with block that does it for you.)

## Order to teach
1. `read()` the whole file. 2. `readline()` and the cursor moving.
3. `for line in f` with `strip()`. 4. Numbers from lines, `readlines()`.
5. FileNotFoundError.

## Common beginner mistakes
- Printing lines without strip and getting blank lines in between.
- Expecting a second `read()` to give the text again (it gives "").
- Doing math on a line without int() (TypeError), or a typo in the file name.
