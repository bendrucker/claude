#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" tidepool/tide-cli
mkdir -p "$(dirname src/config.rs)"
cat > src/config.rs <<'EOF'
use std::path::PathBuf;

pub fn path() -> PathBuf {
    dirs::home_dir().unwrap().join(".tiderc")
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc xdg-config
mkdir -p "$(dirname src/config.rs)"
cat > src/config.rs <<'EOF'
use std::path::PathBuf;

pub fn path() -> PathBuf {
    let xdg = dirs::config_dir().unwrap().join("tide/config.toml");
    if xdg.exists() {
        return xdg;
    }
    let legacy = dirs::home_dir().unwrap().join(".tiderc");
    if legacy.exists() { legacy } else { xdg }
}
EOF
git add -A && git commit -qm "config: read from the XDG config directory"
