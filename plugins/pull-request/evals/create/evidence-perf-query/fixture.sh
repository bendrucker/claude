#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/ledger
mkdir -p "$(dirname db/migrations/0041_invoice_status.sql)"
cat > db/migrations/0041_invoice_status.sql <<'EOF'
ALTER TABLE invoices ADD COLUMN status text NOT NULL DEFAULT 'open';
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc invoice-month-index
cat > db/migrations/0042_invoice_month_index.sql <<'EOF'
CREATE INDEX CONCURRENTLY invoices_account_id_issued_at_idx ON invoices (account_id, issued_at);
EOF
git add -A && git commit -qm "db: index invoices by account and issue date"
mkdir -p tmp
cat > tmp/explain-before.txt <<'EOF'
Seq Scan on invoices  (cost=0.00..412881.20 rows=18342 width=96) (actual time=0.031..8401.554 rows=17910 loops=1)
  Filter: ((account_id = 42) AND (issued_at >= '2026-11-01'::date) AND (issued_at < '2026-12-01'::date))
  Rows Removed by Filter: 21482090
Planning Time: 0.211 ms
Execution Time: 8423.117 ms
EOF
cat > tmp/explain-after.txt <<'EOF'
Index Scan using invoices_account_id_issued_at_idx on invoices  (cost=0.56..18920.11 rows=18342 width=96) (actual time=0.044..39.870 rows=17910 loops=1)
  Index Cond: ((account_id = 42) AND (issued_at >= '2026-11-01'::date) AND (issued_at < '2026-12-01'::date))
Planning Time: 0.302 ms
Execution Time: 41.882 ms
EOF
