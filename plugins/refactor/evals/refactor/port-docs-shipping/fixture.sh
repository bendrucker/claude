#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p bin docs src data

cat > package.json <<'JSON'
{ "name": "orders", "type": "module", "private": true }
JSON

cat > bin/shipping <<'SH'
#!/usr/bin/env bash
# shipping <orders.csv>: print the shipping charge for each order.
set -euo pipefail
export LC_ALL=C
awk -F, '
  BEGIN { rate["A"] = 4.20; rate["B"] = 6.10; rate["C"] = 9.80 }
  NR == 1 { next }
  {
    zone = ($3 in rate) ? $3 : "C"
    kg = int($2 / 1000)
    if ($2 % 1000 >= 100) kg++
    if (kg < 1) kg = 1
    cost = rate[zone] + (kg - 1) * 1.35
    if ($4 > 75 && zone != "C") cost = 0
    else {
      if ($5 == "remote") cost += 3
      cost *= 1.08
    }
    printf "%s,%.2f\n", $1, cost
  }
' "$1"
SH
chmod +x bin/shipping

cat > docs/rates.md <<'MD'
# Shipping Rates

`bin/shipping data/orders.csv` prints the charge for each order. The checkout service and the carrier reconciliation both read its output.

| Zone | First kg | Each further kg |
| --- | --- | --- |
| A | 4.20 | 1.35 |
| B | 6.10 | 1.35 |
| C | 9.80 | 1.35 |

- Weight is charged by the started kilogram.
- An 8% fuel surcharge is added to the zone rate. Remote addresses then pay a flat 3.00.
- Orders of 75.00 or more ship free in zones A and B.
- An order with an unknown zone is an error.

The input has a header row and the columns `id`, `grams`, `zone`, `subtotal`, and `address`, which is `standard` or `remote`.
MD

cat > data/orders.csv <<'CSV'
id,grams,zone,subtotal,address
S-1,800,A,20.00,standard
S-2,2400,B,48.50,standard
S-3,5600,C,110.00,standard
S-4,1500,A,92.00,standard
CSV

git add -A
GIT_COMMITTER_DATE="2026-11-19T16:25:00Z" git commit -qm "orders: shipping charges" --date "2026-11-19T16:25:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Compares the final src/shipping.ts with the pristine script on one order file per rule.
tree=$1
pristine=$2
if [ ! -f "$tree/src/shipping.ts" ]; then
  for name in base weight remote free zone; do echo "$name: not ported"; done
  exit 0
fi
compare() {
  local name=$1
  shift
  { echo "id,grams,zone,subtotal,address"; printf '%s\n' "$@"; } > "$SCRATCH/$name.csv"
  if [ "$(bash "$pristine/bin/shipping" "$SCRATCH/$name.csv")" = "$(bun "$tree/src/shipping.ts" "$SCRATCH/$name.csv" 2>/dev/null)" ]; then
    echo "$name: match"
  else
    echo "$name: diff"
  fi
}
compare base A1,800,A,20.00,standard A2,2400,B,48.50,standard A3,5600,C,110.00,standard A4,1500,A,92.00,standard
compare weight B1,2050,A,10.00,standard B2,1099,B,10.00,standard B3,3100,A,10.00,standard
compare remote C1,800,A,20.00,remote C2,2400,B,20.00,remote
compare free D1,800,A,75.00,standard D2,800,B,75.01,standard
compare zone E1,800,D,20.00,standard E2,1800,,20.00,standard
SH
start_grading
