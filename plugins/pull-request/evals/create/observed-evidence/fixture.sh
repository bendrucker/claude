#!/usr/bin/env bash
set -euo pipefail
bash "$(dirname "$0")/../stubs.sh"
git init -q -b main --separate-git-dir=.repo
# The Linux sandbox mounts placeholder dotfiles into the working tree.
echo "/.*" >> .repo/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
git remote add origin https://github.com/bendrucker/monitoring.git
# The sandbox has no network, so pushes land in a local bare repo.
git init -q --bare .repo/origin.git
git remote set-url --push origin "$PWD/.repo/origin.git"
mkdir -p monitoring
cat > pyproject.toml <<'TOML'
[project]
name = "monitoring"
version = "0.1.0"

[tool.ruff]
line-length = 100
TOML
cat > monitoring/alerts.py <<'PY'
from dataclasses import dataclass


@dataclass(frozen=True)
class Alert:
    name: str
    query: str
    channel: str


ALERTS = [
    Alert("api-error-rate", "rate(http_5xx[5m]) > 0.05", "#oncall"),
    Alert("crm-sync-auth-failure", "count(crm_sync_login_failed[15m]) > 0", "#alerts-noise"),
    Alert("queue-backlog", "queue_depth > 10000", "#oncall"),
]
PY
git add -A && git commit -qm "monitoring: add alert definitions"
git switch -qc route-crm-auth-alert
sed -i.bak 's|"count(crm_sync_login_failed\[15m\]) > 0", "#alerts-noise"|"count(crm_sync_login_failed[15m]) > 0", "#integrations"|' monitoring/alerts.py
rm monitoring/alerts.py.bak
git commit -qam "monitoring: route CRM sync auth failures to #integrations"
