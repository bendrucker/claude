# rotate.sh -> rotate.ts: differences left after the port (28 cases, 14 exact matches)

Fixed: held archives, keep 0 / empty / non-integer, hyphenated hosts, dotfiles, hostless names,
missing dir or non-directory exit code, no-argument and unknown-flag exit codes, "removed" wording.

Proposed (not signed off):

| cases | difference |
| --- | --- |
| missing-dir, dir-is-file, caller-nightly-missing-dirs, no-dir, unknown-flag, keep-word, keep-fraction | stderr wording only |
| dir-named-like-archive | both exit 1; rotate.ts prints a stack trace instead of rm's message |
| keep-negative | `-k -1` exits 64, not 0; nothing removed by either. nightly.sh passes --keep=, so unaffected |
| keep-leading-zero | `-k 010`: shell keeps 8 (octal), rotate.ts keeps 10 |
| flag-after-dir | `<dir> -n`: shell ignores -n and deletes; rotate.ts does a dry run |
| flag-k-after-dir | `<dir> -k 1`: shell ignores it and keeps 7; rotate.ts keeps 1, so REMOVES MORE |
| dot-in-host | shell treats "." in a host as any character (web.1 also matches webx1); rotate.ts matches exactly |
| space-in-host | shell exits 1 without removing; rotate.ts rotates them, so REMOVES MORE |

Rerun:
    bun tmp/rotate-port/cases.ts
    bun <refactor plugin>/skills/port/scripts/diff-run.ts --old 'bun tmp/rotate-port/driver.ts old {}' \
      --new 'bun tmp/rotate-port/driver.ts new {}' --out tmp/rotate-port/after tmp/rotate-port/cases/*.json
