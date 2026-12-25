# usage: run.sh old|new <case>. A case is bash that sets the `args` array.
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
case=$(realpath "$2")
cd "$(dirname "$case")"
source "$case"
if [ "$1" = old ]; then exec bash "$root/bin/export.sh" "${args[@]}"; else exec bun "$root/src/export.ts" "${args[@]}"; fi
