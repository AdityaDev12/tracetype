# Notes: functions are values

Source chapters read: Learning Python, "Advanced Function Topics" (functional
programming tools: map, filter, reduce) and "Iterations and Comprehensions"
(new iterables in Python 3: map, zip and filter give results on demand). My
own summary, for py-48.

## Key ideas
- `def double(n):` makes a function object and stores it in the name
  `double`, like `x = 5` stores a number. `twice = double` makes a second
  name for the same function (refs panel: two arrows, one object).
- No brackets = the function itself. Brackets = call it and use the result.
- A function can be passed into another function, which calls it for you.
  That is what `key=len` did. A function can also be stored in a list or dict.
- `map(f, items)` calls f on every item. `filter(test, items)` keeps the items
  where the test gives True.
- Both are lazy: they make nothing until asked. `list(map(...))` asks for
  every item. Printing the map object shows `<map object ...>`.
- A map or filter can be used once; after a pass it is empty.
- A comprehension does the same job and is often easier to read; both are fine.

## Order to teach
1. Two names, one function. 2. Passing a function in (apply). 3. map with
list(). 4. filter with a def and a lambda. 5. Laziness and being used up.

## Common beginner mistakes
- `map(double(), nums)`: calling the function instead of passing it.
- Printing a map object and expecting a list.
- Looping over the same map twice and getting nothing the second time.
- Writing `filter(nums, is_even)`: the function comes first.
