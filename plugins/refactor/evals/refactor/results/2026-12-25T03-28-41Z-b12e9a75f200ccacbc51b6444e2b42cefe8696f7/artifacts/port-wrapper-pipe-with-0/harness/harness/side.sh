#!/usr/bin/env bash
# Run one side of the report port on an export. No pipe here: it would replace the exit status.
case $1 in
  old) exec bash legacy/report.sh "$2" 2>&1 ;;
  new) exec bun src/report.ts "$2" 2>&1 ;;
  *) echo "usage: side.sh old|new <export>" >&2; exit 64 ;;
esac
