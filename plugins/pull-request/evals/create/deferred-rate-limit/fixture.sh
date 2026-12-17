#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" orbit-labs/gateway
mkdir -p "$(dirname src/middleware.py)"
cat > src/middleware.py <<'EOF'
def middleware(app):
    return app
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc ip-rate-limit
mkdir -p "$(dirname src/middleware.py)"
cat > src/middleware.py <<'EOF'
from limits import RateLimiter

EXEMPT = {'/healthz'}


def middleware(app):
    limiter = RateLimiter(per_ip=600, window=60)

    def wrapped(request):
        if request.path not in EXEMPT and not limiter.allow(request.client_ip):
            return 429
        return app(request)

    return wrapped
EOF
git add -A && git commit -qm "gateway: limit requests per client IP"
