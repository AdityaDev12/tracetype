# Notes: dictionaries

Source chapter read: Learning Python, "Lists and Dictionaries" (the
dictionaries half: basic operations, changing in place, usage notes). My own
summary, for py-33.

## Key ideas
- A dictionary stores pairs: a key and its value. You find a value by its
  key, not by a position. Like a word and its meaning, or a name and a phone
  number.
- Written with curly brackets: `{"tea": 2, "cake": 5}`. `{}` is an empty
  dictionary.
- `d[key]` gives the value. A key that is not there stops the program with
  KeyError, and the message shows the missing key.
- `d[key] = value` adds a new pair if the key is new, and replaces the value
  if the key is there already. Keys are unique: one value per key.
- `key in d` checks the keys only, never the values. `not in` too.
- `len(d)` counts the pairs.
- Since Python 3.7 a dictionary keeps the order the keys were added. (The book
  is older and says the order is scrambled; that is no longer true.)
- Keys must be values that never change: text, numbers, tuples. A list cannot
  be a key (TypeError, unhashable). Values can be anything.
- Keys are case sensitive: "Tea" and "tea" are two different keys.
- Lists find by position; dictionaries find by name. A dictionary is the
  better choice when items have labels.
- A dictionary can change in place, so two names can share one (same as lists).

## Order to teach
1. Make one, look a value up by key.
2. Add a key, change a value (same line shape, different effect).
3. Missing key: KeyError. 4. `in` to check first, with if/else.
5. Keys from a variable (input), numbers as keys.

## Common beginner mistakes
- Looking up a key that is not there (often a spelling or case difference).
- Expecting `in` to look at values.
- Using a position like `d[0]` on a text-keyed dict.
- Using `{}` for an empty set.
- Using a list as a key.
