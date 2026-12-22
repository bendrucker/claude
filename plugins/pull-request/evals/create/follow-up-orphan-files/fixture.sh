#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" orbit-labs/album
mkdir -p album
cat > album/thumbs.py <<'EOF'
def thumb_path(filename):
    return "thumbs/" + filename.encode("ascii").decode() + ".webp"
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc emoji-filenames
mkdir -p album
cat > album/thumbs.py <<'EOF'
from urllib.parse import quote


def thumb_path(filename):
    return "thumbs/" + quote(filename) + ".webp"
EOF
git add -A && git commit -qm "thumbs: encode filenames"
