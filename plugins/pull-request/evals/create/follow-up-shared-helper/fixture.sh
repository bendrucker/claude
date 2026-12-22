#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" orbit-labs/quill
mkdir -p cmd
cat > cmd/lint.go <<'EOF'
package cmd

import "os"

func Lint(files []string) int {
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		if check(b) {
			return 1
		}
	}
	return 0
}

func check(b []byte) bool { return len(b) > 0 && b[len(b)-1] != '\n' }
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc lint-unreadable
mkdir -p cmd
cat > cmd/lint.go <<'EOF'
package cmd

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
)

func Lint(files []string) int {
	code := 0
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			reason := err.Error()
			if errors.Is(err, fs.ErrNotExist) {
				reason = "no such file"
			}
			fmt.Fprintf(os.Stderr, "%s: %s\n", f, reason)
			code = 2
			continue
		}
		if check(b) && code == 0 {
			code = 1
		}
	}
	return code
}

func check(b []byte) bool { return len(b) > 0 && b[len(b)-1] != '\n' }
EOF
git add -A && git commit -qm "lint: exit 2 on unreadable files"
