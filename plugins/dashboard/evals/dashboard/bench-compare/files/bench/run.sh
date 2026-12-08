#!/usr/bin/env bash
# Benchmarks one branch's release build: bench/run.sh <branch>
set -euo pipefail
git switch -q "$1" && cargo build --release -q
hyperfine --warmup 3 --runs 10 --export-json "bench/$1.json" \
  "./target/release/jsonbench 'parse small.json'" \
  "./target/release/jsonbench 'parse large.json'" \
  "./target/release/jsonbench 'parse deep-nesting.json'" \
  "./target/release/jsonbench 'stringify large.json'" \
  "./target/release/jsonbench 'parse + validate schema'" \
  "./target/release/jsonbench 'stream ndjson 100k'" \
  "./target/release/jsonbench 'parse unicode-heavy.json'" \
  "./target/release/jsonbench 'roundtrip twitter.json'"
