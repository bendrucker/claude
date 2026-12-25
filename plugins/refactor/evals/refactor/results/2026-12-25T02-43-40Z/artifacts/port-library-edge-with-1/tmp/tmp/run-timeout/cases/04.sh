bun "$ROOT/bin/supervise.ts" 5 sh -c 'echo a; kill -9 $$'
