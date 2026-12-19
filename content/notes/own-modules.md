# Notes: your own module

From Learning Python, Chapter 23 (Module Coding Basics: module creation,
imports happen only once) and Chapter 25 (Mixed Usage Modes: __name__ and
__main__). My own summary, for py-63.

## Key ideas
- Any .py file is a module. Save functions in `shapes.py`, and another file
  in the same folder can `import shapes` (no .py in the import line).
- The first import runs the whole file from top to bottom. Every name made at
  the top level of the file (def, =, import) becomes a name in the module box.
- A print at the top of the module runs during that first import.
- A second import of the same module in one run does not run the file again;
  Python reuses the box it already made. So a module runs once.
- Every module has `__name__`. In the file you run it is "__main__"; in a file
  that was imported it is the module's own name ("shapes").
- `if __name__ == "__main__":` at the bottom of a module holds code that runs
  only when you run that file directly (a quick test or demo), not on import.
- The module's names live in its own box: a variable in shapes.py does not
  clash with one of the same name in the main program.

## Order to teach
1. Two files, import and the dot. 2. The file runs on import (a print shows).
3. Import twice: runs once. 4. __name__ in each file. 5. The __main__ guard.

## Common beginner mistakes
- Writing `import shapes.py` (ModuleNotFoundError: shapes.py is not a module name).
- Putting test prints at the top of the module, so they show on every import.
- Expecting a second import to run the file again.
- Saving the module with a different name than the import uses.
