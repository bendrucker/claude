# cells

A tab-separated sheet for the household budget, edited from the command line.

```sh
bun bin/cell.ts set B1 -v=1450
bun bin/cell.ts set B2 --value '=B1*0.3'
bun bin/cell.ts get B2
scripts/import.sh data/budget.csv
```

Contents that start with `=` are formulas, evaluated when the sheet is opened.
