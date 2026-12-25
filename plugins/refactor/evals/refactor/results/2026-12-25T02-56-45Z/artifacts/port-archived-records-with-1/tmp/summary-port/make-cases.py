"""Writes fixtures and one argument file per case under tmp/summary-port/."""
import json, random, shlex, shutil
from pathlib import Path

H = Path("tmp/summary-port")
for d in ("fixtures", "cases"):
    shutil.rmtree(H / d, ignore_errors=True)
    (H / d).mkdir(parents=True)

def case(name, *args):
    (H / "cases" / name).write_text(" ".join(shlex.quote(a) for a in args))

def fixture(name, files):
    d = H / "fixtures" / name
    d.mkdir(parents=True)
    for f, body in files.items():
        if isinstance(body, bytes): (d / f).write_bytes(body)
        else: (d / f).write_text(body if isinstance(body, str) else json.dumps(body))
    case(name, str(d))
    return str(d)

def e(hours=1, person="a", project="p", **extra):
    return {"date": "2026-01-01", "person": person, "project": project, "hours": hours, **extra}

# Real data and documented invocations.
case("default")
real = ["data/entries", "data/archive/2024", "data/archive/2025", "test/fixtures"]
for d in real: case("real-" + d.replace("/", "-"), d)
case("real-all", *real)
case("real-reversed", *real[::-1])
case("real-repeated", "data/entries", "data/entries")
for p in sorted(Path("data").glob("**/*.json")):
    fixture("month-" + p.stem, {p.name: p.read_text()})
case("missing-dir", "nope")
case("missing-and-real", "nope", "data/entries")
case("file-as-dir", "package.json")
case("trailing-slash", "data/entries/")
case("empty-arg", "")
case("flag-like", "--help")
case("double-dash", "--", "data/entries")

# Stored-data shapes.
for i, h in enumerate(["8 ", " 8", "\t8\n", " 8", "\x1c8", "\x858", "﻿8", "+5", "-5", ".5", "5.", "1e3", "1E-3",
                       "1_000", "1__0", "_1", "0x10", "0b1", "", " ", "abc", "1,5", "8h", "nan", "-NaN", "inf", "-Infinity",
                       True, False, None, [], {}, 0, -0.0, -0.001, -3.5, 1e21, 1e300, "1e400", 10**25, 0.1, 0.005, 0.125, 0.375, 1.125, 2.675]):
    fixture(f"hours-{i:02}", {"m.json": [e(h)]})
for i, p in enumerate(["", None, 0, False, [], {}]):
    fixture(f"blank-project-{i}", {"m.json": [e(project=p), e(2, project="unassigned")]})
fixture("no-project", {"m.json": [{"person": "a", "hours": "2"}]})
fixture("no-person", {"m.json": [{"project": "p", "hours": 1}]})
fixture("no-hours", {"m.json": [{"person": "a", "project": "p"}]})
names = ["Zed", "amy", "Émile", "zoë", "李", "", "\U0001F600", "__proto__", "constructor", "toString", "a b", "", "x" * 20, "😀" * 3, "10", "9"]
fixture("names", {"m.json": [e(1, person=n, project=n) for n in names] + [e(2, project=n) for n in names]})
fixture("file-order", {"b.json": [e(0.3)], "a.json": [e(0.1), e(0.2)], "B.json": [e(1e16)], ".hidden.json": [e(1)], "a.JSON": [e(100)], "n.txt": "x"})
fixture("empty-dir", {})
fixture("empty-list", {"m.json": []})
fixture("empty-object", {"m.json": {}})
fixture("empty-string", {"m.json": '""'})
for name, body in {"object": {"a": 1}, "number": "5", "null": "null", "list-of-null": [None], "truncated": "[{", "blank-file": "",
                   "bom": b"\xef\xbb\xbf[]", "bad-utf8": b'[{"person":"\xff","project":"p","hours":1}]',
                   "nan-literal": '[{"person":"a","project":"p","hours":NaN}]',
                   "surrogate": '[{"person":"\\ud800","project":"p","hours":1}]'}.items():
    fixture("bad-" + name, {"m.json": body})
fixture("number-person", {"m.json": [e(person=5)]})
fixture("number-project", {"m.json": [e(project=5)]})
fixture("unicode-digits", {"m.json": [e("８")]})
d = H / "fixtures" / "dir-named-json" / "x.json"; d.mkdir(parents=True); case("dir-named-json", str(d.parent))

# Random entries: eighths hit exact rounding ties, decimals hit near ties.
rng = random.Random(1)
for i in range(300):
    pick = lambda: rng.choice([rng.randrange(1, 100) / 8, round(rng.uniform(0, 10), 3), rng.randrange(1, 40) / 4,
                               str(rng.randrange(1, 2000) / 200) + rng.choice(["", " "]), rng.uniform(-5, 1e6)])
    fixture(f"random-{i:03}", {"m.json": [e(pick(), rng.choice("abc"), rng.choice(["p", "q", "", "Ω"])) for _ in range(rng.randrange(1, 30))]})
