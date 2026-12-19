# Notes: objects you already use

From Learning Python, Chapter 4 (Introducing Python Object Types: everything
is an object, type-specific methods) and Chapter 26 (OOP: The Big Picture:
attribute search, method calls). My own summary, for py-66.

## Key ideas
- Every value in Python is an object: a number, a piece of text, a list, a
  function, even a module. An object is a value plus the things it can do.
- Every object has a type. `type(x)` tells you which: `<class 'str'>`,
  `<class 'list'>`. The type decides which methods the object has.
- A method is a function attached to an object. You reach it with a dot:
  `word.upper()`. The object before the dot is the one the method works on.
- Two calls look alike but are different: `len(word)` is a plain function
  that gets word as an argument; `word.upper()` is a method of the str.
- Some methods give back a new value (str methods, because text cannot
  change). Some change the object itself and give back None (list.append,
  list.sort).
- Two names can point at one list object. A method that changes the list
  shows through both names (refs from Unit 5, now seen as "one object").
- `dir(x)` lists an object's names, and `type(x).__name__` gives the type's
  name as text.

## Order to teach
1. A value and its type with type(). 2. The dot reaches a method of that
type. 3. Method vs plain function call. 4. Methods that make a new value vs
methods that change the object. 5. One object, two names.

## Common beginner mistakes
- Calling a method that the type does not have: `5.upper()` or
  `[1, 2].upper()` (AttributeError).
- Forgetting the brackets: `word.upper` is the method itself, not its result.
- Writing `nums = nums.sort()`: sort changes the list and gives back None.
- Writing `upper(word)` instead of `word.upper()` (NameError).
