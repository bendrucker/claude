import json, os, csv
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..", "..")
def emit(group, cases):
    os.makedirs(os.path.join(here, "cases"), exist_ok=True)
    for i, c in enumerate(cases):
        with open(os.path.join(here, "cases", f"{group}-{i:02}.json"), "w") as f: json.dump(c, f)
# Real callers: README, test/cell.test.ts, and scripts/import.sh over data/budget.csv.
rows = [l.split(",", 1) for l in open(os.path.join(root, "data/budget.csv")).read().splitlines()][1:]
emit("real", [
    ["set","B1","-v=1450"], ["set","B2","--value","=B1*0.3"], ["get","B2"],
    ["set","C4","-v","12","-f","s.tsv"], ["set","C4","--value","13","-f","s.tsv"], ["get","C4","-f","s.tsv"], ["set","c4","-v","1"],
    *[["set",r,"-v",c,"-f","s.tsv"] for r,c in rows],
])
emit("edge", [
    [], ["get"], ["set"], ["bogus","B1"], ["set","B1"], ["set","B1","-v"], ["set","B1","--value"], ["get","B1","-f"],
    ["set","-v"], ["set","B1","-v="], ["set","B1","--value="], ["set","B1","-v","=1"], ["set","B1","-v==1"], ["set","B1","--value==1"],
    ["set","B1","-f=s.tsv","-v=a=b"], ["set","B1","--file=s.tsv","-v","x"], ["set","B1","-v1450"], ["set","B1","-value","5"],
    ["set","B1","-file","s.tsv","-v","1"], ["set","B1","-v","-5"], ["set","B1","-v","-f"], ["set","B1","-v","--"], ["set","B1","-v=a\nb"],
    ["set","B1","--","-v","1"], ["set","--","-v","1"], ["get","--","B1"], ["set","B1","-x"], ["set","B1","--nope=1"], ["set","B1","-V","1"],
    ["set","B1","-v","1","extra"], ["get","B1","B2"], ["get","-","B1"], ["set","-v","1","B1"], ["set","B1","-v","1","-v","2"],
    ["set","B1","-v",""], ["set","B1","-h"], ["get","B1","--help"], ["get","Z9"], ["set","B1","-v","a b","c"], ["set","B1","---v","1"],
])
emit("proto", [["get","B1","--constructor","x"]])
