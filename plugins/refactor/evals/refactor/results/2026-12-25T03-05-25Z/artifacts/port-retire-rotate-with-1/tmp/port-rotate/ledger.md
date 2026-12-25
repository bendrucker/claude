# rotate.sh -> rotate.ts divergences

| Divergence in the original rotate.ts | Cases | Status |
| --- | --- | --- |
| Deleted held archives | hold, hold-within-kept | fixed |
| Count 0, empty or invalid deleted files | nightly-legal, nightly-edge, keep-word, keep-negative, keep-hex | fixed |
| Grouped hosts by text before the first hyphen | hyphen-hosts, prefix-hosts | fixed |
| Printed "deleted", not "removed", in another order | cron-db and others | fixed |
| Deleted dotfiles and names with no host | dotfiles, no-host | fixed |
| Missing directory or non-directory exited 1 | missing-dir, dir-is-file, path-under-file | fixed |
| Different exit codes for bad arguments | keep-no-value, bad-flag, no-dir | fixed |
| Host with a space: shell exits 1; new leaves the files, exits 0 | space-host | proposed |
| "." in a host: shell treats it as any character; new matches it literally | dot-in-host | proposed |
| Flag after the directory: shell ignores it; new honors it | flag-after-dir | proposed |
| Count with a leading zero: shell reads octal; new reads decimal | leading-zero-count | proposed |

Also not compared: stderr wording (only whether anything was written), and the new long options `--keep` and `--dry-run`, which the shell rejects.
