# Notes: default and keyword arguments

Source chapters read: Learning Python, "Arguments" (special argument-matching
modes: keywords, defaults, the ordering rules) and "The Benchmarking
Interlude" (function gotchas: defaults and mutable objects). My own summary, for py-40.

## Key ideas
- A default value in the def (`def tip(bill, rate=0.15):`) makes the parameter
  optional. Leave it out of the call and the default is used; pass it and
  yours wins.
- Parameters with defaults go after the ones without, or it is a SyntaxError.
- A keyword argument names the parameter in the call: `tip(bill=40, rate=0.2)`.
  Then order does not matter, and calls read clearly. Plain values first,
  keyword ones after. A name that is not a parameter is a TypeError, and so is
  giving one parameter two values.
- Mixing: skip some defaults and set a later one by name: `label("x", end="!")`.
  print's own sep and end are keyword arguments with defaults.
- The trap: the default value is made once, when the def runs, not at each
  call. A list default is one shared list, so append in the body makes it grow
  across calls. Fix: default to None and make a new list inside.

## Order to teach
1. One default, used and overridden. 2. Keyword arguments in any order.
3. Mixing plain and keyword. 4. print's sep and end as a familiar case.
5. The list default trap and the None fix.

## Common beginner mistakes
- A default before a parameter without one.
- A keyword before a plain value in the call.
- Misspelled keyword name.
- `def f(items=[])` growing between calls.
