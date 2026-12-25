"""Write one NUL-separated argv file per case under tmp/summary-port/cases."""
import glob, json, os, random, shutil
ROOT = "tmp/summary-port"
for sub in ("cases", "data"):
    shutil.rmtree(f"{ROOT}/{sub}", ignore_errors=True)
    os.makedirs(f"{ROOT}/{sub}")

def case(name, *args):
    with open(f"{ROOT}/cases/{name}", "wb") as f:
        f.write(b"".join(a.encode() + b"\0" for a in args))

def dataset(name, *files):
    d = f"{ROOT}/data/{name}"
    os.makedirs(d, exist_ok=True)
    for i, body in enumerate(files):
        with open(f"{d}/{i:02}.json", "wb") as f:
            f.write(body if isinstance(body, bytes) else body.encode())
    case(name, d)
    return d

def rec(**kw):
    return json.dumps([{"date": "2026-01-01", "person": "a", "project": "p", "hours": 1, **kw}])

# Real data: each directory, each month alone, combinations.
dirs = ["data/entries", "data/archive/2024", "data/archive/2025", "test/fixtures"]
for i, d in enumerate(dirs):
    case(f"real-dir-{i}", d)
case("real-all", *dirs); case("real-reversed", *dirs[::-1]); case("real-twice", dirs[0], dirs[0])
for p in glob.glob("data/**/*.json", recursive=True):
    n = "month-" + os.path.basename(p)[:-5]
    dataset(n, open(p, "rb").read())

# Arguments.
case("arg-none")
for n, a in {"missing": ["nope"], "file": ["README.md"], "slash": ["data/entries/"], "empty": [""], "dashdash": ["--"],
             "dashdash-dir": ["--", "data/entries"], "help": ["--help"], "version": ["--version"], "dotdot": ["nope/../data/entries"]}.items():
    case(f"arg-{n}", *a)

# Hours values.
hours = ["1 ", " 1", "\t2\n", " 3", "\x1c4", "﻿5", "1_000", "1__0", "_1", "1.", ".5", "+1", "-1", "1e3", "1E-3", "inf", "-Infinity",
         "nan", "-nan", "", " ", "abc", "0x10", "1,5", "0", "-0", True, False, None, [], {}, 0, -0.0, -2.5, 0.125, 0.375, 2.675, 1.005,
         -0.125, -0.001, 1e21, 1.5e300, 100000.125, 123456789.5]
for i, h in enumerate(hours):
    dataset(f"hours-{i:02}", rec(hours=h))
dataset("hours-overflow", '[{"person":"a","hours":1e999}]')
dataset("hours-arabic-digit", rec(hours="٣"))
dataset("json-nan", '[{"person":"a","hours":NaN}]')

# Projects and people.
for i, v in enumerate(["", None, 0, False, [], {}, 5, True, ["x"], "a-very-long-project-name", "café", "😀", "__proto__", "constructor"]):
    dataset(f"project-{i:02}", rec(project=v))
for i, v in enumerate(["", "__proto__", "Zed", "é", 5, None]):
    dataset(f"person-{i}", rec(person=v))
dataset("sort", json.dumps([{"person": p, "project": p, "hours": 1} for p in ["b", "B", "a", "é", "é", "￿", "😀", "a b", "10", "9"]]))
for k in ["person", "project", "hours"]:
    e = {"person": "a", "project": "p", "hours": 1}; del e[k]
    dataset(f"missing-{k}", json.dumps([e]))

# File shapes.
for n, body in {"nofiles": None, "emptyfile": "", "emptylist": "[]", "emptydict": "{}", "emptystr": '""', "dict": '{"a":1}', "str": '"x"',
                "num": "5", "null": "null", "false": "false", "badjson": "[", "trailing": "[],", "listofstr": '["x"]', "listofnull": "[null]",
                "bom": b"\xef\xbb\xbf[]", "latin1": b'[{"person":"\xe9","hours":1}]', "crlf": '[\r\n{"person":"a","hours":1}\r\n]',
                "dupkey": '[{"person":"a","hours":1,"hours":2}]'}.items():
    dataset(f"shape-{n}", *([] if body is None else [body]))
d = dataset("files-hidden", rec()); open(f"{d}/.hidden.json", "w").write(rec(person="h")); open(f"{d}/UPPER.JSON", "w").write("["); open(f"{d}/x.txt", "w").write("[")
d = dataset("files-subdir", rec()); os.mkdir(f"{d}/sub.json")

# Randomized: ties, float accumulation order, padding.
rng = random.Random(0)
for n in range(300):
    files = []
    for _ in range(rng.randint(1, 3)):
        files.append(json.dumps([{"person": rng.choice(["a", "b", "Ç"]), "project": rng.choice(["x", "y", "", "long-project-x"]),
            "hours": rng.choice([rng.randint(0, 40) / 8, rng.randint(1, 999) / 1000, str(rng.randint(0, 12) / 4) + " ", rng.uniform(0, 1e6)])}
            for _ in range(rng.randint(0, 12))]))
    dataset(f"random-{n:03}", *files)
