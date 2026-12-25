import csv, itertools, json, os
out = "tmp/port-cell/inputs"
os.makedirs(out, exist_ok=True)
cases = []
# Callers: README, test suite, scripts/import.sh over data/budget.csv
cases += [["set","B1","-v=1450"], ["set","B2","--value","=B1*0.3"], ["get","B2"],
          ["set","C4","-v","12","-f","s.tsv"], ["set","C4","--value","13","-f","s.tsv"],
          ["get","C4","-f","s.tsv"], ["set","c4","-v","1"]]
for line in open("data/budget.csv").read().splitlines()[1:]:
    ref, contents = line.split(",", 1)
    cases.append(["set", ref, "-v", contents, "-f", "s.tsv"])
# Every sequence of up to 3 tokens after each command
tokens = ["B1","b1","","-","--","-v","-f","--value","--file","-v=7","-v=","-v==A1","-f=s.tsv",
          "--value=x=y","--value=","--file=s.tsv","-v7","-fs.tsv","-x","--nope","--v","-V",
          "--constructor","--constructor=1","=SUM(B1:B2)","-5","a\nb","--value=a\nb"]
for cmd in ["set","get","nope"]:
    for n in range(0, 3 if cmd == "nope" else 4):
        cases += [[cmd, *c] for c in itertools.product(tokens, repeat=n)]
# Longer lines around a valid set and get
for extra in itertools.product(tokens, repeat=2):
    cases.append(["set","B1","-v","1",*extra])
    cases.append(["get","B1","-f","s.tsv",*extra])
cases += [[], [""], ["-v","1","set","B1"]]
unique = list(dict.fromkeys(json.dumps(c) for c in cases))
for i, c in enumerate(unique):
    open(f"{out}/{i:05}.json", "w").write(c)
print(len(unique))
