# Notes: import

From Learning Python, Chapter 22 (Modules: The Big Picture), Chapter 23
(Module Coding Basics) and the as part of Chapter 25, plus trying it out.
My own summary, for py-61.

## Key ideas
- A module is a box of ready-made names (functions and values) kept in its
  own file. Python ships with many of them (the standard library); math is one.
- `import math` does three things the first time: finds the module, runs it to
  fill the box, and makes the name `math` in your program point at the box.
- Names inside the box are reached with a dot: `math.sqrt(16)`, `math.pi`.
  The dot means "look inside this box", not a normal variable lookup.
- `from math import sqrt` loads the same box, then copies just the name sqrt
  into your program. You write `sqrt(16)` with no dot, and there is no name
  `math` at all.
- `as` renames: `import math as m` (use `m.sqrt`), `from math import pi as half_turn`.
- import is an ordinary line that runs. A name from a module only exists
  after its import line ran, so imports go at the top.
- Unit 10 used `from pathlib import Path`, `import csv`, `import json` as
  "copy this line": they are exactly these two forms.

## Order to teach
1. import math and the dot. 2. Why a module (names kept apart, no clash).
3. from ... import name, and that no module name is made.
4. as for a short name. 5. Importing twice reuses the same box.

## Common beginner mistakes
- Using `sqrt(9)` after `import math` (NameError: needs `math.sqrt`).
- Using `math.sqrt` after only `from math import sqrt` (NameError: math).
- Wrong case or spelling: `import Math` (ModuleNotFoundError).
- `import math.sqrt` (sqrt is a name inside math, not a module).
- Typo after the dot: `math.squareroot` (AttributeError).
