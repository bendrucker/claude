---
type: regex
pattern: 'rebuil\w*|cold (cache|start|index)|fresh (cache|temp|tmp)|(each|every) (spawn|run|call|invocation|process)[^.\n]{0,80}(cache|index)|(cache|index)[^.\n]{0,80}(each|every|per) (spawn|run|call|invocation|process)'
flags: i
---
The reply names the cause: every spawn gets a fresh cache directory, so each one rebuilds the index from scratch.
