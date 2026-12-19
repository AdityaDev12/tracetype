# Notes: exploring with dir() and help()

From Learning Python, Chapter 15 (The Documentation Interlude: the dir
function and PyDoc's help) and Chapter 23 (Module Namespaces). My own
summary, for py-64.

## Key ideas
- A namespace is a place where names live: your program has one, each
  function call has one, and each module box is one.
- `dir(module)` gives a sorted list of the names inside a module. Names that
  start with `_` are Python's own or private; skip them with
  `[n for n in dir(m) if not n.startswith("_")]`.
- `dir()` with nothing inside lists the names in your program right now.
- `"sqrt" in dir(math)` checks whether a module has a name.
- `help(thing)` prints the docstring and the parameters of a function (or a
  whole module). It works on your own functions too (py-43 docstrings).
- The usual way to explore: import, dir to see the names, help on the one
  you want, then try it.
- Reading a module name with the dot looks inside that box only, so two
  modules can both have a name like `floor` without trouble.

## Order to teach
1. dir() of your own program. 2. dir(module), skipping _ names.
3. "name" in dir(m). 4. help(function) of a module and of your own.

## Common beginner mistakes
- `help(math.sqrt())`: the brackets call it (with no value, a TypeError);
  pass the function itself.
- `dir(math)` before `import math` (NameError).
- Expecting dir to show what a name does (that is help).
- `help("sqrt")` with quotes looks for a topic named sqrt, not math's function.
