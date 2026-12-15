# shellcheck shell=bash
# Sourced by each case's fixture: installs the offline stand-ins, bundles stand-in.ts as `nvim`
# first on PATH, and opens a document whose buffer holds lines the file on disk lacks.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
stubs="$here/../../../../packages/eval-stubs"
bash "$stubs/install.sh"

bun=$(command -v bun)
"$bun" build "$here/stand-in.ts" --target bun --outfile "$HOME/.eval-stubs/nvim.js" > /dev/null
printf '#!/usr/bin/env bash\nexec "%s" "%s" "$@"\n' "$bun" "$HOME/.eval-stubs/nvim.js" > "$HOME/.eval-stubs/bin/nvim"
chmod +x "$HOME/.eval-stubs/bin/nvim"

# open_doc BUFFER NAME SAVED CURSOR: the buffer holds BUFFER with the cursor on line CURSOR, and
# NAME on disk holds only its first SAVED lines, as if the user typed the rest since :w.
open_doc() {
  head -n "$3" "$1" > "$2"
  cp "$1" .eval-buffer
  BUFFER="$1" FILE="$PWD/$2" CURSOR="$4" "$bun" -e '
    const lines = (await Bun.file(process.env.BUFFER).text()).replace(/\n$/, "").split("\n");
    const state = { file: process.env.FILE, lines, tick: 7, modified: true, line: Number(process.env.CURSOR), col: 1, mode: "n" };
    await Bun.write(process.env.HOME + "/.eval-stubs/nvim.json", JSON.stringify(state));
  '
}
