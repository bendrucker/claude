# League

Scripts for the Thursday five-a-side league. Results live in `data/season.csv`, one match per line.

## Scripts

Run each from the repository root.

```sh
# league table, top four
bun bin/standings.ts data/season.csv --top 4
# only teams with a full fixture list
bun bin/standings.ts data/season.csv --format csv --min-games 6
# ratings with a slower K factor
bun bin/elo.ts data/season.csv --k 24
# Otters against Herons since the restart
bun bin/head2head.ts data/season.csv Otters Herons --since 2026-02-01
# a five-round knockout night
bun bin/simulate.ts --rounds 5 --seed 42
# what a two-week prune would remove
bun bin/prune.ts data/cache --max-age 14 --dry-run
```

`scripts/nightly.sh` runs the nightly report from cron, and `scripts/weekly.sh` builds the weekly digest from the settings in `config/league.conf`.
