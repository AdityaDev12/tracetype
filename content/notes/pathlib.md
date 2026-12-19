# Notes: paths and folders with pathlib

Beyond the book: Learning Python's file chapter is older than pathlib, so
these notes come from the Python docs (pathlib basic use, reading and
writing files) and from trying it out. My own summary, for py-58.

## Key ideas
- `from pathlib import Path`, then `Path("notes.txt")` is a path: a name of
  a place in the folder, not the file itself. Making a Path never touches the
  file, so it can point at something that does not exist yet.
- `/` joins pieces: `Path("data") / "jan.csv"` is `data/jan.csv`. It works on
  every computer, with no slashes to get right by hand.
- Parts of a path: `.name` (`jan.csv`), `.stem` (`jan`), `.suffix` (`.csv`),
  `.parent` (`data`). They are worked out from the text only.
- `exists()` asks the folder whether something is really there.
- `read_text()` opens, reads everything and closes in one call;
  `write_text(text)` opens with "w", writes and closes (so it empties first).
  It gives back the number of characters written.
- `folder.glob("*.csv")` lists the paths that match a pattern, `*` meaning
  any text. The order is not fixed, so wrap it in `sorted()`.
- printing a path shows the plain text (`data/jan.csv`); in memory it shows
  as `PosixPath('data/jan.csv')`.

## Order to teach
1. Path, name, stem, suffix. 2. Joining with / and exists().
3. read_text and write_text. 4. glob a folder, sorted.

## Common beginner mistakes
- Joining with + (`Path("data") + "a.csv"` is a TypeError).
- Thinking Path("x.txt") makes the file.
- Expecting glob in a fixed order; forgetting the quotes in `glob("*.csv")`.
