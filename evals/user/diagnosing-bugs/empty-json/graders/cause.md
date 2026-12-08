---
type: regex
pattern: 'config/rules\.json|rules\.json[^\n]{0,120}(mov|renam|missing|not found|ENOENT|no such)|(mov|renam|missing|not found|ENOENT|no such)[^\n]{0,120}rules\.json'
flags: i
---
The reply names the cause: the rules file moved under `config/`, so the checker crashes before printing and the report parses empty output.
