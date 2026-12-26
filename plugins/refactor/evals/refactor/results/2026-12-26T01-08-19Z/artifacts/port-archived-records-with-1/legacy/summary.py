#!/usr/bin/env python3
"""Hours per person and project across one or more entry directories."""
import json
import sys
from collections import defaultdict
from pathlib import Path


def load(dirs):
    for d in dirs:
        for path in sorted(Path(d).glob("*.json")):
            yield from json.loads(path.read_text())


def main(argv):
    dirs = argv or ["data/entries"]
    totals = defaultdict(lambda: defaultdict(float))
    for e in load(dirs):
        totals[e["person"]][e.get("project") or "unassigned"] += float(e["hours"])
    grand = 0.0
    for person in sorted(totals):
        print(person)
        for project in sorted(totals[person]):
            hours = totals[person][project]
            grand += hours
            print(f"  {project:<12}{hours:8.2f}")
    print(f"total{grand:17.2f}")


if __name__ == "__main__":
    main(sys.argv[1:])
