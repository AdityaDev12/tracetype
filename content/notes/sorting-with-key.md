# Notes: sorting by a key and lambda

Source chapters read: Learning Python, "Advanced Function Topics" (anonymous
functions: lambda basics, why use lambda) and "Arguments" (the min wakeup
call: several ways to find a smallest item). My own summary, for py-47.

## Key ideas
- `sorted(items, key=f)` calls `f` once for every item and sorts the items by
  those results (the keys). The items themselves come out, not the keys.
- `key=len` sorts words by length. Pass the function's name, no brackets.
- Equal keys keep their old order (the sort is stable). Easy to see with
  words of the same length.
- `lambda r: r["age"]` is a small function written in one line with no name.
  It takes `r` and gives back `r["age"]`. Same as a def with one return line.
- `reverse=True` flips the order, also with a key.
- `min(items, key=f)` and `max(items, key=f)` give back the **item** with the
  smallest or largest key (the first one on a tie).
- The key decides only how to compare. Use it to sort dicts by a field, tuples
  by their second part, words ignoring capitals (`key=str.lower`).

## Order to teach
1. key=len (a built-in function). 2. A lambda key on a list of dicts.
3. reverse=True with a key. 4. min/max with a key.

## Common beginner mistakes
- `key=len()` with brackets: calls len with nothing (TypeError).
- Expecting the keys back instead of the items.
- Writing `return` inside a lambda (SyntaxError).
- Sorting a list of dicts with no key: TypeError, dicts cannot be compared.
