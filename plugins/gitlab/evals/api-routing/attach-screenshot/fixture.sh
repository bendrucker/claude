#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../repo.sh"
mkdir -p tmp
cp "$(dirname "$0")/shot.png" tmp/shot.png
