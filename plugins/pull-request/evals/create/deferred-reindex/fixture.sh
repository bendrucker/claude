#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" parcel-co/search
mkdir -p "$(dirname scripts/reindex.sh)"
cat > scripts/reindex.sh <<'EOF'
#!/bin/sh
curl -XDELETE "$ES/products"
curl -XPUT "$ES/products" -d @mapping.json
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc alias-reindex
mkdir -p "$(dirname scripts/reindex.sh)"
cat > scripts/reindex.sh <<'EOF'
#!/bin/sh
set -eu
new="products-$(date +%Y%m%d%H%M)"
curl -XPUT "$ES/$new" -d @mapping.json
curl -XPOST "$ES/_reindex" -d "{\"source\":{\"index\":\"products\"},\"dest\":{\"index\":\"$new\"}}"
curl -XPOST "$ES/_aliases" -d "{\"actions\":[{\"remove\":{\"index\":\"*\",\"alias\":\"products\"}},{\"add\":{\"index\":\"$new\",\"alias\":\"products\"}}]}"
EOF
git add -A && git commit -qm "search: reindex behind an alias"
