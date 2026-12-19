# Notes: installing packages with pip and venv

Beyond the book (Learning Python predates venv). From the Python tutorial
pages on virtual environments and installing modules, and from running the
commands on macOS with zsh. My own summary, for py-65.

## Key ideas
- The standard library comes with Python (math, random, json...). Packages
  like numpy and pandas are made by other people and installed separately.
- pip downloads a package and saves it in a folder called site-packages,
  where import looks for it.
- A virtual environment (`python3 -m venv .venv`) is a folder in your project
  with its own python and its own site-packages. Each project gets one, so one
  project's packages never clash with another's.
- `source .venv/bin/activate` (zsh, macOS) switches the terminal to it; the
  prompt shows (.venv). `deactivate` switches back.
- With it active: `pip install pandas` installs pandas and what it needs
  (numpy and more); `pip list` shows what is installed.
- `sys.prefix` is the folder of the Python that runs; inside a venv it differs
  from `sys.base_prefix`.
- `importlib.util.find_spec("name")` says whether a module can be found,
  without importing it (None when it cannot).
- This site runs Python in the browser (Pyodide), which loads its own copies
  of packages; there is no terminal or pip here.

## Order to teach
1. Standard library vs packages. 2. The commands, one by one, with the folder
picture. 3. Checking from Python what is installed. 4. A friendly message when
a package is missing.

## Common beginner mistakes
- Running pip install without activating the venv (installs in the wrong place).
- Typing the commands into Python instead of the terminal (SyntaxError).
- Committing the .venv folder to git (it is big and per computer).
- Expecting `import pandas` to work before it is installed (ModuleNotFoundError).
