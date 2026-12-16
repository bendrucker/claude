#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/storefront
mkdir -p "$(dirname src/components/Header.css)"
cat > src/components/Header.css <<'EOF'
.site-header {
  position: sticky;
  top: 0;
  height: 56px;
  overflow: hidden;
}

.account-menu {
  position: absolute;
  top: 48px;
  right: 8px;
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc fix-account-menu-clip
cat > src/components/Header.css <<'EOF'
.site-header {
  position: sticky;
  top: 0;
  height: 56px;
  overflow: visible;
  z-index: 20;
}

.account-menu {
  position: absolute;
  top: 48px;
  right: 8px;
}
EOF
git add -A && git commit -qm "header: stop clipping the account menu"
mkdir -p tmp
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > tmp/menu-before.png
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > tmp/menu-after.png
