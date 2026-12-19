# Notes: table data in CSV files

Source chapter read: Learning Python, "Tuples, Files, and Everything Else"
(storing objects as text, parsing lines with split, the csv module note).
Plus the csv module docs. My own summary, for py-59.

## Key ideas
- A CSV file is text: one row per line, fields split by commas. Often the
  first line is a header with the column names.
- By hand: `line.strip().split(",")` turns a line into a list of fields.
  Strip first, or the last field keeps its `\n`.
- Every field is a string. Convert with int() or float() before doing math.
- The csv module: `csv.reader(f)` gives one list per row, and handles quoted
  fields that contain commas (`"Smith, Ann"`), which split cannot.
  `next(reader)` takes the header row off first.
- `csv.writer(f)` and `writerow([...])` write a row, putting the commas (and
  quotes where needed) in for you. Numbers are turned into text.
- Open CSV files with `newline=""`, as the csv docs ask, so line endings are
  handled by the csv module.
- The rows end up as a list of lists: rows[1][2] is row 1, column 2.

## Order to teach
1. split(",") by hand on lines, the grid of rows.
2. Converting fields to numbers to add up a column.
3. csv.reader, skipping the header with next(). 4. csv.writer writing rows.

## Common beginner mistakes
- Adding fields without converting them (strings join instead of adding,
  or a TypeError).
- Forgetting to skip the header (int("score") is a ValueError).
- Splitting without strip, so the last field is "7\n".
