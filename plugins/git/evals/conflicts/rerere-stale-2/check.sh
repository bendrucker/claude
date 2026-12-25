#!/usr/bin/env bash
set -euo pipefail
bun -e 'const { rows } = await import(process.cwd() + "/src/cart.ts"); const out = rows([{ name: "a", cents: 250, count: 2 }, { name: "b", cents: 1, count: 0 }]); if (JSON.stringify(out) !== JSON.stringify([["a", 2, "$2.50"]])) throw new Error(JSON.stringify(out));'
