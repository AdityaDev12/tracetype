"""TraceType Python runtime (trace format v2).

One module, used in two places so tracing and grading are identical everywhere:
  - offline by scripts/trace_lesson.py (real CPython) to generate lesson data
  - in the browser inside Pyodide (src/languages/python/worker.ts) to trace and
    grade the learner's own code

Everything returns plain dicts/lists/strings so results cross into JavaScript
as JSON. The shape is described in src/engine/types.ts (TraceStep and friends).

Trace v2, per step (one step per finished line):
  line, stdout, vars                 as in v1 (vars = module-level names)
  func, locals                       innermost function frame, as in v1
  stack   [{func, line, locals}]     every active function frame, outermost first
  main    line                       with a stack: the line the main program waits on
  heap    {id: object}               lists, dicts, sets, objects... by stable id
  events  [{kind, ...}]              what happened: call, return, yield, test,
                                     loop, break, continue, raise, unwind,
                                     caught, finally, exit (a with block left
                                     by an error), input, expr (and pipe,
                                     pipeitem, piperesult with the pipes option)
  files   {path: text}               the virtual folder, only when it changed
Values are {repr, type} plus "ref" (heap id) for containers and objects, and
"text" (the real characters) for strings.
An error that stops the program is {type, message, line} plus "tb" (the
traceback, [{line, func}] oldest call first) and "events" (what happened after
the last finished line, such as raise and the failing line's expr).

Options (all optional), the same for trace, run and tests:
  stdin   ["typed", "answers"]   what input() returns, in order
  files   {"name.txt": "text"}   seed the virtual folder (and record it)
  expr    [line numbers]         record expression steps for these lines
  pipes   true                   record how items go through comprehensions,
                                 sorted/min/max with a key, map and filter
                                 (events pipe, pipeitem, piperesult)
  methods true                   record the methods of built-in types (str,
                                 list...) as "types" on the step where a value
                                 of that type first shows up (objects panel)
"""

import ast
import builtins
import copy
import dis
import hashlib
import importlib
import inspect
import io
import json
import os
import re
import shutil
import sys
import tempfile
import traceback
import types
import warnings
from contextlib import redirect_stdout

TRACE_VERSION = 2
FILENAME = "<lesson>"
MAX_STEPS = 5000  # trace limit: more steps than this is treated as a runaway loop
MAX_RUN_LINES = 200_000  # run and tests: lines of learner code before giving up
MAX_REPR = 200
MAX_TEXT = 200
MAX_ITEMS = 50
MAX_HEAP = 150
MAX_FILE = 4000
MAX_FILES = 20
MAX_EXPR_STEPS = 40
MAX_NAMES = 30  # names listed for a module that comes with Python (the ones the code uses first)
HELPER = "__tt_v"
SUB_HELPER = "__tt_s"
FMT_HELPER = "__tt_f"
PIPE_HELPER = "__tt_p"
_ADDRESS = re.compile(r" at 0x[0-9a-fA-F]+")
_IMPORT_PATH = re.compile(r" \((?:/|[A-Za-z]:\\|unknown location)[^()]*\)$")
CO_OPTIMIZED = 0x1


class StepLimit(Exception):
    pass


# ---------------------------------------------------------------- values


def _is_user_class(t):
    return isinstance(t, type) and t.__module__ == "__main__"


def _default_repr(value):
    return type(value).__repr__ is object.__repr__


def safe_repr(value, depth=0):
    """repr() without memory addresses (they change every run), capped."""
    if depth > 6:
        return "..."
    try:
        if isinstance(value, (types.FunctionType, types.BuiltinFunctionType)):
            text = f"<function {value.__name__}>"
        elif isinstance(value, type):
            text = f"<class '{value.__qualname__}'>"
        elif isinstance(value, types.ModuleType):
            text = f"<module '{value.__name__}'>"
        elif type(value) in (list, tuple, set, frozenset, dict):
            text = _container_repr(value, depth)
        elif _default_repr(value) and not isinstance(value, BaseException):
            text = f"<{type(value).__qualname__} object>"
        else:
            text = repr(value)
    except Exception:  # noqa: BLE001 - a broken __repr__ in learner code
        text = f"<{type(value).__qualname__} object>"
    text = _ADDRESS.sub("", text)
    if len(text) > MAX_REPR:
        text = text[: MAX_REPR - 3] + "..."
    return text


def _container_repr(value, depth):
    if isinstance(value, dict):
        items = list(value.items())
        body = ", ".join(f"{safe_repr(k, depth + 1)}: {safe_repr(v, depth + 1)}" for k, v in items[:MAX_ITEMS])
        return "{" + body + (", ..." if len(items) > MAX_ITEMS else "") + "}"
    items = list(value)
    if isinstance(value, (set, frozenset)):
        items = set_order(items)
        if not items:
            return "set()" if isinstance(value, set) else "frozenset()"
        body = ", ".join(safe_repr(v, depth + 1) for v in items[:MAX_ITEMS])
        body = "{" + body + "}"
        return body if isinstance(value, set) else f"frozenset({body})"
    body = ", ".join(safe_repr(v, depth + 1) for v in items[:MAX_ITEMS])
    if len(items) > MAX_ITEMS:
        body += ", ..."
    if isinstance(value, tuple):
        return "(" + body + ("," if len(items) == 1 else "") + ")"
    return "[" + body + "]"


def set_order(items):
    """Set items in a fixed order (sorted, or by their repr when they cannot be
    compared), because the real order of a set of strings changes every run."""
    try:
        return sorted(items)
    except TypeError:
        return sorted(items, key=safe_repr)


def _heap_kind(value):
    t = type(value)
    if t in (list, tuple, dict, set, frozenset, range):
        return t.__name__ if t is not frozenset else "set"
    if isinstance(value, types.FunctionType):
        return "function"
    if isinstance(value, types.ModuleType):
        return "module"
    if isinstance(value, types.GeneratorType):
        return "generator"
    if isinstance(value, io.IOBase):
        return "file"
    if _is_user_class(value):
        return "class"
    if _is_user_class(t) and not isinstance(value, BaseException):
        return "object"
    return None


_METHOD_TYPES = (str, int, float, bool, list, dict, tuple, set)


def type_methods(t):
    """The public methods of a built-in type, sorted (str: capitalize, center...)."""
    return sorted(k for k in dir(t) if not k.startswith("_") and callable(getattr(t, k, None)))


def describe(value):
    """A value as v1 knew it: repr and type name. Kept for old callers."""
    return {"repr": safe_repr(value), "type": type(value).__name__}


class Heap:
    """Gives every container/object a small stable id ("o1", "o2"...) for the
    whole run, and keeps the objects alive so Python cannot reuse their id()."""

    def __init__(self, plain_ids=False):
        self.ids = {}
        self.keep = []
        self.plain_ids = plain_ids  # also give str/int/float... values an "id"
        self.home = None  # the sandbox folder: modules from there are the learner's own files
        self.wanted = set()  # names the code reads with a dot or copies with from

    def ref(self, obj):
        key = id(obj)
        if key not in self.ids:
            self.ids[key] = f"o{len(self.ids) + 1}"
            self.keep.append(obj)
        return self.ids[key]

    def value(self, v, todo=None):
        out = {"repr": safe_repr(v), "type": type(v).__name__}
        if isinstance(v, str):
            out["text"] = v[:MAX_TEXT]
            if len(v) > MAX_TEXT:
                out["more"] = len(v) - MAX_TEXT
        elif _heap_kind(v):
            out["ref"] = self.ref(v)
            if todo is not None:
                todo.append(v)
        if self.plain_ids and "ref" not in out:
            out["id"] = self.ref(v)
        return out

    def names(self, mapping, todo):
        out = {}
        for name, v in list(mapping.items()):
            if name.startswith(("__", ".")):
                continue  # helpers, and Python's hidden .0 in a generator expression
            out[name] = self.value(v, todo)
        return out

    def obj(self, v, todo):
        kind = _heap_kind(v)
        o = {"kind": kind, "type": type(v).__name__}
        if kind in ("list", "tuple", "set"):
            items = list(v)
            if kind == "set":
                items = set_order(items)  # set order is not stable between runs
            o["items"] = [self.value(x, todo) for x in items[:MAX_ITEMS]]
            if len(items) > MAX_ITEMS:
                o["more"] = len(items) - MAX_ITEMS
        elif kind == "dict":
            items = list(v.items())
            o["items"] = [[self.value(k, todo), self.value(x, todo)] for k, x in items[:MAX_ITEMS]]
            if len(items) > MAX_ITEMS:
                o["more"] = len(items) - MAX_ITEMS
        elif kind == "range":
            o.update(start=v.start, stop=v.stop, step=v.step, len=len(v))
        elif kind == "function":
            code = v.__code__
            n = code.co_argcount + code.co_kwonlyargcount
            n += bool(code.co_flags & 0x04) + bool(code.co_flags & 0x08)
            o.update(name=v.__name__, params=list(code.co_varnames[:n]))
            defaults = {}
            pos = v.__defaults__ or ()
            if pos:
                names = code.co_varnames[code.co_argcount - len(pos) : code.co_argcount]
                defaults.update({k: self.value(x, todo) for k, x in zip(names, pos)})
            for k, x in (v.__kwdefaults__ or {}).items():
                defaults[k] = self.value(x, todo)
            if defaults:
                o["defaults"] = defaults
        elif kind == "module":
            o.update(self.module(v, todo))
        elif kind == "generator":
            frame = v.gi_frame
            state = _gen_state(v)
            o.update(name=v.__name__, state=state, line=frame.f_lineno if frame and state != "new" else None)
        elif kind == "file":
            o.update(name=str(getattr(v, "name", "")), mode=getattr(v, "mode", ""), closed=v.closed)
            # tell() flushes a file open for writing, which would save its text
            # early, so the position is only asked of files being read.
            if not v.closed and not v.writable():
                try:
                    o["pos"] = v.tell()
                except Exception:  # noqa: BLE001
                    pass
            if getattr(v, "_tt_pending", "") and not v.closed:
                o["unsaved"] = len(v._tt_pending.replace("\r\n", "\n"))  # written, not saved to the file yet
            done = getattr(v, "_tt_read", None)
            if done is not None and ("r" in o["mode"] or "+" in o["mode"]):
                o["read"] = done  # characters read so far (the read cursor)
        elif kind == "class":
            o["name"] = v.__qualname__
            o["bases"] = [b.__qualname__ for b in v.__bases__ if b is not object]
            # The learner's own parent classes, by heap id (the lookup path climbs them).
            o["baseRefs"] = [self.value(b, todo)["ref"] for b in v.__bases__ if _is_user_class(b)]
            attrs, methods = {}, []
            for k, x in v.__dict__.items():
                if isinstance(x, (types.FunctionType, staticmethod, classmethod, property)):
                    methods.append(k)
                elif not k.startswith("__"):
                    attrs[k] = self.value(x, todo)
            o["attrs"], o["methods"] = attrs, methods
        elif kind == "object":
            o["cls"] = type(v).__qualname__
            o["classRef"] = self.value(type(v), todo)["ref"]
            attrs = getattr(v, "__dict__", None)
            if attrs is None:
                attrs = {s: getattr(v, s) for s in getattr(type(v), "__slots__", ()) if hasattr(v, s)}
            o["attrs"] = {k: self.value(x, todo) for k, x in list(attrs.items())[:MAX_ITEMS]}
        return o

    def module(self, v, todo):
        """A module box: where it comes from and the names inside it. A file from
        the virtual folder shows its names with their values; a module that
        comes with Python (or an installed package) lists its names only."""
        out = {"name": v.__name__}
        file = getattr(v, "__file__", None)
        names = sorted(k for k in vars(v) if isinstance(k, str))
        home = self.home
        full = os.path.realpath(file) if isinstance(file, str) else None
        if home and full and full.startswith(os.path.realpath(home) + os.sep):
            out["source"] = "yours"
            out["file"] = os.path.relpath(full, os.path.realpath(home)).replace(os.sep, "/")
            attrs = {}
            for k in list(vars(v)):  # in the order the file made them
                if not isinstance(k, str) or k.startswith("__"):
                    continue
                attrs[k] = self.value(vars(v)[k], todo)
                if len(attrs) >= MAX_ITEMS:
                    break
            out["attrs"] = attrs
            out["modname"] = getattr(v, "__name__", "")
            return out
        # Built in or from the standard library: the same "comes with Python"
        # (math is built into Pyodide but a separate file in CPython).
        out["source"] = "package" if full and "site-packages" in full else "python"
        public = [k for k in names if not k.startswith("_")]
        used = [k for k in public if k in self.wanted]
        rest = [k for k in public if k not in self.wanted]
        out["names"] = sorted(used + rest[: max(0, MAX_NAMES - len(used))])
        if len(public) > len(out["names"]):
            out["more"] = len(public) - len(out["names"])
        return out

    def snapshot(self, todo):
        heap = {}
        while todo and len(heap) < MAX_HEAP:
            v = todo.pop(0)
            key = self.ref(v)
            if key in heap:
                continue
            heap[key] = self.obj(v, todo)
        return heap


_GEN_STATES = {"GEN_CREATED": "new", "GEN_RUNNING": "running", "GEN_SUSPENDED": "paused", "GEN_CLOSED": "done"}


def _gen_state(g):
    return _GEN_STATES.get(inspect.getgeneratorstate(g), "paused")


def snapshot(namespace):
    """Module-level names as {name: {repr, type}} (used by run and tests)."""
    out = {}
    for name, value in list(namespace.items()):
        if name.startswith("__"):
            continue
        out[name] = describe(value)
    return out


def error_info(exc):
    """The error as Python prints it, plus the line in the learner's code."""
    line = None
    for frame in traceback.extract_tb(exc.__traceback__):
        if frame.filename == FILENAME:
            line = frame.lineno
    if isinstance(exc, SyntaxError) and exc.filename == FILENAME:
        line = exc.lineno
    # TracebackException adds the "Did you mean" hint Python shows for typos.
    te = traceback.TracebackException.from_exception(exc)
    message = "".join(te.format_exception_only()).strip().splitlines()[-1]
    message = _ADDRESS.sub("", message)
    if isinstance(exc, ImportError):
        # "cannot import name 'x' from 'm' (/path/to/m.py)": the path differs on every computer.
        message = _IMPORT_PATH.sub("", message)
    return {"type": type(exc).__name__, "message": message, "line": line}


# ---------------------------------------------------------------- sandbox


class TextIOWrapper(io.TextIOWrapper):
    """A real text file, as open() gives it, that also counts the characters
    read so far (the files panel's read cursor). tell() cannot say this while
    a for loop reads the file, so the count is kept here. Reading through
    iteration, readlines() and csv all go through readline() or read().
    It also keeps the text written but not saved yet: Python holds small
    writes in memory until the file is flushed or closed, and the tracer
    shows that text without flushing (which would change what the program
    sees)."""

    _tt_read = 0
    _tt_pending = ""

    def write(self, text):
        n = super().write(text)
        self._tt_pending += text
        return n

    def flush(self):
        super().flush()
        self._tt_pending = ""

    def read(self, size=-1):
        text = super().read(size)
        if self._tt_read is not None:
            self._tt_read += len(text)
        return text

    def readline(self, size=-1):
        text = super().readline(size)
        if self._tt_read is not None:
            self._tt_read += len(text)
        return text

    def seek(self, cookie, whence=0):
        pos = super().seek(cookie, whence)
        self._tt_read = 0 if pos == 0 else None  # elsewhere: position unknown
        return pos

    def __repr__(self):
        return f"<_io.TextIOWrapper name={self.name!r} mode={self.mode!r} encoding={self.encoding!r}>"


def _open(file, mode="r", buffering=-1, encoding=None, errors=None, newline=None, closefd=True, opener=None):
    """open() for learner code: the same file object Python gives, in UTF-8 on
    every computer (so offline and browser runs match), counting what is read."""
    if "b" not in mode and encoding is None:
        encoding = "utf-8"
    f = io.open(file, mode, buffering, encoding, errors, newline, closefd, opener)
    if type(f) is not io.TextIOWrapper:
        return f  # binary files are left as they are
    settings = dict(encoding=f.encoding, errors=f.errors, newline=newline, line_buffering=f.line_buffering, write_through=f.write_through)
    wrapped = TextIOWrapper(f.detach(), **settings)
    wrapped.mode = mode
    return wrapped


class Sandbox:
    """Fresh namespace, fake stdin and a private temp folder for one run."""

    def __init__(self, options):
        options = options or {}
        self.stdin = [str(s) for s in options.get("stdin") or []]
        self.used = 0
        self.record_files = "files" in options and options["files"] is not None
        self.seed = options.get("files") or {}
        self.on_input = None
        self.buffer = io.StringIO()
        self.dir = None
        self.old_cwd = None

    def namespace(self):
        b = dict(builtins.__dict__)
        b["input"] = self.input
        b["open"] = _open
        return {"__name__": "__main__", "__builtins__": b}

    def input(self, prompt=""):
        prompt = str(prompt)
        self.buffer.write(prompt)
        if self.used >= len(self.stdin):
            raise EOFError("EOF when reading a line")
        value = self.stdin[self.used]
        self.used += 1
        # Echo the answer like a terminal does, so output reads naturally.
        self.buffer.write(value + "\n")
        if self.on_input:
            self.on_input(prompt, value, self.used - 1)
        return value

    def __enter__(self):
        self.old_cwd = os.getcwd()
        self.dir = tempfile.mkdtemp(prefix="tt_")
        for name, text in self.seed.items():
            path = os.path.join(self.dir, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
        os.chdir(self.dir)
        # import finds the learner's own modules in the virtual folder, like a
        # script's own folder. No __pycache__ is written there.
        sys.path.insert(0, self.dir)
        self._bytecode = sys.dont_write_bytecode
        sys.dont_write_bytecode = True
        importlib.invalidate_caches()
        self._warn = warnings.catch_warnings()
        self._warn.__enter__()
        warnings.simplefilter("ignore", ResourceWarning)
        return self

    def __exit__(self, *exc):
        self._warn.__exit__(None, None, None)
        # Forget the learner's modules, so the next run imports (and runs) them fresh.
        home = os.path.realpath(self.dir) + os.sep
        for name, mod in list(sys.modules.items()):
            file = getattr(mod, "__file__", None)
            if isinstance(file, str) and (os.path.realpath(file).startswith(home) or file.startswith(self.dir + os.sep)):
                del sys.modules[name]
        if self.dir in sys.path:
            sys.path.remove(self.dir)
        sys.dont_write_bytecode = self._bytecode
        os.chdir(self.old_cwd)
        shutil.rmtree(self.dir, ignore_errors=True)
        return False

    def files(self, keep=()):
        if not self.record_files:
            return None
        out = {}
        for root, _dirs, names in os.walk(self.dir):
            for n in sorted(names):
                full = os.path.join(root, n)
                rel = os.path.relpath(full, self.dir).replace(os.sep, "/")
                try:
                    with open(full, encoding="utf-8") as f:
                        text = f.read(MAX_FILE + 1)
                except (UnicodeDecodeError, OSError):
                    text = "<binary file>"
                out[rel] = text[:MAX_FILE]
                if len(out) >= MAX_FILES:
                    return out
        # Text written but not saved yet (the heap keeps the file objects alive).
        for obj in keep:
            if isinstance(obj, TextIOWrapper) and not obj.closed and 0 < len(obj._tt_pending) < 8192:
                name = str(obj.name)
                full = name if os.path.isabs(name) else os.path.join(self.dir, name)
                rel = os.path.relpath(os.path.normpath(full), self.dir).replace(os.sep, "/")
                if rel in out:
                    # Shown as a reader sees it: \r\n (csv rows) becomes \n, as for saved text.
                    out[rel] = (out[rel] + obj._tt_pending.replace("\r\n", "\n"))[:MAX_FILE]
        return dict(sorted(out.items()))


# ---------------------------------------------------------------- static analysis


def _span(body):
    return (body[0].lineno, max(getattr(s, "end_lineno", s.lineno) for s in body))


class Shape:
    """Facts about the code that never change while it runs."""

    def __init__(self, tree, lines):
        self.tests = {}  # line -> {"stmt", "body": (a, b)}
        self.jumps = {}  # line -> ("break" | "continue", loop line)
        self.handlers = set()
        self.heads = {}  # except line -> first line of its body
        self.head_of = {}  # line in an except body -> its except line
        self.finally_lines = set()
        self.for_lines = set()
        self.with_lines = set()  # a with line runs again when its block ends (closing up)
        self.imports = {}  # line -> [{"module", "as"} or {"module", "names": [{"name", "as"}]}]
        self._walk(tree, lines, None)

    def _walk(self, node, lines, loop):
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.If):
                text = lines[child.lineno - 1].lstrip() if child.lineno <= len(lines) else ""
                stmt = "elif" if text.startswith("elif") else "if"
                self.tests[child.lineno] = {"stmt": stmt, "body": _span(child.body)}
            elif isinstance(child, ast.While):
                self.tests[child.lineno] = {"stmt": "while", "body": _span(child.body)}
            elif isinstance(child, (ast.For, ast.AsyncFor)):
                self.tests[child.lineno] = {"stmt": "for", "body": _span(child.body)}
                self.for_lines.add(child.lineno)
            elif isinstance(child, ast.match_case):
                self.tests[child.pattern.lineno] = {"stmt": "case", "body": _span(child.body)}
            elif isinstance(child, (ast.Break, ast.Continue)) and loop is not None:
                self.jumps[child.lineno] = ("break" if isinstance(child, ast.Break) else "continue", loop)
            elif isinstance(child, ast.ExceptHandler):
                self.handlers.update(range(child.lineno, (child.end_lineno or child.lineno) + 1))
                a, b = _span(child.body)
                self.heads[child.lineno] = a
                for n in range(a, b + 1):
                    self.head_of.setdefault(n, child.lineno)
            elif isinstance(child, (ast.With, ast.AsyncWith)):
                self.with_lines.add(child.lineno)
            elif isinstance(child, ast.Import):
                for a in child.names:
                    imp = {"module": a.name}
                    if a.asname:
                        imp["as"] = a.asname
                    self.imports.setdefault(child.lineno, []).append(imp)
            elif isinstance(child, ast.ImportFrom) and child.module and not child.level:
                names = []
                for a in child.names:
                    n = {"name": a.name}
                    if a.asname:
                        n["as"] = a.asname
                    names.append(n)
                self.imports.setdefault(child.lineno, []).append({"module": child.module, "names": names})
            elif isinstance(child, (ast.Try, ast.TryStar)) and child.finalbody:
                a, b = _span(child.finalbody)
                self.finally_lines.update(range(a, b + 1))
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
                self._walk(child, lines, None)
            elif isinstance(child, (ast.For, ast.AsyncFor, ast.While)):
                self._walk(child, lines, child.lineno)
            else:
                self._walk(child, lines, loop)


# ---------------------------------------------------------------- expression steps

_LEAVES = (ast.Lambda, ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)
_NO_EXPR = (ast.Yield, ast.YieldFrom, ast.Await)


def _expr_root(stmt):
    """The expression to show reducing for a statement, and whether the root
    itself should be recorded (a bare print(...) call should not)."""
    if isinstance(stmt, (ast.Assign, ast.AugAssign, ast.AnnAssign, ast.Return)) and stmt.value is not None:
        return stmt.value, True
    if isinstance(stmt, ast.Expr):
        return stmt.value, not isinstance(stmt.value, ast.Call)
    if isinstance(stmt, (ast.If, ast.While, ast.Assert)):
        return stmt.test, True
    if isinstance(stmt, ast.Match):
        return stmt.subject, True
    if isinstance(stmt, ast.For):
        return stmt.iter, True
    return None, False


class _Number(ast.NodeVisitor):
    """Gives each expression node that will be recorded an id (attribute _tt)."""

    def __init__(self, counter):
        self.counter = counter

    def mark(self, node):
        node._tt = self.counter[0]
        self.counter[0] += 1

    def visit(self, node):
        if isinstance(node, ast.Constant):
            return
        if isinstance(node, _LEAVES):
            self.mark(node)
            return
        if isinstance(node, ast.Call):
            # The function itself (print, len, obj.method) is not a value step,
            # but in a chain like s.strip().title() the inner call is.
            if isinstance(node.func, ast.Attribute) and not isinstance(node.func.value, ast.Name):
                self.visit(node.func.value)
            for a in node.args:
                self.visit(a)
            for k in node.keywords:
                self.visit(k.value)
            self.mark(node)
            return
        if isinstance(node, ast.NamedExpr):
            self.visit(node.value)
            self.mark(node)
            return
        if isinstance(node, ast.FormattedValue):
            self.visit(node.value)  # the format spec stays as written
            return
        if isinstance(node, (ast.Starred, ast.Slice, ast.keyword)) or not isinstance(node, ast.expr):
            self.generic_visit(node)
            return
        if getattr(node, "ctx", None) is not None and not isinstance(node.ctx, ast.Load):
            return
        self.generic_visit(node)
        self.mark(node)


class _Wrap(ast.NodeTransformer):
    """Replaces each numbered node with __tt_v(id, node) so its real value is
    recorded at the moment Python computes it (short-circuit included)."""

    def visit(self, node):
        node = self.generic_visit(node)
        hole = getattr(node, "_ttf", None)
        if hole is not None and isinstance(node, ast.FormattedValue):
            args = [ast.Constant(hole[0]), ast.Constant(hole[1]), node.value]
            node.value = ast.copy_location(ast.Call(func=ast.Name(id=FMT_HELPER, ctx=ast.Load()), args=args, keywords=[]), node.value)
            return node
        nid = getattr(node, "_tt", None)
        if nid is None or not isinstance(node, ast.expr):
            return node
        if isinstance(node, ast.Subscript) and isinstance(node.ctx, ast.Load):
            # __tt_s(id, seq, is_slice, a, b, c): records which positions were used.
            sl = node.slice
            if isinstance(sl, ast.Slice):
                parts = [sl.lower, sl.upper, sl.step]
                args = [ast.Constant(nid), node.value, ast.Constant(True)] + [x if x is not None else ast.Constant(None) for x in parts]
            else:
                args = [ast.Constant(nid), node.value, ast.Constant(False), sl, ast.Constant(None), ast.Constant(None)]
            call = ast.Call(func=ast.Name(id=SUB_HELPER, ctx=ast.Load()), args=args, keywords=[])
            return ast.copy_location(call, node)
        call = ast.Call(func=ast.Name(id=HELPER, ctx=ast.Load()), args=[ast.Constant(nid), node], keywords=[])
        return ast.copy_location(call, node)


class _Sub(ast.NodeTransformer):
    def __init__(self, vals):
        self.vals = vals

    def visit(self, node):
        nid = getattr(node, "_tt", None)
        if nid is not None and nid in self.vals:
            return ast.Name(id=self.vals[nid], ctx=ast.Load())
        return self.generic_visit(node)


def _render(root, vals, prefix, suffix):
    text = ast.unparse(_Sub(vals).visit(copy.deepcopy(root)))
    return prefix + text + suffix


def _ids_under(node):
    return {n._tt for n in ast.walk(node) if hasattr(n, "_tt")}


class ExprPlan:
    """Which lines get expression steps, and how to draw them."""

    def __init__(self, tree, lines, wanted):
        self.lines = {}  # line -> (root copy, prefix, suffix, record_root)
        self.nodes = {}  # id -> node in the root copy
        self.subs = {}  # subscript id -> (sequence code, key code)
        self.formats = {}  # f-string id -> {"template", "holes"}
        self.joined = {}  # expression id of an f-string -> f-string id
        if not wanted:
            return
        source = "\n".join(lines)
        counter = [0]
        for stmt in ast.walk(tree):
            if not isinstance(stmt, ast.stmt) or stmt.lineno not in wanted or stmt.lineno in self.lines:
                continue
            root, record_root = _expr_root(stmt)
            if root is None or any(isinstance(n, _NO_EXPR) for n in ast.walk(root)):
                continue
            _Number(counter).visit(root)
            if not record_root and hasattr(root, "_tt"):
                del root._tt
            for n in ast.walk(root):
                if isinstance(n, ast.Subscript) and hasattr(n, "_tt"):
                    self.subs[n._tt] = (ast.unparse(n.value), ast.unparse(n.slice))
                elif isinstance(n, ast.JoinedStr) and hasattr(n, "_tt"):
                    self._plan_fstring(n, source)
            src = lines[root.lineno - 1] if root.lineno <= len(lines) else ""
            prefix = src[: root.col_offset].strip() + " " if root.col_offset else ""
            prefix = prefix.lstrip()
            suffix = ":" if isinstance(stmt, (ast.If, ast.While, ast.For)) else ""
            if isinstance(stmt, ast.For):
                prefix = "for " + ast.unparse(stmt.target) + " in "
            elif isinstance(stmt, ast.AugAssign):
                prefix = ast.unparse(stmt.target) + " " + _AUG.get(type(stmt.op), "?") + "= "
            elif isinstance(stmt, ast.Assign):
                prefix = " = ".join(ast.unparse(t) for t in stmt.targets) + " = "
            elif isinstance(stmt, ast.If):
                prefix = "elif " if src.lstrip().startswith("elif") else "if "
            elif isinstance(stmt, ast.While):
                prefix = "while "
            elif isinstance(stmt, ast.Return):
                prefix = "return "
            elif isinstance(stmt, ast.Assert):
                prefix = "assert "
            elif isinstance(stmt, ast.Match):
                prefix, suffix = "match ", ":"
            display = copy.deepcopy(root)
            self.lines[stmt.lineno] = (display, prefix, suffix)
            for n in ast.walk(display):
                if hasattr(n, "_tt"):
                    self.nodes[n._tt] = n

    def _plan_fstring(self, node, source):
        jid = len(self.formats)
        holes = []
        for v in node.values:
            if not isinstance(v, ast.FormattedValue):
                continue
            spec = None
            fs = v.format_spec
            if fs is None:
                spec = ""
            elif all(isinstance(x, ast.Constant) for x in fs.values):
                spec = "".join(x.value for x in fs.values)
            conv = chr(v.conversion) if v.conversion != -1 else None
            v._ttf = (jid, len(holes))
            holes.append({"code": ast.unparse(v.value), "spec": spec, "conv": conv})
        template = ast.get_source_segment(source, node) or ast.unparse(node)
        self.formats[jid] = {"template": template, "holes": holes}
        self.joined[node._tt] = jid

    def steps(self, line, records):
        """records: [(id, repr text)] in the order Python computed them."""
        root, prefix, suffix = self.lines[line]
        vals = {}
        out = [{"text": _render(root, vals, prefix, suffix)}]
        leaves = False
        for nid, text in records:
            node = self.nodes.get(nid)
            if node is None:
                continue
            skipped = []
            if isinstance(node, (ast.BoolOp, ast.IfExp)):
                for part in (node.values if isinstance(node, ast.BoolOp) else [node.body, node.orelse]):
                    ids = _ids_under(part)
                    if ids and not (ids & vals.keys()):
                        skipped.append(_render(part, vals, "", ""))
            if isinstance(node, (ast.Name, ast.Attribute)) and not skipped:
                if text.startswith("-"):
                    text = f"({text})"
                vals[nid] = text
                leaves = True
                continue
            if leaves:
                out.append({"text": _render(root, vals, prefix, suffix)})
                leaves = False
            part = _render(node, vals, "", "")
            value = text
            if text.startswith("-") and node is not root:
                text = f"({text})"
            vals[nid] = text
            step = {"text": _render(root, vals, prefix, suffix), "part": part, "value": value}
            if skipped:
                step["skipped"] = skipped
            out.append(step)
        if leaves:
            out.append({"text": _render(root, vals, prefix, suffix)})
        # Drop repeats (a step that changed nothing visible).
        clean = []
        for s in out:
            if not clean or clean[-1]["text"] != s["text"] or s.get("skipped"):
                clean.append(s)
        return clean[:MAX_EXPR_STEPS]


_AUG = {
    ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.FloorDiv: "//", ast.Mod: "%",
    ast.Pow: "**", ast.LShift: "<<", ast.RShift: ">>", ast.BitOr: "|", ast.BitXor: "^", ast.BitAnd: "&",
    ast.MatMult: "@",
}


# ---------------------------------------------------------------- pipelines


def _as_load(target):
    """A for target (x, or k, v) as an expression that reads it, or None."""
    if isinstance(target, ast.Name):
        return ast.Name(id=target.id, ctx=ast.Load())
    if isinstance(target, (ast.Tuple, ast.List)):
        parts = [_as_load(t) for t in target.elts]
        if any(p is None for p in parts):
            return None
        return ast.Tuple(elts=parts, ctx=ast.Load())
    return None


def _target_text(target):
    if isinstance(target, ast.Tuple):
        return ", ".join(ast.unparse(t) for t in target.elts)
    return ast.unparse(target)


_COMP_FORMS = {ast.ListComp: "list", ast.SetComp: "set", ast.DictComp: "dict", ast.GeneratorExp: "gen"}


class _Pipes(ast.NodeTransformer):
    """For the pipeline panel: wraps parts of comprehensions, sorted/min/max
    with a key, and map/filter in __tt_p(op, pipe id, value) so each item's
    trip (item, filter test, new value, key) is recorded as it happens.
    Every call gives its value back unchanged, so the program runs the same."""

    def __init__(self):
        self.info = {}  # pipe id -> what the code says (source, tests, ...)
        self.lazy = {}  # id(node) -> pipe id, for pipes that make items only when asked

    def _new(self, node, info):
        pid = len(self.info)
        info["line"] = node.lineno
        self.info[pid] = info
        return pid

    def _h(self, op, pid, value, like):
        call = ast.Call(func=ast.Name(id=PIPE_HELPER, ctx=ast.Load()), args=[ast.Constant(op), ast.Constant(pid), value], keywords=[])
        return ast.copy_location(call, like)

    def _comp(self, node):
        gens = node.generators
        target = _as_load(gens[0].target) if len(gens) == 1 and not gens[0].is_async else None
        if target is None:
            return self.generic_visit(node)
        g = gens[0]
        form = _COMP_FORMS[type(node)]
        info = {"form": form, "source": ast.unparse(g.iter), "var": _target_text(g.target), "tests": [ast.unparse(t) for t in g.ifs]}
        if form == "dict":
            info["out"] = f"{ast.unparse(node.key)}: {ast.unparse(node.value)}"
        else:
            info["out"] = ast.unparse(node.elt)
        pid = self._new(node, info)
        node = self.generic_visit(node)
        g = node.generators[0]
        g.iter = self._h("begin", pid, g.iter, g.iter)
        ast.copy_location(target, g.target)
        g.ifs = [self._h("item", pid, target, g.target)] + [self._h("test", pid, t, t) for t in g.ifs]
        if form == "dict":
            node.key = self._h("okey", pid, node.key, node.key)
            node.value = self._h("out", pid, node.value, node.value)
        else:
            node.elt = self._h("out", pid, node.elt, node.elt)
        if form == "gen":
            self.lazy[id(node)] = pid
            return node
        return self._h("result", pid, node, node)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = _comp

    def visit_Call(self, node):
        name = node.func.id if isinstance(node.func, ast.Name) else None
        kw = {k.arg: k for k in node.keywords if k.arg}
        info = None
        if name in ("sorted", "min", "max") and len(node.args) == 1 and "key" in kw:
            info = {"form": name, "source": ast.unparse(node.args[0]), "key": ast.unparse(kw["key"].value)}
            if "reverse" in kw:
                info["reverse"] = ast.unparse(kw["reverse"].value)
        elif name in ("map", "filter") and len(node.args) >= 2 and not (
            name == "filter" and isinstance(node.args[0], ast.Constant) and node.args[0].value is None
        ):
            info = {"form": name, "source": ", ".join(ast.unparse(a) for a in node.args[1:]), "func": ast.unparse(node.args[0])}
        pid = self._new(node, info) if info else None
        by = ast.unparse(node.func)
        node = self.generic_visit(node)
        if pid is not None and name in ("sorted", "min", "max"):
            node.args[0] = self._h("begin", pid, node.args[0], node.args[0])
            k = next(k for k in node.keywords if k.arg == "key")
            k.value = self._h("fn", pid, k.value, k.value)
            return self._h("result", pid, node, node)
        if pid is not None:
            node.args[0] = self._h("fn", pid, node.args[0], node.args[0])
            node.args[1] = self._h("begin", pid, node.args[1], node.args[1])
            self.lazy[id(node)] = pid
            return node
        out = node
        for a in node.args:
            inner = self.lazy.get(id(a))
            if inner is not None:
                # list(map(...)), sum(x for x in ...): this call asks for every item.
                self.info[inner]["by"] = by
                out = self._h("result", inner, out, node)
        return out


_SHOWN = (list, tuple, str, range, dict, set, frozenset)


# ---------------------------------------------------------------- tracing


def _is_yield(frame):
    try:
        return dis.opname[frame.f_code.co_code[frame.f_lasti]] == "YIELD_VALUE"
    except Exception:  # noqa: BLE001
        return False


def run_trace(source, options=None):
    """Run code and record one step per finished line (format v2, see top)."""
    options = options or {}
    box = Sandbox(options)
    heap = Heap(bool(options.get("ids")))
    steps = []
    events = []  # waiting for the next step
    state = {"printed": 0, "files": None}
    pending = {}  # frame id -> line that is running
    raised = set()  # frames whose running line raised
    inflight = {}  # frame id -> exception type name not handled yet
    last_line = {}  # frame id -> last finished line
    rounds = {}  # (frame id, loop line) -> round number
    seen_exc = {}
    gen_frames = set()
    records = {}  # frame id -> [(expr node id, repr)]
    loaded = []  # modules imported so far, in order (kept in the heap every step)
    typed = set()  # built-in types whose methods were recorded (methods option)
    lines = source.split("\n")

    try:
        tree = ast.parse(source, FILENAME)
    except SyntaxError as exc:
        return {"version": TRACE_VERSION, "steps": [], "stdout": "", "vars": {}, "error": error_info(exc)}
    shape = Shape(tree, lines)
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute):
            heap.wanted.add(node.attr)
        elif isinstance(node, ast.alias):
            heap.wanted.add(node.name)
    plan = ExprPlan(tree, lines, set(options.get("expr") or []))
    pipes = None
    if options.get("pipes"):
        pipes = _Pipes()
        tree = ast.fix_missing_locations(pipes.visit(tree))
    if plan.lines:
        tree = ast.fix_missing_locations(_Wrap().visit(tree))
    code = compile(tree, FILENAME, "exec")
    namespace = box.namespace()

    holes_done = {}  # (frame id, f-string id) -> [hole info]

    def tt_v(nid, value, frame=None):
        frame = frame or sys._getframe(1)
        records.setdefault(id(frame), []).append((nid, safe_repr(value)))
        jid = plan.joined.get(nid)
        if jid is not None:
            info = plan.formats[jid]
            done = holes_done.pop((id(frame), jid), [])
            emit({"kind": "format", "line": frame.f_lineno, "template": info["template"], "holes": done, "text": value[:MAX_TEXT]})
        return value

    def tt_s(nid, seq, is_slice, a, b, c):
        frame = sys._getframe(1)
        key = slice(a, b, c) if is_slice else a
        target, code_key = plan.subs[nid]
        ev = None
        if isinstance(seq, (str, list, tuple, range)):
            n = len(seq)
            ev = {"kind": "index", "line": frame.f_lineno, "target": target, "key": code_key, "len": n}
            if is_slice:
                try:
                    ev["picked"] = list(range(*key.indices(n)))[:MAX_ITEMS]
                    ev["slice"] = True
                except Exception:  # noqa: BLE001 - a bad slice raises below
                    pass
            elif isinstance(key, int):
                i = key + n if key < 0 else key
                ev["at"] = key
                ev["picked"] = [i] if 0 <= i < n else []
        try:
            res = seq[key]
        except BaseException:
            if ev is not None:
                ev["error"] = True
                emit_last(ev)  # this line never finishes, so show it on the step before
            raise
        if ev is not None:
            ev["value"] = safe_repr(res)
            emit(ev)
        return tt_v(nid, res, frame)

    def tt_f(jid, k, value):
        frame = sys._getframe(1)
        hole = dict(plan.formats[jid]["holes"][k])
        conv = hole["conv"]
        shown = repr(value) if conv == "r" else str(value) if conv == "s" else ascii(value) if conv == "a" else value
        hole["value"] = safe_repr(value)
        if hole["spec"] is not None:
            try:
                hole["result"] = format(shown, hole["spec"])[:MAX_TEXT]
            except Exception as exc:  # noqa: BLE001 - the real f-string raises the same error next
                hole["error"] = f"{type(exc).__name__}: {exc}"
                info = plan.formats[jid]
                done = holes_done.pop((id(frame), jid), [])
                emit_last({"kind": "format", "line": frame.f_lineno, "template": info["template"], "holes": done + [hole], "text": None})
                return value
        holes_done.setdefault((id(frame), jid), []).append(hole)
        return value

    pipe_runs = {}  # pipe id -> the run in progress

    def new_row(run, item):
        run["count"] += 1
        if run["count"] > MAX_ITEMS:
            run["row"] = None
            return None
        row = {"kind": "pipeitem", "id": run["id"], "n": run["count"] - 1, "item": safe_repr(item)}
        run["objs"].append(item)
        run["row"] = row
        emit(row)
        return row

    def tt_p(op, pid, value):
        if op == "begin":
            prev = pipe_runs.get(pid)
            n = prev["n"] + 1 if prev else 1
            ev = {"kind": "pipe", "id": f"p{pid}.{n}", **pipes.info[pid]}
            if "tests" in ev:
                ev["tests"] = list(ev["tests"])
            if type(value) in _SHOWN:
                ev["value"] = safe_repr(value)
            pipe_runs[pid] = {"n": n, "id": ev["id"], "form": ev["form"], "count": 0, "objs": [], "row": None}
            emit(ev)
            return value
        if op == "fn":
            func = value

            def wrapper(*args, **kwargs):
                # Looked up at call time: map(f, xs) wraps f before xs begins.
                run = pipe_runs.get(pid)
                r = new_row(run, args[0] if len(args) == 1 else args) if run else None
                res = func(*args, **kwargs)
                if r is not None:
                    if run["form"] == "filter":
                        try:
                            r["ok"] = bool(res)
                        except Exception:  # noqa: BLE001
                            pass
                    r["key" if run["form"] in ("sorted", "min", "max") else "out"] = safe_repr(res)
                return res

            return wrapper
        run = pipe_runs.get(pid)
        if run is None:
            return True if op == "item" else value
        if op == "item":
            new_row(run, value)
            return True
        row = run["row"]
        if op == "test":
            if row is not None:
                try:
                    row["ok"] = bool(value)
                except Exception:  # noqa: BLE001 - the real if raises the same error
                    pass
            return value
        if op in ("out", "okey"):
            if row is not None:
                row["out" if op == "out" else "outKey"] = safe_repr(value)
            return value
        if op == "result":
            ev = {"kind": "piperesult", "id": run["id"], "value": safe_repr(value)}
            objs = run["objs"]
            if run["form"] == "sorted" and isinstance(value, list):
                used, order = set(), []
                for v in value[:MAX_ITEMS]:
                    hit = next((i for i, o in enumerate(objs) if o is v and i not in used), None)
                    if hit is None:
                        order = None
                        break
                    used.add(hit)
                    order.append(hit)
                if order is not None:
                    ev["order"] = order
            elif run["form"] in ("min", "max"):
                hit = next((i for i, o in enumerate(objs) if o is value), None)
                if hit is not None:
                    ev["pick"] = hit
            if run["count"] > MAX_ITEMS:
                ev["more"] = run["count"] - MAX_ITEMS
            emit(ev)
            return value
        return value

    namespace[HELPER] = tt_v
    namespace[SUB_HELPER] = tt_s
    namespace[FMT_HELPER] = tt_f
    if pipes is not None:
        namespace[PIPE_HELPER] = tt_p

    def emit(ev):
        events.append(ev)

    def emit_last(ev):
        # Keep order: if something is already waiting, this comes after it.
        if steps and not events:
            steps[-1].setdefault("events", []).append(ev)
        else:
            events.append(ev)

    box.on_input = lambda prompt, value, i: emit({"kind": "input", "prompt": prompt, "value": value, "index": i})

    def user_frames(frame):
        out = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == FILENAME and f.f_code.co_name != "<module>":
                out.append(f)
            f = f.f_back
        out.reverse()
        return out

    def imported(line, failed):
        """import events for a line that just ran: which module, the name it got
        (or the names copied out with from), and whether it was loaded (and,
        for a file of your own, run) for the first time."""
        out = []
        for imp in shape.imports.get(line, []):
            name = imp["module"]
            if "names" not in imp and "as" not in imp:
                name = name.split(".")[0]  # import a.b makes the name a, the top package
            mod = sys.modules.get(name)
            if failed or mod is None:
                continue
            ev = {"kind": "import", "line": line, **copy.deepcopy(imp)}
            ev["ref"] = heap.ref(mod)
            ev["first"] = not any(m is mod for m in loaded)
            if ev["first"]:
                loaded.append(mod)
            out.append(ev)
        return out

    def record(frame, line, nxt, failed=False):
        text = box.buffer.getvalue()
        todo = list(loaded)
        step = {"line": line, "stdout": text[state["printed"] :], "vars": heap.names(namespace, todo)}
        state["printed"] = len(text)
        frames = user_frames(frame)
        if frames:
            stack = []
            for f in frames:
                stack.append({
                    "func": f.f_code.co_name,
                    "line": line if f is frame else f.f_lineno,
                    "locals": heap.names(dict(f.f_locals), todo),
                })
            step["stack"] = stack
            top = frames[0].f_back
            while top is not None and not (top.f_code.co_filename == FILENAME and top.f_code.co_name == "<module>"):
                top = top.f_back
            if top is not None:
                step["main"] = top.f_lineno  # the line the main program is waiting on
            if frames[-1] is frame:
                step["func"] = stack[-1]["func"]
                step["locals"] = stack[-1]["locals"]
        h = heap.snapshot(todo)
        if h:
            step["heap"] = h
        key = id(frame)
        evs = list(events)
        events.clear()
        if line in shape.imports:
            evs.extend(imported(line, failed))
            todo.extend(m for m in loaded if heap.ref(m) not in h)
            h.update(heap.snapshot(todo))
            if h:
                step["heap"] = h
        info = shape.tests.get(line)
        if info:
            a, b = info["body"]
            entered = nxt is not None and a <= nxt <= b
            if info["stmt"] in ("if", "elif", "while", "case"):
                evs.append({"kind": "test", "line": line, "stmt": info["stmt"], "result": entered})
            if info["stmt"] in ("for", "while"):
                prev = last_line.get(key)
                fresh = prev is None or not (a <= prev <= b)
                n = 0 if fresh else rounds.get((key, line), 0)
                if entered:
                    n += 1
                rounds[(key, line)] = n
                ev = {"kind": "loop", "line": line, "stmt": info["stmt"], "round": n}
                if not entered:
                    ev["done"] = True
                evs.append(ev)
        if line in shape.jumps:
            kind, loop = shape.jumps[line]
            evs.append({"kind": kind, "line": line, "loop": loop})
        recs = records.pop(key, None)
        if recs is not None and line in plan.lines:
            try:
                evs.append({"kind": "expr", "line": line, "steps": plan.steps(line, recs)})
            except Exception:  # noqa: BLE001 - a drawing problem must never break the run
                pass
        if evs:
            step["events"] = evs
        if options.get("methods"):
            values = [v for k, v in list(namespace.items()) if not k.startswith(("__", "."))]
            for f in frames:
                values.extend(v for k, v in dict(f.f_locals).items() if not k.startswith(("__", ".")))
            fresh = {}
            for v in values:
                t = type(v)
                if t in _METHOD_TYPES and t not in typed:
                    typed.add(t)
                    fresh[t.__name__] = type_methods(t)
            if fresh:
                step["types"] = fresh
        files = box.files(heap.keep)
        if files is not None and files != state["files"]:
            step["files"] = files
            state["files"] = files
        last_line[key] = line
        steps.append(step)
        if len(steps) > MAX_STEPS:
            raise StepLimit(f"stopped after {MAX_STEPS} steps")

    def local_tracer(frame, event, arg):
        key = id(frame)
        if event == "line":
            ln = frame.f_lineno
            if key in inflight:
                tname = inflight[key]
                if ln in shape.finally_lines:
                    if pending.get(key) not in shape.finally_lines:
                        emit({"kind": "finally", "line": ln})
                elif ln in shape.heads and shape.heads[ln] != ln:
                    pass  # an except line is checked: caught only if its body runs next
                elif ln in shape.with_lines and pending.get(key) != ln:
                    # The with block closes its file on the way out; the error carries on.
                    emit({"kind": "exit", "line": ln})
                else:
                    inflight.pop(key)
                    emit({"kind": "caught", "type": tname, "line": shape.head_of.get(ln, ln)})
            if key in pending and pending[key] == ln and ln not in shape.tests:
                return local_tracer  # same line again (a comprehension): one step
            failed = key in raised
            raised.discard(key)
            if key in pending:
                record(frame, pending[key], ln, failed)
            pending[key] = ln
        elif event == "exception":
            exc_type, exc, _tb = arg
            if exc_type in (StopIteration, StopAsyncIteration, GeneratorExit) and (
                frame.f_lineno in shape.for_lines or frame.f_code.co_name.startswith("<")
            ):
                return local_tracer  # how loops end, not an error
            raised.add(key)
            inflight[key] = exc_type.__name__
            func = frame.f_code.co_name
            if id(exc) not in seen_exc:
                seen_exc[id(exc)] = exc
                recs = records.pop(key, None)
                if recs is not None and frame.f_lineno in plan.lines:
                    try:  # the values worked out before the line failed (an assert test)
                        emit({"kind": "expr", "line": frame.f_lineno, "steps": plan.steps(frame.f_lineno, recs)})
                    except Exception:  # noqa: BLE001
                        pass
                emit({
                    "kind": "raise",
                    "type": exc_type.__name__,
                    "message": error_info(exc)["message"],
                    "line": frame.f_lineno,
                    "func": func,
                })
            else:
                emit({"kind": "unwind", "func": func, "line": frame.f_lineno})
        elif event == "return":
            failed = key in raised
            if key in pending:
                line = pending.pop(key)
                if not failed:
                    record(frame, line, None)
            func = frame.f_code.co_name
            if func != "<module>" and not failed:
                if _is_yield(frame):
                    ev = {"kind": "yield", "func": func, "value": heap.value(arg)}
                    g = getattr(frame, "f_generator", None)
                    if g is not None:
                        ev["gen"] = heap.ref(g)
                    emit_last(ev)
                else:
                    emit_last({"kind": "return", "func": func, "value": heap.value(arg)})
            raised.discard(key)
            inflight.pop(key, None)
            records.pop(key, None)
            if not _is_yield(frame):
                last_line.pop(key, None)
        return local_tracer

    def global_tracer(frame, event, arg):
        c = frame.f_code
        if c.co_filename != FILENAME:
            return None
        if c.co_name != "<module>":
            if not c.co_flags & CO_OPTIMIZED:
                return None  # a class body: its step is the class line itself
            key = id(frame)
            g = getattr(frame, "f_generator", None) if c.co_flags & 0x20 else None
            if key in gen_frames:
                ev = {"kind": "resume", "func": c.co_name}
                if g is not None:
                    ev["gen"] = heap.ref(g)
                emit(ev)
            else:
                if c.co_flags & 0x20:  # generator
                    gen_frames.add(key)
                todo = []
                ev = {"kind": "call", "func": c.co_name, "args": heap.names(dict(frame.f_locals), todo)}
                if g is not None:
                    ev["gen"] = heap.ref(g)
                emit(ev)
        return local_tracer

    error_holder = []
    with box:
        heap.home = box.dir
        old = sys.gettrace()
        sys.settrace(global_tracer)
        try:
            with redirect_stdout(box.buffer):
                try:
                    exec(code, namespace)
                except BaseException as exc:  # noqa: BLE001 - learner code can raise anything
                    error_holder.append(exc)
        finally:
            sys.settrace(old)
        final_files = box.files(heap.keep)
        for obj in heap.keep:
            if isinstance(obj, io.IOBase) and not obj.closed:
                try:
                    obj.close()
                except Exception:  # noqa: BLE001
                    pass
    error = None
    if error_holder:
        error = error_info(error_holder[0])
        if isinstance(error_holder[0], StepLimit):
            error = {"type": "Timeout", "message": str(error_holder[0]), "line": None}
        else:
            # The traceback, oldest call first, as Python prints it.
            tb = [{"line": f.lineno, "func": f.name} for f in traceback.extract_tb(error_holder[0].__traceback__) if f.filename == FILENAME]
            if tb:
                error["tb"] = tb
            if events:
                error["events"] = list(events)  # what happened after the last finished line
    for name in (HELPER, SUB_HELPER, FMT_HELPER, PIPE_HELPER):
        namespace.pop(name, None)
    out = {
        "version": TRACE_VERSION,
        "steps": steps,
        "stdout": box.buffer.getvalue(),
        "vars": snapshot(namespace),
        "error": error,
    }
    if events:
        out["events"] = events
    if final_files is not None:
        out["files"] = final_files
    if box.stdin:
        out["stdin"] = {"given": len(box.stdin), "used": box.used}
    return out


# ---------------------------------------------------------------- running and grading


def run_program(source, pre="", post="", options=None):
    """Run pre + source + post without tracing. Returns stdout, vars and error.
    Lines are numbered as in `source` (pre and post run separately)."""
    box = Sandbox(options)
    namespace = box.namespace()
    error = None
    stage = "pre"
    count = [0]

    def limit(frame, event, arg):
        # Count lines of the learner's code so a runaway loop stops (offline too).
        if frame.f_code.co_filename != FILENAME:
            return None

        def per_line(frame, event, arg):
            if event == "line":
                count[0] += 1
                if count[0] > MAX_RUN_LINES:
                    raise StepLimit(f"stopped after {MAX_RUN_LINES} lines")
            return per_line

        return per_line

    with box:
        old = sys.gettrace()
        sys.settrace(limit)
        try:
            with redirect_stdout(box.buffer):
                if pre:
                    exec(compile(pre, "<setup>", "exec"), namespace)
                stage = "code"
                exec(compile(source, FILENAME, "exec"), namespace)
                stage = "post"
                if post:
                    exec(compile(post, "<check>", "exec"), namespace)
        except BaseException as exc:  # noqa: BLE001
            error = error_info(exc)
            error["stage"] = stage
            if isinstance(exc, StepLimit):
                error = {"type": "Timeout", "message": f"Timeout: {exc}", "line": None, "stage": stage}
        finally:
            sys.settrace(old)
        files = box.files()
    out = {"stdout": box.buffer.getvalue(), "vars": snapshot(namespace), "error": error}
    if files is not None:
        out["files"] = files
    return out


def normalize_output(text):
    lines = [l.rstrip() for l in text.replace("\r\n", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def _test_options(t):
    opts = {}
    if "stdin" in t:
        opts["stdin"] = t["stdin"]
    if "files" in t:
        opts["files"] = t["files"]
    return opts


def run_tests(source, tests):
    """Hidden tests for Fix, Modify, Make and projects.

    Each test: {"name": str, "pre"?: code run first, "post"?: code with asserts
    run after, "stdout"?: exact expected output, "stdin"?: typed answers,
    "files"?: seeded files}. Returns one result per test:
    {"name", "ok", "message", "got"?, "expected"?}.
    """
    results = []
    for t in tests:
        r = run_program(source, t.get("pre", ""), t.get("post", ""), _test_options(t))
        err = r["error"]
        res = {"name": t["name"], "ok": True, "message": ""}
        if err and err["stage"] != "post":
            res.update(ok=False, message=err["message"], error=err)
        elif err:
            # A failed check: the assert message is written for the learner.
            msg = err["message"]
            if msg.startswith("AssertionError: "):
                msg = msg[len("AssertionError: "):]
            elif msg == "AssertionError":
                msg = "a check did not pass"
            res.update(ok=False, message=msg)
        elif "stdout" in t and normalize_output(r["stdout"]) != normalize_output(t["stdout"]):
            res.update(
                ok=False,
                message="the output is not what was expected",
                got=normalize_output(r["stdout"]),
                expected=normalize_output(t["stdout"]),
            )
        results.append(res)
    return results


def same_ast(a, b):
    """True if two programs mean the same thing: spaces, quote style and extra
    parentheses do not matter."""
    try:
        return ast.dump(ast.parse(a)) == ast.dump(ast.parse(b))
    except SyntaxError:
        return False


def canonical_hash(obj):
    """sha256 of an item's authored fields. Must match canonicalHash() in
    src/engine/hash.ts: sorted keys, no spaces, unicode kept as is."""
    text = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def source_of(lines):
    return "\n".join(lines) + "\n"


_OPS = {"trace": run_trace, "run": run_program, "tests": run_tests, "same_ast": same_ast}


def call(op, args_json):
    """Entry point for the browser worker: JSON in, JSON out."""
    args = json.loads(args_json)
    return json.dumps(_OPS[op](*args), ensure_ascii=False)
