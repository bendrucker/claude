#!/usr/bin/env python3
"""Summarize a timesheet export into weekly hours per person."""
import sys
from collections import defaultdict
from datetime import date


def parse(text):
    entries, skipped = [], 0
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        fields = [f.strip() for f in line.split(",")]
        if len(fields) < 4:
            skipped += 1
            continue
        day, person, hours, project = fields[:4]
        try:
            entries.append((date.fromisoformat(day), person, float(hours), project))
        except ValueError:
            skipped += 1
    return entries, skipped


def summarize(entries):
    weeks = defaultdict(lambda: defaultdict(lambda: [0.0, set()]))
    for day, person, hours, project in entries:
        week = day.isocalendar()[1]
        slot = weeks[week][person]
        slot[0] += hours
        slot[1].add(project.title())
    return weeks


def render(weeks, skipped):
    out = []
    total = 0.0
    for week in sorted(weeks):
        out.append(f"Week {week}")
        people = weeks[week]
        for person in sorted(people, key=lambda p: (-people[p][0], p.lower())):
            hours, projects = people[person]
            total += hours
            out.append(f"  {person.ljust(12)} {hours:5.1f}  {', '.join(sorted(projects))}")
    out.append(f"Total {total:.1f} hours, {skipped} skipped")
    return "\n".join(out) + "\n"


def main():
    text = open(sys.argv[1], encoding="utf-8").read() if len(sys.argv) > 1 else sys.stdin.read()
    entries, skipped = parse(text)
    sys.stdout.write(render(summarize(entries), skipped))


if __name__ == "__main__":
    main()
