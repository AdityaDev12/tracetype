# Notes: parameters and arguments

Source chapters read: Learning Python, "Function Basics" (definitions and
calls, the same code working on different types) and "Arguments"
(argument-passing basics, shared references, matching rules). My own summary, for py-38.

## Key ideas
- A parameter is a name in the def brackets: `def area(w, h):`. An argument is
  the value put in the call brackets: `area(3, 4)`.
- At the call each argument is stored in its parameter, left to right, as if
  `w = 3` and `h = 4` ran at the top of the body. Order matters: the first
  value goes to the first name.
- Arguments can be any expression: a number, a variable, `x + 1`, text, a list.
  Only the value travels, not the caller's variable name.
- The parameter names exist only inside the call.
- The count must match: too few gives "missing 1 required positional
  argument", too many gives "takes 2 positional arguments but 3 were given".
  Both are TypeErrors that name the function.
- The same function works on different kinds of values as long as the body's
  operations work on them (`*` on numbers or on text and a number).
- Passing a list passes the same list, not a copy: a method like append in
  the body changes the caller's list (link back to shared lists). Storing a
  new value in a parameter never changes the caller's variable.

## Order to teach
1. One parameter. 2. Two parameters and order. 3. Variables and expressions
as arguments. 4. Wrong count errors. 5. Passing a list.

## Common beginner mistakes
- Mixing up order (`area(h, w)` when it does not matter, `price(qty, cost)` when it does).
- Wrong number of arguments.
- Using input() inside the function instead of a parameter.
- Thinking a parameter keeps its value between calls.
