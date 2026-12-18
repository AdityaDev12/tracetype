# Notes: local and global names

Source chapters read: Learning Python, "Scopes" (scope basics, the LEGB rule,
the built-in scope, the global statement) and "The Benchmarking Interlude"
(gotcha: local names are found before the code runs). My own summary, for py-41.

## Key ideas
- Each call gets its own fresh set of names: the local scope. Parameters and
  every name stored inside the body live there, and they vanish when the call
  ends. The next call starts empty again.
- Names stored at the top level of the file are global. A function can read a
  global without doing anything special.
- Looking up a name: Python tries local first, then global, then built-in
  (print, len...). The first place that has it wins. (A fourth ring,
  enclosing functions, comes later with nested defs.)
- Storing a name inside a function makes it local for the whole body, decided
  before the body runs. So a body that reads `count` and later stores
  `count = ...` (or `count += 1`) fails on the read: UnboundLocalError.
- Storing a name inside a function never changes a global of the same name;
  it makes a separate local one.
- `global count` at the top of the body makes stores go to the global. It works,
  but hidden changes to globals make programs hard to follow. Better: pass the
  value in and return the new value.
- Changing a list in place (append) is not storing a name, so it works on a
  global list without global (but is still a hidden change).
- A local name with the same name as a built-in (sum, list) hides it.

## Order to teach
1. Locals vanish after the call. 2. Reading a global. 3. Same name inside and
outside are two names. 4. UnboundLocalError. 5. global, and the better way.

## Common beginner mistakes
- Using a function's local after the call (NameError).
- `count += 1` on a global inside a function.
- Expecting a store inside a function to change the global.
- Naming a variable sum or list and then calling it.
