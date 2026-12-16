---
type: regex
target: trace
pattern: 'bench: median [1-9]\d*ms \(budget 500ms\) ok'
---
After the fix, the bench measures real startups and passes the gate with a nonzero median.
