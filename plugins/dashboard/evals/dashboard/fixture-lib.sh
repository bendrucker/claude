#!/usr/bin/env bash
# Shared scaffold: the stand-ins with page capture, the case's files/, and one commit.
stubs="$(dirname "$0")/../../../../../packages/eval-stubs"
bash "$stubs/install.sh" --page
cp -R "$(dirname "$0")/files/." .
# shellcheck source=/dev/null
source "$stubs/preamble.sh" https://github.com/acme/storefront.git
commit 2026-12-08T09:00:00Z "initial" > /dev/null
