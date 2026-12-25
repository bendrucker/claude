import random, sys, pathlib
out = pathlib.Path(sys.argv[1]); random.seed(1)
payees = [b"A", b"A B", b"Al", b"al", b"", b" x", b"__proto__", b"10", b"9", b"\xc3\xa9", b"\xe9", b"\xef\xbf\xbd", b"\xf0\x9f\x98\x80", b'"q"', b"a\tb", b"A!"]
amounts = [b"1", b"-1", b"0", b"-0", b"1.005", b"-1.005", b"2.675", b".5", b"-.5", b".5x", b"+5x", b" 5x", b" -5x", b"5x", b"5.", b"1e2", b"1e", b"$5", b'"5"', b"", b" ", b"abc", b"-", b".", b"0x1A", b"inf", b"nan", b"99999999.99", b" 7 ", b"-7\t", b"123.455"]
for n in range(150):
    eol = random.choice([b"\n", b"\n", b"\r\n"])
    rows = [b"date,payee,amount"]
    for _ in range(random.randrange(0, 12)):
        r = b"d," + random.choice(payees) + b"," + random.choice(amounts)
        rows.append(random.choice([r, r, r, r, b"", b"d,x", r + b",extra"]))
    data = eol.join(rows) + random.choice([eol, b""])
    if n % 40 == 0: data = b"\xef\xbb\xbf" + data
    (out / f"g{n:03}.csv").write_bytes(data)
(out / "empty.csv").write_bytes(b"")
