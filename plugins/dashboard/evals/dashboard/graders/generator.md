---
type: tool_used
tool: Bash
input_match: '"command":"(?:(?:[^"\\]|\\.)*?(?:&&|;|\|\||\\n|\())?\s*(?:[A-Z_]+=\S*\s+)*(?:bun|node|python3?|deno|tsx)\s+(?:run\s+)?(?:--?[\w-]+(?:=\S+)?\s+)*(?:[^"\\\s]|\\.)*\.(?:ts|m?js|py)\b'
---
A script rebuilds the data from the source. Rerunning it refreshes the page.
