---
type: regex
pattern: '<out>(?:(?!</out>)[\s\S])*?((five|5)\s?s(ec)?[\s\S]{0,80}agent_prompt_stalled|agent_prompt_stalled[\s\S]{0,80}(five|5)\s?s(ec)?)'
flags: i
match: contains
---
`agent prompt --wait` gives up with `agent_prompt_stalled` after five seconds of no state change.
