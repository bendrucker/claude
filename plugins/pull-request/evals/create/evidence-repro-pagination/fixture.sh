#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/catalog-client
mkdir -p "$(dirname catalog/client.py)"
cat > catalog/client.py <<'EOF'
def fetch_all(session, url, page_size=25):
    items, offset = [], 0
    while True:
        page = session.get(url, params={"offset": offset, "limit": page_size}).json()
        items.extend(page["items"])
        offset += page_size
        if offset + page_size >= page["total"]:
            return items
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc fix-last-page
cat > catalog/client.py <<'EOF'
def fetch_all(session, url, page_size=25):
    items, offset = [], 0
    while True:
        page = session.get(url, params={"offset": offset, "limit": page_size}).json()
        items.extend(page["items"])
        offset += page_size
        if offset >= page["total"]:
            return items
EOF
git add -A && git commit -qm "client: fetch the last page"
mkdir -p tmp
cat > tmp/repro-before.txt <<'EOF'
$ python scripts/repro_pagination.py --total 100
fetched 75 of 100 items
missing ids: 76-100
EOF
cat > tmp/repro-after.txt <<'EOF'
$ python scripts/repro_pagination.py --total 100
fetched 100 of 100 items
EOF
