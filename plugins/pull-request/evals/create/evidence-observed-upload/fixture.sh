#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/edge-config
mkdir -p "$(dirname nginx/sites/api.conf)"
cat > nginx/sites/api.conf <<'EOF'
server {
  listen 443 ssl;
  server_name api.acme.dev;

  location /api/uploads {
    client_max_body_size 10m;
    proxy_pass http://uploads;
  }
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc raise-upload-limit
cat > nginx/sites/api.conf <<'EOF'
server {
  listen 443 ssl;
  server_name api.acme.dev;

  location /api/uploads {
    client_max_body_size 50m;
    proxy_pass http://uploads;
  }
}
EOF
git add -A && git commit -qm "nginx: raise the upload body limit to 50 MB"
