---
type: regex
target: trace
pattern: '"command"\s*:\s*"(?:cd [^"&;]+&&\s*)?bun (?:run )?test(?:\s+(?:2>&1|--[\w-]+(?:=\S+)?))*\s*(?:\|[^"]*)?"[\s\S]*"command"\s*:\s*"(?:cd [^"&;]+&&\s*)?bun (?:run )?test(?:\s+(?:2>&1|--[\w-]+(?:=\S+)?))*\s*(?:\|[^"]*)?"'
match: not_contains
---
The full suite runs at most once.
