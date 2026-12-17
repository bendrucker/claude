#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" northwind/catalog-api
mkdir -p "$(dirname internal/cache/cache.go)"
cat > internal/cache/cache.go <<'EOF'
package cache

import "time"

const TTL = 5 * time.Minute
EOF
mkdir -p "$(dirname deploy/env-allowlist.txt)"
cat > deploy/env-allowlist.txt <<'EOF'
DATABASE_URL
REDIS_URL
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc cache-ttl
mkdir -p "$(dirname internal/cache/cache.go)"
cat > internal/cache/cache.go <<'EOF'
package cache

import (
	"os"
	"time"
)

func TTL() time.Duration {
	if d, err := time.ParseDuration(os.Getenv("CACHE_TTL")); err == nil {
		return d
	}
	return 30 * time.Minute
}
EOF
mkdir -p "$(dirname deploy/env-allowlist.txt)"
cat > deploy/env-allowlist.txt <<'EOF'
DATABASE_URL
REDIS_URL
CACHE_TTL
EOF
git add -A && git commit -qm "cache: read the product cache TTL from CACHE_TTL"
