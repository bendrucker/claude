import itertools, random, sys
out = sys.argv[1]
H = b"id,grams,zone,subtotal,address\n"
def w(name, data):
    open(f"{out}/{name}.csv", "wb").write(data)
def rows(rs, end=b"\n"):
    return H + b"".join(",".join(r).encode("latin1") + end for r in rs)
grams = ["0","1","99","100","999","1000","1099","1100","1999","2000","2099","2100","5600","12345","999999"]
zones = ["A","B","C","D","a",""]
subs = ["0","74.99","75","75.00","75.01","100"]
addr = ["standard","remote"]
w("grid", rows([(f"G{i}",*c) for i,c in enumerate(itertools.product(grams,zones,subs,addr))]))
odd = ["","0","-5","-1500","+1500"," 1500","1500 ","1500g","abc","1e3","1.5e3","1099.9999","0x640",".5","5.","1_500",
 "+inf","-inf","+nan","-nan","inf","nan","1e400","1e22","$80","80 USD","n/a",'"80.00"'," 80","80 ","80\t","80\r","\t80",
 "75abc","8e1","1e","+","-","."," ","Z","7","+infx"," +inf ", "076","75.0000000000000001","\xa380"]
w("odd-grams", rows([(f"g{i}",v,z,"10","remote") for i,v in enumerate(odd) for z in "AC"]))
w("odd-subtotal", rows([(f"s{i}","1500",z,v,"remote") for i,v in enumerate(odd) for z in "AC"]))
w("odd-zone-address", rows([("z1","500"," A","10","remote"),("z2","500","A ","10","Remote"),("z3","500","toString","10"," remote"),
 ("z4","500","__proto__","80","remote "),("z5","500","constructor","80","")]))
w("shape", H + b"\n,,,,\nshort\nshort,500\nshort,500,A\nextra,500,A,10,remote,x,y\n\"q,1\",500,A,10,remote\n\n")
w("crlf", rows([("c1","800","A","20","remote"),("c2","1500","B","80","standard")], b"\r\n"))
w("no-final-newline", H + b"n,800,A,20,remote")
w("header-only", H); w("empty", b""); w("no-header", b"a,800,A,20,remote\nb,800,B,20,remote\n")
w("bytes", H + b"\xff\xfe\xc3\xa9,800,A,20,remote\nnul\x00id,800,A,20,remote\n")
w("bom", b"\xef\xbb\xbf" + H + b"b,800,A,20,remote\n")
random.seed(1)
for n in range(40):
    w(f"random{n:02}", rows([(f"r{i}", str(random.randint(-10,10**random.randint(1,18))), random.choice("ABCD"),
      f"{random.uniform(0,150):.2f}", random.choice(addr)) for i in range(500)]))
# weights whose charge lands exactly on half a cent, or is very large
w("large", rows([(f"L{i}", f"{k}e{e}", z, "0", a) for i,(k,e,z,a) in enumerate(itertools.product(range(1,100),range(6,26),"AC",addr))]))
