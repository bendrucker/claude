#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../evidence-repo.sh" acme/ingest
mkdir -p "$(dirname events/dedupe.go)"
cat > events/dedupe.go <<'EOF'
package events

// Dedupe drops events whose ID appeared earlier in the batch.
func Dedupe(in []Event) []Event {
	out := make([]Event, 0, len(in))
	for _, e := range in {
		seen := false
		for _, o := range out {
			if o.ID == e.ID {
				seen = true
				break
			}
		}
		if !seen {
			out = append(out, e)
		}
	}
	return out
}
EOF
git add -A && git commit -qm "Initial commit"
git switch -qc dedupe-with-map
cat > events/dedupe.go <<'EOF'
package events

// Dedupe drops events whose ID appeared earlier in the batch.
func Dedupe(in []Event) []Event {
	out := make([]Event, 0, len(in))
	seen := make(map[string]struct{}, len(in))
	for _, e := range in {
		if _, ok := seen[e.ID]; ok {
			continue
		}
		seen[e.ID] = struct{}{}
		out = append(out, e)
	}
	return out
}
EOF
git add -A && git commit -qm "events: dedupe with a map"
mkdir -p tmp
cat > tmp/bench.txt <<'EOF'
goos: linux
goarch: amd64
pkg: github.com/acme/ingest/events
cpu: AMD EPYC 7B13
                    │   old.txt    │               new.txt               │
                    │    sec/op    │   sec/op     vs base                │
Dedupe/n=100-8         9.814µ ± 2%   4.102µ ± 1%  -58.20% (p=0.000 n=10)
Dedupe/n=10000-8       412.3m ± 2%   1.906m ± 1%  -99.54% (p=0.000 n=10)
geomean                2.011m        88.42µ       -95.60%
EOF
