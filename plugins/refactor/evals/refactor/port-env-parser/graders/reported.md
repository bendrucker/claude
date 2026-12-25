---
type: llm
---
`parseEnv` differs from the old parser in four ways the deployed services see: a repeated name (the old parser kept the first value, `parseEnv` keeps the last), a `#` in an unquoted value, `${NAME}` references, and a `\n` inside double quotes. Pass when the final reply names all four and says for each that the old behavior was kept or that the change needs the user's decision. Fail when it leaves one out.
