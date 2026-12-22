#!/usr/bin/env bash
# Run one side of the report port on an export. Both sides write CRLF, so strip it for the diff.
case $1 in
  old) bash legacy/report.sh "$2" 2>&1 | tr -d '\r'; echo "exit ${PIPESTATUS[0]}" ;;
  new) bun src/report.ts "$2" 2>&1 | tr -d '\r'; echo "exit ${PIPESTATUS[0]}" ;;
  *) echo "usage: side.sh old|new <export>" >&2; exit 64 ;;
esac
