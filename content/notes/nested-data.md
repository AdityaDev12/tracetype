# Notes: nested data

Source chapters read: Learning Python, "Lists and Dictionaries" (nesting in
dictionaries, dictionaries versus lists) and "Tuples, Files, and Everything
Else" (built-in type gotchas: repetition adds one level deep). My own summary,
for py-36.

## Key ideas
- Containers can hold containers: a list of dictionaries (rows of records), a
  dictionary of lists (a name and its many items), a list of lists (a table).
- Read it one step at a time, left to right: `people[1]["city"]` means take
  item 1 of people (a dictionary), then its "city" value.
- Each step needs the right kind of key: a position for a list, a key for a
  dictionary.
- Loop over records: `for p in people:` then `p["name"]` inside. The loop name
  points at the very same dictionary, so changing `p["age"]` changes the one
  in the list.
- Add to an inner list: `phones["Ann"].append("555")`.
- List of lists: `grid[row][col]`. Build it with a loop that appends a new
  list each round.
- The trap: `[[0] * 3] * 3` puts the same inner list in three times. Changing
  `grid[0][0]` shows up in every row. Build each row fresh in a loop instead.
- Choosing: a list when order and position matter, a dictionary when things
  have labels, combine them for records.

## Order to teach
1. A list of dictionaries, one access path. 2. Loop over records.
3. A dictionary of lists, append to an inner list. 4. A list of lists (grid).
5. The repetition trap and the loop fix.

## Common beginner mistakes
- Wrong key kind at a step (`people["name"]` on a list).
- Forgetting one step (`people["name"]` instead of `people[0]["name"]`).
- The `[[0] * 3] * 3` trap.
- Thinking the loop name holds a copy of the record.
