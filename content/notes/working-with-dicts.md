# Notes: working with dictionaries

Source chapter read: Learning Python, "Lists and Dictionaries" (Dictionaries
in Action: more methods, get, pop, keys/values/items, looping). My own
summary, for py-34.

## Key ideas
- `d.get(key)` gives the value, or None when the key is missing. No crash.
  `d.get(key, default)` gives the default instead of None.
- `d.keys()`, `d.values()`, `d.items()` give views. Wrap them in `list(...)` to
  see or index them. `items()` gives (key, value) pairs.
- `for k in d:` loops over the keys (same as `for k in d.keys()`).
- `for k, v in d.items():` unpacks each pair (uses py-32 unpacking).
- `del d[key]` removes a pair (KeyError if missing). `d.pop(key)` removes it
  and gives back its value; `d.pop(key, default)` does not fail.
- Counting pattern: `counts[w] = counts.get(w, 0) + 1`. The same as checking
  `if w in counts` first. This is the most useful dictionary pattern.
- `sum(d.values())`, `max(d.values())`, `sorted(d)` (sorted keys) all work.
- Do not add or remove keys while looping over the same dictionary
  (RuntimeError). Changing values is fine.
- `update` merges another dictionary in (mention only).

## Order to teach
1. get with and without a default. 2. keys, values, items.
3. Loop over keys, then over items. 4. del and pop.
5. Counting with get. 6. Totals with values().

## Common beginner mistakes
- `counts[w] += 1` for a key that is not there yet (KeyError).
- Forgetting that `get` without a default gives None.
- `d.keys()[0]` (a view has no positions).
- Removing keys inside a loop over the same dictionary.
- Writing `for k, v in d:` without `.items()`.
