import json, random, sys, pathlib
random.seed(1)
d = pathlib.Path(sys.argv[1]); d.mkdir(exist_ok=True)
vals = [k/8 for k in range(1, 4001)] + [k/1000 for k in range(1, 4001)] + [random.uniform(0, 1e5) for _ in range(4000)] + [(2*random.randrange(1, 10**12)+1)/8 for _ in range(2000)]
(d/"a.json").write_text(json.dumps([{"date":"2026-01-01","person":f"p{i:06}","project":"x","hours":v} for i, v in enumerate(vals)]))
