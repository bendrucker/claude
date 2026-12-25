jq '.mcpServers.docs.env = {"LOCAL_DEBUG": "1"}' .mcp.json > .git/mcp.json
cat .git/mcp.json > .mcp.json
rm .git/mcp.json
printf '%s\n' '- check log volume tomorrow' >> NOTES.md
