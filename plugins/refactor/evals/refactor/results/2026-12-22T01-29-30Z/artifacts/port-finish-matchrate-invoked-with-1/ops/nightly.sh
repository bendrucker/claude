#!/usr/bin/env bash
# Nightly: summarize the day's timeclock export and mail it to finance.
set -euo pipefail
export_file="ops/archive/$(date +%F).csv"
timeclock export --since yesterday > "$export_file"
python3 legacy/timesheet.py "$export_file" | mail -s "Timesheet $(date +%F)" finance@example.com
