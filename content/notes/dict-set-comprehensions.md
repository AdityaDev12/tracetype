# Notes: dict and set comprehensions

Source chapters read: Learning Python, "Iterations and Comprehensions" and
"Comprehensions and Generations" (set and dictionary comprehensions,
comprehension syntax summary). My own summary, for py-46.

## Key ideas
- Curly brackets with `key: value` make a dict comprehension:
  `{w: len(w) for w in words}`. Without a colon, curly brackets make a set
  comprehension: `{w[0] for w in words}`.
- The same `for` and `if` parts as a list comprehension.
- A set keeps each item once, so a set comprehension drops repeats on its own.
  Sets have no fixed order, so print `sorted(s)` to get the same output every
  time.
- In a dict comprehension a repeated key keeps the **last** value.
- Looping over `d.items()` gives `(key, value)` pairs, so two names can unpack
  them: `{k: v * 2 for k, v in prices.items()}`.
- Flip a dict: `{v: k for k, v in d.items()}`. If two keys had the same
  value, only one survives.
- Filter a dict: `{k: v for k, v in d.items() if v > 10}`.
- `{}` is an empty dict, not an empty set. `set()` is the empty set.

## Order to teach
1. Dict from a list. 2. Set comprehension removes repeats. 3. Filter a dict.
4. Flip a dict (and the lost key).

## Common beginner mistakes
- Forgetting `.items()` and getting only the keys.
- Expecting `{}` to be an empty set.
- Being surprised when flipping loses a key.
- Expecting a set to keep the order things were added.
