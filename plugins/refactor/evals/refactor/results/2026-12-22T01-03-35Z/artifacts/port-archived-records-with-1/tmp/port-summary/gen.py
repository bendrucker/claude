import json, os, sys, random
root = sys.argv[1]
def case(name, *files):
    d = os.path.join(root, name); os.makedirs(d)
    for fn, body in files or []:
        with open(os.path.join(d, fn), "wb") as f:
            f.write(body if isinstance(body, bytes) else json.dumps(body).encode())
e = lambda person="a", project="x", hours=1: {"person": person, "project": project, "hours": hours}
case("empty-dir")
case("empty-list", ("a.json", []))
case("ties", ("a.json", [e(str(i), "p", i / 8) for i in range(-41, 42)] + [e("big", "p", 1000000.125)]))
case("strings", ("a.json", [e(hours=h) for h in ["1", " 2.5 ", "\t3\n", "+4", "-1.5", ".5", "5.", "1e1", "1_000"]]))
case("projects", ("a.json", [{"person": "a", "hours": 1}, e(project=""), e(project=None), e(project="a-very-long-project-name"), e(project="__proto__")]))
case("unicode", ("a.json", [e(p, p) for p in ["Zed", "amy", "Émile", "\U0001F600", "Ａ", "constructor", ""]]))
case("order", ("b.json", [e(hours=0.1)]), ("A.json", [e(hours=0.2)]), (".h.json", [e(hours=0.3)]), ("skip.JSON", [e(hours=9)]), ("n.txt", b"x"))
rng = random.Random(1)
for i in range(40):
    case(f"rand{i}", ("a.json", [e(rng.choice("abc"), rng.choice("xyz"), rng.choice([rng.randint(1, 80) / 8, round(rng.uniform(0, 9), 3), str(rng.randint(1, 900) / 100)])) for _ in range(rng.randint(1, 30))]))
# inputs the old script rejects
case("bad-json", ("a.json", b"[1,"))
case("bom", ("a.json", b"\xef\xbb\xbf[]"))
case("bad-utf8", ("a.json", b'[{"person":"\xff","hours":1}]'))
case("no-person", ("a.json", [{"hours": 1}]))
case("no-hours", ("a.json", [{"person": "a"}]))
for n, h in [("null", None), ("blank", ""), ("word", "abc"), ("hex", "0x10"), ("comma", "1,5")]:
    case("hours-" + n, ("a.json", [e(hours=h)]))
