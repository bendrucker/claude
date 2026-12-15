#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=../fixture-lib.sh
source "$(dirname "$0")/../fixture-lib.sh"
open_doc "$(dirname "$0")/buffer.md" migration-q3.md 11 3
