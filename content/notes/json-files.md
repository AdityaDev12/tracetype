# Notes: saving structured data with JSON

Source chapter read: Learning Python, "Tuples, Files, and Everything Else"
(storing objects: the to-and-from text conversions, pickle, JSON). Plus the
json tutorial section and module docs. My own summary, for py-60.

## Key ideas
- JSON is a text format for nested data that almost every language reads.
  It looks a lot like Python dicts and lists.
- `json.dumps(data)` makes a string; `json.loads(text)` makes the data back.
  The s means string.
- `json.dump(data, f)` writes to a file; `json.load(f)` reads one back.
  `indent=2` makes the text easy to read.
- What JSON can hold: dicts (keys become strings), lists, strings, numbers,
  True/False (true/false in the text), None (null). Tuples come back as
  lists. Sets cannot be saved (TypeError).
- JSON text uses double quotes only.
- A number key comes back as a string key: `{1: "a"}` round trips to
  `{"1": "a"}`.
- pickle saves almost any Python object, but only Python can read it and you
  must only load pickles you trust. JSON is the safer, shared choice.

## Order to teach
1. dumps and loads with a small dict, see the text. 2. dump and load with a
file, indent=2 (tree next to the text). 3. A round trip that changes things:
tuple to list, number key to string. 4. A word on pickle.

## Common beginner mistakes
- Mixing up dump and dumps (dump needs a file).
- Trying to save a set (TypeError: Object of type set is not JSON serializable).
- Single quotes in JSON text (JSONDecodeError).
