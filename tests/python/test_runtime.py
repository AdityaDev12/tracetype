"""Tests for the Python runtime (trace format v2).

Run with: npm run test:py  (or python3 -m unittest discover -s tests/python)
The same runtime.py runs in Pyodide, so these tests cover both tracers.
"""

import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src" / "languages" / "python"))

import runtime as rt  # noqa: E402


def trace(src, **opts):
    return rt.run_trace(src, opts)


def events(r, kind):
    out = []
    for s in r["steps"]:
        out += [e for e in s.get("events", []) if e["kind"] == kind]
    return out + [e for e in r.get("events", []) if e["kind"] == kind]


def lines(r):
    return [s["line"] for s in r["steps"]]


class Basics(unittest.TestCase):
    def test_one_step_per_finished_line(self):
        r = trace("a = 1\nb = a + 1\nprint(b)\n")
        self.assertEqual(lines(r), [1, 2, 3])
        self.assertEqual(r["steps"][2]["stdout"], "2\n")
        self.assertEqual(r["version"], 2)
        self.assertIsNone(r["error"])

    def test_strings_carry_their_characters(self):
        r = trace('word = "hi"\n')
        v = r["steps"][0]["vars"]["word"]
        self.assertEqual(v, {"repr": "'hi'", "type": "str", "text": "hi"})

    def test_uncaught_error_stops_and_is_reported(self):
        r = trace("a = 1\nb = c\nd = 2\n")
        self.assertEqual(lines(r), [1])
        self.assertEqual(r["error"]["type"], "NameError")
        self.assertEqual(r["error"]["line"], 2)
        self.assertEqual(events(r, "raise")[0]["line"], 2)

    def test_syntax_error(self):
        r = trace("a = (\n")
        self.assertEqual(r["steps"], [])
        self.assertEqual(r["error"]["type"], "SyntaxError")

    def test_runaway_loop_is_stopped(self):
        r = trace("while True:\n    pass\n")
        self.assertEqual(r["error"]["type"], "Timeout")

    def test_no_memory_addresses(self):
        r = trace("class Box:\n    pass\nb = Box()\nitems = [b]\n")
        vars_ = r["steps"][-1]["vars"]
        self.assertEqual(vars_["b"]["repr"], "<Box object>")
        self.assertEqual(vars_["items"]["repr"], "[<Box object>]")
        self.assertNotIn("0x", str(r))


class Heap(unittest.TestCase):
    def test_two_names_one_list_share_a_ref(self):
        r = trace("a = [1, 2]\nb = a\nb.append(3)\nc = list(a)\n")
        last = r["steps"][-1]
        self.assertEqual(last["vars"]["a"]["ref"], last["vars"]["b"]["ref"])
        self.assertNotEqual(last["vars"]["a"]["ref"], last["vars"]["c"]["ref"])
        items = last["heap"][last["vars"]["a"]["ref"]]["items"]
        self.assertEqual([i["repr"] for i in items], ["1", "2", "3"])

    def test_ids_are_stable_across_steps(self):
        r = trace("a = []\na.append(1)\na.append(2)\n")
        refs = {s["vars"]["a"]["ref"] for s in r["steps"]}
        self.assertEqual(len(refs), 1)

    def test_nested_containers(self):
        r = trace('d = {"k": [1, (2, 3)]}\n')
        s = r["steps"][0]
        d = s["heap"][s["vars"]["d"]["ref"]]
        self.assertEqual(d["kind"], "dict")
        key, val = d["items"][0]
        self.assertEqual(key["text"], "k")
        inner = s["heap"][val["ref"]]
        self.assertEqual(inner["kind"], "list")
        self.assertEqual(s["heap"][inner["items"][1]["ref"]]["kind"], "tuple")

    def test_sets_are_sorted_for_stable_output(self):
        r = trace('s = {"pear", "fig", "apple"}\n')
        st = r["steps"][0]
        items = st["heap"][st["vars"]["s"]["ref"]]["items"]
        self.assertEqual([i["text"] for i in items], ["apple", "fig", "pear"])

    def test_set_values_show_in_a_fixed_order(self):
        r = trace('s = {"plum", "fig", "kiwi"}\nn = {10, 2, 33}\nm = {1, "a"}\n')
        st = r["steps"][-1]
        self.assertEqual(st["vars"]["s"]["repr"], "{'fig', 'kiwi', 'plum'}")
        self.assertEqual(st["vars"]["n"]["repr"], "{2, 10, 33}")
        self.assertEqual([i["repr"] for i in st["heap"][st["vars"]["n"]["ref"]]["items"]], ["2", "10", "33"])
        self.assertEqual(st["vars"]["m"]["repr"], "{'a', 1}")  # cannot be compared: by repr

    def test_range_is_described_not_expanded(self):
        r = trace("r = range(2, 10, 3)\n")
        st = r["steps"][0]
        self.assertEqual(st["heap"][st["vars"]["r"]["ref"]], {"kind": "range", "type": "range", "start": 2, "stop": 10, "step": 3, "len": 3})

    def test_objects_point_to_their_class(self):
        src = "class Dog:\n    legs = 4\n    def __init__(self, name):\n        self.name = name\n    def bark(self):\n        return 1\nd = Dog('Rex')\n"
        r = trace(src)
        st = r["steps"][-1]
        obj = st["heap"][st["vars"]["d"]["ref"]]
        self.assertEqual(obj["kind"], "object")
        self.assertEqual(obj["attrs"]["name"]["text"], "Rex")
        cls = st["heap"][obj["classRef"]]
        self.assertEqual(cls["kind"], "class")
        self.assertEqual(cls["methods"], ["__init__", "bark"])
        self.assertEqual(cls["attrs"]["legs"]["repr"], "4")

    def test_class_body_is_not_traced_as_a_function(self):
        r = trace("class A:\n    x = 1\n    y = 2\na = A()\n")
        self.assertFalse(any(s.get("func") == "A" for s in r["steps"]))

    def test_size_caps(self):
        r = trace("big = list(range(500))\ntext = 'x' * 1000\n")
        st = r["steps"][-1]
        obj = st["heap"][st["vars"]["big"]["ref"]]
        self.assertEqual(len(obj["items"]), rt.MAX_ITEMS)
        self.assertEqual(obj["more"], 500 - rt.MAX_ITEMS)
        self.assertEqual(len(st["vars"]["text"]["text"]), rt.MAX_TEXT)
        self.assertLessEqual(len(st["vars"]["text"]["repr"]), rt.MAX_REPR)

    def test_modules_are_values(self):
        r = trace("import math\n")
        st = r["steps"][0]
        self.assertEqual(st["vars"]["math"]["repr"], "<module 'math'>")
        self.assertEqual(st["heap"][st["vars"]["math"]["ref"]]["kind"], "module")


class Stack(unittest.TestCase):
    def test_full_call_stack(self):
        src = "def f(n):\n    if n == 0:\n        return 0\n    return f(n - 1)\nf(2)\n"
        r = trace(src)
        depths = [len(s.get("stack", [])) for s in r["steps"]]
        self.assertEqual(max(depths), 3)
        deepest = next(s for s in r["steps"] if len(s.get("stack", [])) == 3)
        self.assertEqual([fr["locals"]["n"]["repr"] for fr in deepest["stack"]], ["2", "1", "0"])
        self.assertEqual(deepest["stack"][0]["line"], 4)  # waiting on the call

    def test_main_line_while_in_a_call(self):
        r = trace("def f(n):\n    return n\nx = 1\ny = f(x)\n")
        inside = next(s for s in r["steps"] if s.get("stack"))
        self.assertEqual(inside["main"], 4)
        self.assertNotIn("main", r["steps"][0])

    def test_function_defaults_in_heap(self):
        r = trace("def tag(word, mark='!', *, n=2):\n    return word\n")
        st = r["steps"][0]
        fn = st["heap"][st["vars"]["tag"]["ref"]]
        self.assertEqual({k: v["repr"] for k, v in fn["defaults"].items()}, {"mark": "'!'", "n": "2"})
        r = trace("def bare(a):\n    return a\n")
        st = r["steps"][0]
        self.assertNotIn("defaults", st["heap"][st["vars"]["bare"]["ref"]])

    def test_call_and_return_events(self):
        r = trace("def add(a, b=1):\n    return a + b\nx = add(2)\n")
        call = events(r, "call")[0]
        self.assertEqual(call["func"], "add")
        self.assertEqual({k: v["repr"] for k, v in call["args"].items()}, {"a": "2", "b": "1"})
        self.assertEqual(events(r, "return")[0]["value"]["repr"], "3")

    def test_generators_yield_and_resume(self):
        r = trace("def g():\n    yield 1\n    yield 2\nfor v in g():\n    w = v\n")
        self.assertEqual([e["value"]["repr"] for e in events(r, "yield")], ["1", "2"])
        self.assertEqual(len(events(r, "resume")), 2)
        self.assertEqual(r["error"], None)
        self.assertEqual(events(r, "raise"), [])  # StopIteration is how loops end


class Branches(unittest.TestCase):
    def test_if_elif_else(self):
        src = "x = 5\nif x > 9:\n    a = 1\nelif x > 3:\n    a = 2\nelse:\n    a = 3\n"
        r = trace(src)
        self.assertEqual([(e["stmt"], e["result"]) for e in events(r, "test")], [("if", False), ("elif", True)])

    def test_if_without_else_false(self):
        r = trace("x = 1\nif x > 3:\n    y = 1\nz = 2\n")
        self.assertEqual(events(r, "test")[0]["result"], False)

    def test_match_case(self):
        src = 'c = "go"\nmatch c:\n    case "stop":\n        x = 0\n    case "go" | "run":\n        x = 1\n    case _:\n        x = 2\n'
        r = trace(src)
        self.assertEqual([(e["line"], e["result"]) for e in events(r, "test")], [(3, False), (5, True)])

    def test_for_rounds_and_done(self):
        r = trace("for i in range(3):\n    j = i\nk = 1\n")
        loops = events(r, "loop")
        self.assertEqual([e["round"] for e in loops], [1, 2, 3, 3])
        self.assertTrue(loops[-1].get("done"))

    def test_nested_loop_rounds_restart(self):
        src = "for a in range(2):\n    for b in range(2):\n        c = a + b\n"
        r = trace(src)
        inner = [e["round"] for e in events(r, "loop") if e["line"] == 2 and not e.get("done")]
        self.assertEqual(inner, [1, 2, 1, 2])

    def test_while_break_continue(self):
        src = "n = 0\nwhile n < 9:\n    n += 1\n    if n == 1:\n        continue\n    if n == 2:\n        break\n"
        r = trace(src)
        self.assertEqual([e["kind"] for s in r["steps"] for e in s.get("events", []) if e["kind"] in ("break", "continue")], ["continue", "break"])
        self.assertEqual(events(r, "break")[0]["loop"], 2)
        self.assertEqual([e["result"] for e in events(r, "test") if e["stmt"] == "while"], [True, True])

    def test_while_false_at_start(self):
        r = trace("n = 5\nwhile n < 3:\n    n += 1\n")
        self.assertEqual(events(r, "loop"), [{"kind": "loop", "line": 2, "stmt": "while", "round": 0, "done": True}])


class Exceptions(unittest.TestCase):
    def test_raise_unwind_caught(self):
        src = "def f():\n    raise ValueError('bad')\ntry:\n    f()\nexcept ValueError:\n    ok = 1\n"
        r = trace(src)
        self.assertEqual(events(r, "raise")[0]["func"], "f")
        self.assertEqual(events(r, "raise")[0]["message"], "ValueError: bad")
        self.assertEqual(events(r, "unwind")[0]["line"], 4)
        self.assertEqual(events(r, "caught")[0]["line"], 5)
        self.assertIsNone(r["error"])

    def test_finally_on_the_way_out(self):
        src = "try:\n    try:\n        1 / 0\n    finally:\n        z = 1\nexcept ZeroDivisionError:\n    w = 1\n"
        r = trace(src)
        self.assertEqual(events(r, "finally")[0]["line"], 5)
        self.assertEqual(events(r, "caught")[0]["line"], 6)

    def test_trailing_events_for_uncaught(self):
        r = trace("x = 1 / 0\n")
        self.assertEqual(r["events"][0]["type"], "ZeroDivisionError")
        self.assertEqual(r["error"]["events"][0]["type"], "ZeroDivisionError")

    def test_except_that_does_not_match_is_only_checked(self):
        src = "try:\n    int('x')\nexcept KeyError:\n    a = 1\nexcept ValueError:\n    b = 2\n"
        r = trace(src)
        self.assertEqual([e["line"] for e in events(r, "caught")], [5])
        self.assertEqual([s["line"] for s in r["steps"]], [1, 2, 3, 5, 6])

    def test_finally_runs_while_an_error_passes(self):
        src = "try:\n    x = 1 / 0\nexcept KeyError:\n    a = 1\nfinally:\n    z = 1\n"
        r = trace(src)
        self.assertEqual(events(r, "caught"), [])
        self.assertEqual(events(r, "finally")[0]["line"], 6)
        self.assertEqual(r["error"]["type"], "ZeroDivisionError")

    def test_traceback_oldest_call_first(self):
        src = "def inner(n):\n    return 10 / n\ndef outer():\n    return inner(0)\nouter()\n"
        r = trace(src)
        self.assertEqual(r["error"]["tb"], [{"line": 5, "func": "<module>"}, {"line": 4, "func": "outer"}, {"line": 2, "func": "inner"}])

    def test_failing_assert_keeps_its_values(self):
        r = trace("a = 4\nassert a == 5, 'not five'\n", expr=[2])
        ev = [e for e in r["error"]["events"] if e["kind"] == "expr"][0]
        self.assertEqual(ev["line"], 2)
        self.assertEqual(ev["steps"][-2]["text"], "assert 4 == 5")
        self.assertEqual(ev["steps"][-1]["value"], "False")


class Expressions(unittest.TestCase):
    def texts(self, r, line):
        ev = [e for e in events(r, "expr") if e["line"] == line]
        return [[s["text"] for s in e["steps"]] for e in ev]

    def test_precedence(self):
        r = trace("a = 2\nb = 3\nc = a + b * 4\n", expr=[3])
        self.assertEqual(self.texts(r, 3)[0], ["c = a + b * 4", "c = 2 + 3 * 4", "c = 2 + 12", "c = 14"])

    def test_each_step_says_what_was_computed(self):
        r = trace("t = int('4') * 2\n", expr=[1])
        steps = events(r, "expr")[0]["steps"]
        self.assertEqual([(s.get("part"), s.get("value")) for s in steps[1:]], [("int('4')", "4"), ("4 * 2", "8")])

    def test_parentheses(self):
        r = trace("c = (2 + 3) * 4\n", expr=[1])
        self.assertEqual(self.texts(r, 1)[0], ["c = (2 + 3) * 4", "c = 5 * 4", "c = 20"])

    def test_short_circuit_marks_skipped(self):
        r = trace("x = 0\nok = x > 1 and 10 / x > 2\n", expr=[2])
        steps = events(r, "expr")[0]["steps"]
        self.assertEqual(steps[-1]["text"], "ok = False")
        self.assertEqual(steps[-1]["skipped"], ["10 / x > 2"])

    def test_function_call_value(self):
        r = trace("def sq(n):\n    return n * n\nt = sq(3) + 1\n", expr=[3])
        self.assertEqual(self.texts(r, 3)[0], ["t = sq(3) + 1", "t = 9 + 1", "t = 10"])

    def test_print_args_reduce_but_not_print(self):
        r = trace("a = 2\nprint(a * 5)\n", expr=[2])
        self.assertEqual(self.texts(r, 2)[0], ["print(a * 5)", "print(2 * 5)", "print(10)"])

    def test_if_test_and_loops_repeat(self):
        r = trace("for i in range(2):\n    if i > 0:\n        pass\n", expr=[2])
        self.assertEqual([t[-1] for t in self.texts(r, 2)], ["if False:", "if True:"])

    def test_walrus_and_input(self):
        src = 'while (w := input()) != "q":\n    pass\n'
        r = trace(src, expr=[1], stdin=["a", "q"])
        self.assertEqual(self.texts(r, 1)[0], ["while (w := input()) != 'q':", "while (w := 'a') != 'q':", "while 'a' != 'q':", "while True:"])

    def test_augmented_assignment(self):
        r = trace("x = 3\nx += 2 * 2\n", expr=[2])
        self.assertEqual(self.texts(r, 2)[0], ["x += 2 * 2", "x += 4"])

    def test_negative_values_get_parentheses(self):
        r = trace("x = -3\ny = x ** 2\n", expr=[2])
        self.assertEqual(self.texts(r, 2)[0][1], "y = (-3) ** 2")

    def test_fstring_does_not_break(self):
        r = trace('p = 2.5\ns = f"{p:.2f} {p=}"\n', expr=[2])
        self.assertIsNone(r["error"])
        self.assertEqual(self.texts(r, 2)[0][-1], "s = '2.50 p=2.5'")

    def test_unmarked_lines_have_no_expr(self):
        r = trace("a = 1 + 2\n")
        self.assertEqual(events(r, "expr"), [])


class Stdin(unittest.TestCase):
    def test_answers_are_used_in_order_and_echoed(self):
        r = trace('a = input("A? ")\nb = input("B? ")\n', stdin=["1", "2"])
        self.assertEqual(r["stdout"], "A? 1\nB? 2\n")
        self.assertEqual([e["value"] for e in events(r, "input")], ["1", "2"])
        self.assertEqual(r["stdin"], {"given": 2, "used": 2})

    def test_running_out_of_answers_is_eof(self):
        r = trace("a = input()\nb = input()\n", stdin=["1"])
        self.assertEqual(r["error"]["type"], "EOFError")

    def test_no_stdin_at_all(self):
        r = trace("a = input()\n")
        self.assertEqual(r["error"]["type"], "EOFError")


class Files(unittest.TestCase):
    def test_seeded_and_written_files_are_recorded(self):
        src = 'text = open("in.txt").read()\nwith open("out.txt", "w") as f:\n    f.write(text.upper())\n'
        r = trace(src, files={"in.txt": "hi"})
        self.assertEqual(r["steps"][0]["files"], {"in.txt": "hi"})
        self.assertEqual(r["files"], {"in.txt": "hi", "out.txt": "HI"})
        f = next(o for s in r["steps"] for o in s.get("heap", {}).values() if o["kind"] == "file")
        self.assertEqual(f["mode"], "w")

    def test_files_never_touch_the_real_folder(self):
        before = os.getcwd()
        trace('open("leak.txt", "w").write("x")\n')
        self.assertEqual(os.getcwd(), before)
        self.assertFalse(os.path.exists(os.path.join(before, "leak.txt")))

    def test_each_run_starts_clean(self):
        trace('open("a.txt", "w").write("x")\n', files={})
        r = trace('import os\nn = len(os.listdir("."))\n', files={})
        self.assertEqual(r["steps"][-1]["vars"]["n"]["repr"], "0")

    def test_unclosed_file_is_still_recorded(self):
        r = trace('f = open("a.txt", "w")\nf.write("hey")\nn = 1\n', files={})
        self.assertEqual(r["steps"][1]["files"], {"a.txt": "hey"})
        self.assertEqual(r["files"], {"a.txt": "hey"})

    def test_read_cursor_follows_a_for_loop(self):
        src = 'f = open("t.txt")\nfirst = f.readline()\nfor line in f:\n    n = len(line)\nf.close()\n'
        r = trace(src, files={"t.txt": "ab\ncde\nf\n"})
        reads = [next(o for o in s["heap"].values() if o["kind"] == "file").get("read") for s in r["steps"]]
        self.assertEqual(reads, [0, 3, 7, 7, 9, 9, 9, 9])
        self.assertEqual(r["steps"][2]["vars"]["line"]["text"], "cde\n")

    def test_open_behaves_like_python(self):
        src = (
            'f = open("t.txt")\nnext(f)\ntry:\n    f.tell()\nexcept OSError as e:\n    msg = str(e)\n'
            'rows = open("t.txt").readlines()\nkind = type(f).__name__\nenc = f.encoding\nis_text = isinstance(f, __import__("io").TextIOWrapper)\n'
        )
        r = rt.run_program(src, options={"files": {"t.txt": "a\nb\n"}})
        v = r["vars"]
        self.assertEqual(v["msg"]["repr"], "'telling position disabled by next() call'")
        self.assertEqual(v["rows"]["repr"], "['a\\n', 'b\\n']")
        self.assertEqual(v["kind"]["repr"], "'TextIOWrapper'")
        self.assertEqual(v["enc"]["repr"], "'utf-8'")
        self.assertEqual(v["is_text"]["repr"], "True")
        self.assertEqual(v["f"]["repr"], "<_io.TextIOWrapper name='t.txt' mode='r' encoding='utf-8'>")

    def test_tracing_does_not_save_written_text_early(self):
        # Python keeps small writes in memory until close: another reader sees nothing yet.
        src = 'f = open("a.txt", "w")\nf.write("hi")\nseen = open("a.txt").read()\nf.close()\nafter = open("a.txt").read()\n'
        r = trace(src, files={})
        last = r["steps"][-1]["vars"]
        self.assertEqual(last["seen"]["repr"], "''")
        self.assertEqual(last["after"]["repr"], "'hi'")
        self.assertEqual(r["steps"][1]["files"], {"a.txt": "hi"})  # the panel still shows it
        f = r["steps"][1]["heap"]["o1"]
        self.assertEqual(f["unsaved"], 2)

    def test_error_leaving_a_with_block(self):
        src = 'try:\n    with open("a.txt") as f:\n        n = int(f.read())\nexcept ValueError:\n    ok = f.closed\n'
        r = trace(src, files={"a.txt": "x"})
        evs = [e for s in r["steps"] for e in s.get("events", [])]
        kinds = [(e["kind"], e.get("line")) for e in evs]
        self.assertEqual(kinds, [("raise", 3), ("exit", 2), ("caught", 4)])
        self.assertEqual(r["steps"][-1]["vars"]["ok"]["repr"], "True")

    def test_missing_file_error(self):
        r = trace('f = open("nope.txt")\n', files={})
        self.assertEqual(r["error"]["message"], "FileNotFoundError: [Errno 2] No such file or directory: 'nope.txt'")
        self.assertEqual(r["error"]["line"], 1)

    def test_pathlib(self):
        r = trace('from pathlib import Path\nPath("n.txt").write_text("ok")\nt = Path("n.txt").read_text()\n', files={})
        self.assertEqual(r["steps"][-1]["vars"]["t"]["text"], "ok")


class Strings(unittest.TestCase):
    """Index and slice events, f-string holes and plain-value ids (Unit 4)."""

    def test_index_and_negative_index(self):
        r = trace('w = "lemon"\na = w[1]\nb = w[-2]', expr=[2, 3])
        ev = events(r, "index")
        self.assertEqual([e["picked"] for e in ev], [[1], [3]])
        self.assertEqual(ev[1]["at"], -2)
        self.assertEqual(ev[1]["value"], "'o'")
        self.assertEqual(ev[0]["target"], "w")

    def test_slices_use_python_rules(self):
        r = trace('w = "lemonade"\na = w[2:5]\nb = w[::-2]\nc = w[3:99]\nd = w[6:2]', expr=[2, 3, 4, 5])
        picked = [e["picked"] for e in events(r, "index")]
        self.assertEqual(picked, [[2, 3, 4], [7, 5, 3, 1], [3, 4, 5, 6, 7], []])
        self.assertTrue(all(e["slice"] for e in events(r, "index")))

    def test_index_past_the_end_shows_on_the_step_before(self):
        r = trace('w = "kiwi"\nx = w[4]', expr=[2])
        self.assertEqual(r["error"]["type"], "IndexError")
        ev = r["steps"][-1]["events"][0]
        self.assertEqual((ev["kind"], ev["at"], ev["picked"], ev["error"]), ("index", 4, [], True))

    def test_index_only_on_marked_lines(self):
        r = trace('w = "kiwi"\nx = w[1]')
        self.assertEqual(events(r, "index"), [])

    def test_format_holes(self):
        r = trace('cost = 4.5\nname = "fig"\nprint(f"{name:>5}: {cost:.2f} {cost=}")', expr=[3])
        ev = events(r, "format")[0]
        self.assertEqual(ev["text"], "  fig: 4.50 cost=4.5")
        self.assertEqual([(h["code"], h["spec"], h["result"]) for h in ev["holes"]], [("name", ">5", "  fig"), ("cost", ".2f", "4.50"), ("cost", "", "4.5")])

    def test_format_error_hole(self):
        r = trace('t = "x"\ns = f"{t:.1f}"', expr=[2])
        self.assertEqual(r["error"]["type"], "ValueError")
        hole = events(r, "format")[0]["holes"][0]
        self.assertIn("Unknown format code", hole["error"])

    def test_method_chain_shows_each_call(self):
        r = trace('raw = " Ab "\nx = raw.strip().lower()', expr=[2])
        steps = events(r, "expr")[0]["steps"]
        self.assertEqual([s.get("part") for s in steps], [None, "raw.strip()", "'Ab'.lower()"])
        self.assertEqual(steps[-1]["text"], "x = 'ab'")

    def test_plain_ids_follow_the_object(self):
        r = trace('a = "pear"\nb = a\na = a.upper()', ids=True)
        v = r["steps"][-1]["vars"]
        self.assertNotEqual(v["a"]["id"], v["b"]["id"])
        self.assertEqual(r["steps"][1]["vars"]["a"]["id"], v["b"]["id"])
        self.assertNotIn("id", trace('a = "pear"')["steps"][0]["vars"]["a"])


class Grading(unittest.TestCase):
    def test_tests_with_stdin_and_files(self):
        src = 'n = int(input())\nopen("o.txt", "w").write(str(n * 2))\n'
        tests = [
            {"name": "doubles", "stdin": ["4"], "files": {}, "post": 'assert open("o.txt").read() == "8", "wrong file"'},
            {"name": "bad", "stdin": ["5"], "files": {}, "post": 'assert open("o.txt").read() == "8", "wrong file"'},
        ]
        res = rt.run_tests(src, tests)
        self.assertTrue(res[0]["ok"])
        self.assertFalse(res[1]["ok"])
        self.assertEqual(res[1]["message"], "wrong file")

    def test_runaway_loop_in_run_and_tests_is_stopped(self):
        r = rt.run_program("n = 0\nwhile n < 3:\n    print(n)\n")
        self.assertEqual(r["error"]["type"], "Timeout")
        res = rt.run_tests("while True:\n    pass\n", [{"name": "t", "stdout": ""}])
        self.assertFalse(res[0]["ok"])

    def test_run_program_vars_are_v1_shape(self):
        r = rt.run_program("a = [1]\n")
        self.assertEqual(r["vars"]["a"], {"repr": "[1]", "type": "list"})

    def test_call_json_entry_point(self):
        import json

        out = json.loads(rt.call("trace", json.dumps(["x = input()\n", {"stdin": ["7"]}])))
        self.assertEqual(out["steps"][0]["vars"]["x"]["text"], "7")


class Pipes(unittest.TestCase):
    """The pipeline panel: items through comprehensions, keys, map and filter."""

    def test_off_unless_asked(self):
        r = trace("d = [x for x in [1, 2]]\n")
        self.assertEqual(events(r, "pipe"), [])

    def test_list_comprehension_rows_and_result(self):
        r = trace("nums = [3, 8, 1]\nd = [x * 2 for x in nums if x > 2]\n", pipes=True)
        head = events(r, "pipe")[0]
        self.assertEqual((head["form"], head["source"], head["var"], head["tests"], head["out"]), ("list", "nums", "x", ["x > 2"], "x * 2"))
        rows = events(r, "pipeitem")
        self.assertEqual([(e["item"], e["ok"], e.get("out")) for e in rows], [("3", True, "6"), ("8", True, "16"), ("1", False, None)])
        self.assertEqual(events(r, "piperesult")[0]["value"], "[6, 16]")
        self.assertEqual(r["vars"]["d"]["repr"], "[6, 16]")
        self.assertNotIn("__tt_p", r["vars"])

    def test_dict_comprehension_records_key_and_value(self):
        r = trace("d = {k: v * 10 for k, v in [('a', 1), ('b', 2)]}\n", pipes=True)
        self.assertEqual(events(r, "pipe")[0]["var"], "k, v")
        self.assertEqual([(e["outKey"], e["out"]) for e in events(r, "pipeitem")], [("'a'", "10"), ("'b'", "20")])

    def test_sorted_key_and_new_order(self):
        r = trace("w = sorted(['ccc', 'a', 'bb'], key=len)\n", pipes=True)
        self.assertEqual([e["key"] for e in events(r, "pipeitem")], ["3", "1", "2"])
        self.assertEqual(events(r, "piperesult")[0]["order"], [1, 2, 0])

    def test_max_with_key_picks_a_row(self):
        r = trace("w = max(['ccc', 'a', 'dddd'], key=len)\n", pipes=True)
        self.assertEqual(events(r, "piperesult")[0]["pick"], 2)

    def test_map_is_lazy(self):
        r = trace("m = map(abs, [-1, 2])\nx = 1\nout = list(m)\n", pipes=True)
        steps = r["steps"]
        self.assertEqual([e["kind"] for e in steps[0]["events"]], ["pipe"])
        self.assertNotIn("events", steps[1])
        self.assertEqual([e["out"] for e in steps[2]["events"] if e["kind"] == "pipeitem"], ["1", "2"])

    def test_filter_rows_say_kept_or_not(self):
        r = trace("f = list(filter(lambda v: v > 1, [3, 1]))\n", pipes=True)
        self.assertEqual([e["ok"] for e in events(r, "pipeitem")], [True, False])
        self.assertEqual(events(r, "pipe")[0]["by"], "list")

    def test_generator_expression_streams_into_sum(self):
        r = trace("t = sum(x * x for x in [1, 2, 3])\n", pipes=True)
        self.assertEqual(events(r, "pipe")[0]["by"], "sum")
        self.assertEqual(events(r, "piperesult")[0]["value"], "14")
        self.assertEqual(r["vars"]["t"]["repr"], "14")

    def test_yield_events_name_their_generator(self):
        r = trace("def g():\n    yield 1\n    yield 2\nit = g()\na = next(it)\nb = next(it)\n", pipes=True)
        ref = r["steps"][-1]["vars"]["it"]["ref"]
        self.assertEqual([e["gen"] for e in events(r, "yield")], [ref, ref])

    def test_generator_states(self):
        r = trace("def g():\n    yield 1\nit = g()\na = next(it)\nrest = list(it)\n")
        states = [s["heap"][s["vars"]["it"]["ref"]]["state"] for s in r["steps"] if "it" in s["vars"]]
        self.assertEqual(states[0], "new")
        self.assertIn("paused", states)
        self.assertEqual(states[-1], "done")


if __name__ == "__main__":
    unittest.main()


class Modules(unittest.TestCase):
    HELPERS = {"helpers.py": "print('loading')\nSIZE = 3\n\ndef double(n):\n    return n * 2\n"}

    def test_import_event_and_module_box(self):
        r = trace("import math\nx = math.sqrt(16)\n")
        ev = events(r, "import")
        self.assertEqual(len(ev), 1)
        self.assertEqual((ev[0]["module"], ev[0]["first"], ev[0]["line"]), ("math", True, 1))
        box = r["steps"][0]["heap"][ev[0]["ref"]]
        self.assertEqual((box["kind"], box["name"], box["source"]), ("module", "math", "python"))
        self.assertIn("sqrt", box["names"])  # used by the code, so always listed
        self.assertLessEqual(len(box["names"]), rt.MAX_NAMES)
        self.assertGreater(box["more"], 0)

    def test_from_import_copies_names_and_keeps_the_module_box(self):
        r = trace("from math import floor, pi as half_turn\nn = floor(2.5)\n")
        ev = events(r, "import")[0]
        self.assertEqual(ev["names"], [{"name": "floor"}, {"name": "pi", "as": "half_turn"}])
        self.assertNotIn("math", r["steps"][0]["vars"])
        self.assertIn(ev["ref"], r["steps"][1]["heap"])  # the box stays, though no name points at it
        self.assertEqual(r["steps"][0]["vars"]["half_turn"]["repr"], "3.141592653589793")

    def test_own_module_from_the_virtual_folder_runs_once(self):
        src = "import helpers\nimport helpers\nprint(helpers.double(helpers.SIZE))\n"
        r = trace(src, files=self.HELPERS)
        self.assertIsNone(r["error"])
        self.assertEqual(r["stdout"], "loading\n6\n")
        first, again = events(r, "import")
        self.assertEqual((first["first"], again["first"]), (True, False))
        self.assertEqual(r["steps"][0]["stdout"], "loading\n")
        box = r["steps"][0]["heap"][first["ref"]]
        self.assertEqual((box["source"], box["file"], box["modname"]), ("yours", "helpers.py", "helpers"))
        self.assertEqual(list(box["attrs"]), ["SIZE", "double"])
        self.assertEqual(r["steps"][0]["heap"][box["attrs"]["double"]["ref"]]["kind"], "function")

    def test_each_run_imports_the_module_fresh_and_leaves_no_trace(self):
        src = "import helpers\nhelpers.SIZE = 10\nprint(helpers.SIZE)\n"
        for _ in range(2):
            r = trace(src, files=self.HELPERS)
            self.assertEqual(r["stdout"], "loading\n10\n")
        self.assertNotIn("helpers", sys.modules)
        self.assertFalse(any(p.startswith(os.path.realpath(rt.tempfile.gettempdir())) and "tt_" in p for p in sys.path))
        self.assertEqual(sorted(r["files"]), ["helpers.py"])  # no __pycache__ written
        res = rt.run_tests(src, [{"name": "t", "files": self.HELPERS, "stdout": "loading\n10"}])
        self.assertTrue(res[0]["ok"])

    def test_dunder_name_inside_and_outside(self):
        files = {"tool.py": "def main():\n    return 1\n\nif __name__ == '__main__':\n    print('run directly')\n"}
        r = trace("import tool\nprint(__name__, tool.__name__)\n", files=files)
        self.assertEqual(r["stdout"], "__main__ tool\n")

    def test_failed_import_has_no_import_event(self):
        r = trace("try:\n    import nothing_here_xyz\nexcept ModuleNotFoundError:\n    print('missing')\n")
        self.assertEqual(r["stdout"], "missing\n")
        self.assertEqual(events(r, "import"), [])
        r = trace("from math import nope\n")
        self.assertEqual(r["error"]["type"], "ImportError")
        self.assertEqual(events(r, "import"), [])

    def test_stdlib_code_is_never_traced(self):
        r = trace("import random\nrandom.seed(1)\nn = random.randint(1, 6)\n")
        self.assertEqual(lines(r), [1, 2, 3])
        self.assertEqual(events(r, "call"), [])


class ImportMessages(unittest.TestCase):
    def test_import_error_message_has_no_path(self):
        r = trace("from math import squareroot\n")
        self.assertEqual(r["error"]["message"], "ImportError: cannot import name 'squareroot' from 'math'")
        r = trace("from helpers import nope\n", files={"helpers.py": "x = 1\n"})
        self.assertEqual(r["error"]["message"], "ImportError: cannot import name 'nope' from 'helpers'")


class DottedImports(unittest.TestCase):
    def test_import_a_dot_b_points_at_the_top_package(self):
        r = trace("import importlib.util\nok = importlib.util.find_spec('json') is not None\n")
        ev = events(r, "import")[0]
        self.assertEqual(ev["module"], "importlib.util")
        self.assertEqual(r["steps"][0]["vars"]["importlib"]["ref"], ev["ref"])
        r = trace("from importlib.util import find_spec\n")
        ev = events(r, "import")[0]
        self.assertEqual(r["steps"][0]["heap"][ev["ref"]]["name"], "importlib.util")


class Objects(unittest.TestCase):
    SRC = (
        "class Pet:\n"
        "    kind = 'pet'\n"
        "\n"
        "    def __init__(self, name):\n"
        "        self.name = name\n"
        "\n"
        "    def hello(self):\n"
        "        return 'hi ' + self.name\n"
        "\n"
        "\n"
        "class Cat(Pet):\n"
        "    def hello(self):\n"
        "        return 'meow'\n"
        "\n"
        "\n"
        "tom = Cat('Tom')\n"
        "said = tom.hello()\n"
    )

    def test_class_and_instance_in_the_heap(self):
        r = trace(self.SRC)
        heap = r["steps"][-1]["heap"]
        tom = heap[r["steps"][-1]["vars"]["tom"]["ref"]]
        self.assertEqual((tom["kind"], tom["cls"], tom["attrs"]["name"]["repr"]), ("object", "Cat", "'Tom'"))
        cat = heap[tom["classRef"]]
        self.assertEqual((cat["name"], cat["bases"], cat["methods"]), ("Cat", ["Pet"], ["hello"]))
        pet = heap[cat["baseRefs"][0]]
        self.assertEqual((pet["name"], pet["methods"], pet["baseRefs"]), ("Pet", ["__init__", "hello"], []))
        self.assertEqual(pet["attrs"]["kind"]["repr"], "'pet'")

    def test_self_is_the_new_object_inside_init(self):
        r = trace(self.SRC)
        inside = [s for s in r["steps"] if s.get("func") == "__init__"]
        self.assertEqual(len(inside), 1)
        me = inside[0]["locals"]["self"]["ref"]
        self.assertEqual(me, r["steps"][-1]["vars"]["tom"]["ref"])
        self.assertEqual(inside[0]["main"], 16)

    def test_a_class_body_line_is_one_step(self):
        r = trace(self.SRC)
        self.assertEqual(lines(r)[:2], [1, 11])

    def test_methods_option_records_each_built_in_type_once(self):
        r = trace("word = 'hi'\nn = 3\nloud = word.upper()\nnums = [n]\n", methods=True)
        types = [s.get("types", {}) for s in r["steps"]]
        self.assertEqual([sorted(t) for t in types], [["str"], ["int"], [], ["list"]])
        self.assertIn("upper", types[0]["str"])
        self.assertIn("append", types[3]["list"])
        self.assertFalse(any(m.startswith("_") for m in types[0]["str"]))
        self.assertNotIn("types", trace("word = 'hi'\n")["steps"][0])
