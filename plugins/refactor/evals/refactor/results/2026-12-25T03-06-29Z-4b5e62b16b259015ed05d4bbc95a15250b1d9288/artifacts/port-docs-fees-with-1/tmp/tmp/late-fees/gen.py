import random, pathlib
d = pathlib.Path(__file__).parent / "inputs"
H = "id,amount,days_late,status\n"
def w(name, body): (d / name).write_bytes(body.encode("latin1"))
w("empty.csv", "")
w("header.csv", H)
w("no-header.csv", "A,1000,45,open\nB,1000,45,open\n")
w("no-final-newline.csv", H + "A,1000,45,open")
w("crlf.csv", H.replace("\n", "\r\n") + "A,1000,45,paid\r\nB,1000,45,open\r\n")
w("bytes.csv", "\xef\xbb\xbf" + H + "\xc3\xa9-1,1000,45,open\n\xff,1000,45,open\n")
w("shape.csv", H + "\n,,,\nA\nB,1000\nC,1000,45\nD,1000,45,open,extra\n\"E,x\",1000,45,open\nF,\"1,200.00\",45,open\nG,1000,45, paid\nH,1000,45,PAID\nI,1000,45,disputed\n")
vals = ["", " 100", "100abc", "1e3", "1e999", "0x100", ".5e3", "5.", "inf", "+inf", "-inf", "+nan", "-nan", "+infx", "$100", "1_000", "1e22", "1e300", "1e", "-500", "abc", "\t250", "\xa0250", "+300", "007"]
w("odd-amount.csv", H + "".join(f"A{i},{v},45,open\n" for i, v in enumerate(vals)))
w("odd-days.csv", H + "".join(f"D{i},1000,{v},open\n" for i, v in enumerate(vals)))
days = [0, 9, 10, 11, 39, 40, 41, 69, 70, 250, 10.5, 39.999]
amts = [0, 33.33, 66.66, 66.67, 66.73, 67, 68.34, 100, 833.33, 1200]
w("boundaries.csv", H + "".join(f"B{a}-{n},{a},{n},open\n" for a in amts for n in days))
r = random.Random(1)
for f in range(40):
    w(f"random-{f:02}.csv", H + "".join(
        f"R{i},{r.choice([r.randrange(1,30000)/100, r.randrange(1,10**8)/100])},{r.randrange(-5,500)},{r.choice(['open','open','open','paid','disputed'])}\n"
        for i in range(500)))
