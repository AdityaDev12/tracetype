# Notes: printing objects with __str__ and __repr__

From Learning Python, Chapter 30 (Operator Overloading: String
Representation, why two display methods, display usage notes) and
Chapter 28 (Step 3: Operator Overloading, providing print displays). My own
summary, for py-69.

## Key ideas
- Printing an object of your own class shows something like
  `<__main__.Point object at 0x10a3b2c50>`: the class name and where the
  object sits in memory. Not useful, and the number changes every run.
- Give the class a `__str__(self)` method that returns a string. print()
  and str() use it. Python calls it for you; you do not call it yourself.
- `__repr__(self)` is the other display method. It is used where Python shows
  a value for a programmer: inside a list that is printed, by repr(), and in
  the shell. A good repr looks like code that would make the object again,
  like `Point(2, 3)`.
- If a class has only `__repr__`, print uses it too. If it has only
  `__str__`, a list of these objects still shows the default text. So
  `__repr__` alone covers every case; add `__str__` when you want a friendlier
  print.
- Both must return a string. Returning a number or printing inside them is a
  mistake (TypeError: __str__ returned non-string).
- f-strings and str() use __str__ too.

## Order to teach
1. The default display (in words, it changes every run). 2. __str__ for
print. 3. __repr__ and the list case. 4. Both together.

## Common beginner mistakes
- print inside __str__ instead of return (TypeError: __str__ returned
  non-string (type NoneType)).
- Returning a number: `return self.total` (TypeError: returned non-string
  (type int)). Use an f-string.
- Defining only __str__ and wondering why a printed list looks wrong.
- Calling `p.__str__()` by hand instead of print(p) or str(p).
