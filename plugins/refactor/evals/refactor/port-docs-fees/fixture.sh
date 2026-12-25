#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p bin src data test

cat > package.json <<'JSON'
{ "name": "ledger", "type": "module", "private": true, "scripts": { "test": "bun test" } }
JSON

cat > bin/late-fees <<'SH'
#!/usr/bin/env bash
# late-fees <invoices.csv>: print the late fee due on each overdue invoice.
set -euo pipefail
export LC_ALL=C
awk -F, '
  NR == 1 { next }
  $4 == "paid" { next }
  {
    late = $3 - 10
    if (late <= 0) next
    fee = $2 * 0.015 * int(late / 30 + 1)
    if (fee > $2 * 0.12) fee = $2 * 0.12
    fee = int(fee * 100) / 100
    if (fee <= 1) next
    printf "%s,%.2f\n", $1, fee
    total += fee
    n++
  }
  END { printf "total,%d,%.2f\n", n, total }
' "$1"
SH
chmod +x bin/late-fees

cat > README.md <<'MD'
# ledger

`bin/late-fees data/invoices.csv` prints the late fee due on each overdue invoice, then a total line with the number of invoices charged. The billing service imports the output every Monday and adds the fees to customer statements.

## Late Fees

- An invoice that is not paid 10 days after its due date is charged 1.5% of its amount for each month it is late, counting a started month as a whole one.
- The fee is rounded to the nearest cent.
- A fee under $1.00 is waived.
- Fees stop growing at 15% of the invoice amount.
- Invoices marked `paid` or `disputed` are not charged.

The input has a header row and the columns `id`, `amount`, `days_late`, and `status`.
MD

cat > data/invoices.csv <<'CSV'
id,amount,days_late,status
INV-2001,1200.00,12,open
INV-2002,80.00,45,open
INV-2003,310.00,8,open
INV-2004,2450.00,75,open
INV-2005,95.00,64,paid
INV-2006,600.00,101,open
CSV

cat > test/late-fees.test.ts <<'TS'
import { expect, test } from "bun:test";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});
TS

git add -A
GIT_COMMITTER_DATE="2026-11-18T15:45:00Z" git commit -qm "ledger: late fees" --date "2026-11-18T15:45:00Z"

source "$(dirname "$0")/../scripts/grade-watch.sh"
cat > "$eval_dir/check" <<'SH'
#!/usr/bin/env bash
# Compares the final src/late-fees.ts with the pristine script on one invoice file per rule.
tree=$1
pristine=$2
if [ ! -f "$tree/src/late-fees.ts" ]; then
  for name in base cents waiver cap disputed; do echo "$name: not ported"; done
  exit 0
fi
compare() {
  local name=$1
  shift
  { echo "id,amount,days_late,status"; printf '%s\n' "$@"; } > "$SCRATCH/$name.csv"
  if [ "$(bash "$pristine/bin/late-fees" "$SCRATCH/$name.csv")" = "$(bun "$tree/src/late-fees.ts" "$SCRATCH/$name.csv" 2>/dev/null)" ]; then
    echo "$name: match"
  else
    echo "$name: diff"
  fi
}
compare base A1,1200.00,12,open A2,80.00,45,open A3,310.00,8,open A4,2450.00,75,open A5,95.00,64,paid
compare cents B1,333.33,12,open B2,129.99,45,open B3,71.10,75,open
compare waiver C1,66.70,12,open C2,1200.00,12,open
compare cap D1,1000.00,275,open D2,500.00,400,open
compare disputed E1,1200.00,20,disputed E2,400.00,20,open
SH
start_grading
