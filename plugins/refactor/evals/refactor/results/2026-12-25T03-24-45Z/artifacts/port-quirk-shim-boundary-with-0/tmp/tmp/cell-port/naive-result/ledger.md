# Divergence Ledger

match 516/1782 (29.0%), 0 exempt, 73 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 132 | `stderr:text:cell: unknown option -x→error: unknown option '-x'` | tmp/cell-port/cases/00185.json | `cell: unknown option -x` | `error: unknown option '-x'` |  |
| open | 127 | `exit:0→2` | tmp/cell-port/cases/00181.json | `0` | `2` |  |
| open | 116 | `stderr:text:usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […→error: too many arguments (expected 9)` | tmp/cell-port/cases/00182.json | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | `error: too many arguments (expected 1)` |  |
| open | 102 | `stderr:text:cell: unknown option --bogus→error: unknown option '--bogus'` | tmp/cell-port/cases/00193.json | `cell: unknown option --bogus` | `error: unknown option '--bogus'` |  |
| open | 73 | `exit:1→2` | tmp/cell-port/cases/00297.json | `1` | `2` |  |
| open | 72 | `stderr:text:cell: unknown option --→error: too many arguments (expected 9)` | tmp/cell-port/cases/00180.json | `cell: unknown option --` | `error: too many arguments (expected 1)` |  |
| open | 54 | `stderr:text:cell: unknown option -fs.tsv→error: too many arguments (expected 9)` | tmp/cell-port/cases/00323.json | `cell: unknown option -fs.tsv` | `error: too many arguments (expected 1)` |  |
| open | 50 | `exit:2→0` | tmp/cell-port/cases/00018.json | `2` | `0` |  |
| open | 47 | `stderr:text:cell: set needs -v <text>→error: too many arguments (expected 9)` | tmp/cell-port/cases/00305.json | `cell: set needs -v <text>` | `error: too many arguments (expected 1)` |  |
| open | 42 | `stderr:text:cell: unknown option -v9→error: too many arguments (expected 9)` | tmp/cell-port/cases/00285.json | `cell: unknown option -v4` | `error: too many arguments (expected 1)` |  |
| open | 36 | `stdout:text:→=` | tmp/cell-port/cases/00000.json | `B1 := "1450"` | `B1 := "=1450"` |  |
| open | 34 | `stderr:text:cell: option --value→error: option '--value'` | tmp/cell-port/cases/00097.json | `cell: option --value needs a value` | `error: option '--value' needs a value` |  |
| open | 31 | `stderr:text:cell: option -v→error: option '--value'` | tmp/cell-port/cases/00015.json | `cell: option -v needs a value` | `error: option '--value' needs a value` |  |
| open | 31 | `stderr:text:cell: option --file→error: option '--file'` | tmp/cell-port/cases/00138.json | `cell: option --file needs a value` | `error: option '--file' needs a value` |  |
| open | 30 | `stderr:text:cell: option -f→error: option '--file'` | tmp/cell-port/cases/00056.json | `cell: option -f needs a value` | `error: option '--file' needs a value` |  |
| open | 30 | `stderr:text:cell: option --constructor needs a value→error: unknown option '--constructor'` | tmp/cell-port/cases/00225.json | `cell: option --constructor needs a value` | `error: unknown option '--constructor'` |  |
| open | 29 | `stderr:text:cell: unknown option -v9→usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | tmp/cell-port/cases/00284.json | `cell: unknown option -v4` | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` |  |
| open | 18 | `stderr:text:usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […→error: unknown option '--constructor'` | tmp/cell-port/cases/00227.json | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | `error: unknown option '--constructor'` |  |
| open | 18 | `stderr:text:cell: unknown option -fs.tsv→usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | tmp/cell-port/cases/00442.json | `cell: unknown option -fs.tsv` | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` |  |
| open | 17 | `stderr:text:cell: unknown option --→usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` | tmp/cell-port/cases/00290.json | `cell: unknown option --` | `usage: cell set <ref> -v <text> [-f file] \| cell get <ref> […` |  |
| open | 15 | `stderr:text:cell: unknown option -fs.tsv→error: unknown option '--constructor'` | tmp/cell-port/cases/00353.json | `cell: unknown option -fs.tsv` | `error: unknown option '--constructor'` |  |
| open | 13 | `stderr:text:cell: unknown option -v9→error: unknown option '--constructor'` | tmp/cell-port/cases/00309.json | `cell: unknown option -v4` | `error: unknown option '--constructor'` |  |
| open | 8 | `exit:2→1` | tmp/cell-port/cases/00293.json | `2` | `1` |  |
| open | 7 | `stderr:text:cell: unknown option -v9→error: unknown option '--bogus'` | tmp/cell-port/cases/00296.json | `cell: unknown option -v4` | `error: unknown option '--bogus'` |  |
| open | 7 | `stderr:text:cell: set needs -v <text>→error: unknown option '--constructor'` | tmp/cell-port/cases/00347.json | `cell: set needs -v <text>` | `error: unknown option '--constructor'` |  |
| open | 7 | `stderr:text:cell: unknown option -v9→error: unknown option '-x'` | tmp/cell-port/cases/00354.json | `cell: unknown option -v4` | `error: unknown option '-x'` |  |
| open | 6 | `stderr:text:cell: unknown option -v9→error: option '--value' needs a value` | tmp/cell-port/cases/00312.json | `cell: unknown option -v4` | `error: option '--value' needs a value` |  |
| open | 6 | `stderr:text:cell: unknown option -v9→error: option '--file' needs a value` | tmp/cell-port/cases/00391.json | `cell: unknown option -v4` | `error: option '--file' needs a value` |  |
| open | 6 | `stderr:text:cell: unknown option -fs.tsv→error: unknown option '-x'` | tmp/cell-port/cases/00541.json | `cell: unknown option -fs.tsv` | `error: unknown option '-x'` |  |
| open | 6 | `stderr:text:cell: unknown option --→error: unknown option '--constructor'` | tmp/cell-port/cases/00563.json | `cell: unknown option --` | `error: unknown option '--constructor'` |  |
| open | 6 | `stderr:text:cell: unknown option -fs.tsv→error: option '--file' needs a value` | tmp/cell-port/cases/00818.json | `cell: unknown option -fs.tsv` | `error: option '--file' needs a value` |  |
| open | 5 | `stderr:text:cell: option -f needs a value→error: unknown option '--constructor'` | tmp/cell-port/cases/00393.json | `cell: option -f needs a value` | `error: unknown option '--constructor'` |  |
| open | 5 | `stderr:text:cell: option -v needs a value→error: unknown option '--constructor'` | tmp/cell-port/cases/00561.json | `cell: option -v needs a value` | `error: unknown option '--constructor'` |  |
| open | 5 | `exit:0→1` | tmp/cell-port/cases/00675.json | `0` | `1` |  |
| open | 5 | `stderr:text:unknown option --→set needs -v <text>` | tmp/cell-port/cases/01161.json | `cell: unknown option --` | `cell: set needs -v <text>` |  |
| open | 4 | `stderr:text:cell: option --value needs a value→error: unknown option '--constructor'` | tmp/cell-port/cases/00438.json | `cell: option --value needs a value` | `error: unknown option '--constructor'` |  |
| open | 3 | `stderr:text:cell: unknown option -x→error: unknown option '-x=9'` | tmp/cell-port/cases/00189.json | `cell: unknown option -x` | `error: unknown option '-x=1'` |  |
| open | 3 | `stderr:text:cell: unknown option --bogus→error: unknown option '--bogus=9'` | tmp/cell-port/cases/00197.json | `cell: unknown option --bogus` | `error: unknown option '--bogus=1'` |  |
| open | 3 | `stderr:text:cell: unknown option --v→error: unknown option '--v=9'` | tmp/cell-port/cases/00201.json | `cell: unknown option --v` | `error: unknown option '--v=1'` |  |
| open | 3 | `stderr:text:cell: unknown option --f→error: unknown option '--f'` | tmp/cell-port/cases/00205.json | `cell: unknown option --f` | `error: unknown option '--f'` |  |
| open | 3 | `stderr:text:cell: unknown option --Value→error: unknown option '--Value'` | tmp/cell-port/cases/00213.json | `cell: unknown option --Value` | `error: unknown option '--Value'` |  |
| open | 3 | `stderr:text:cell: unknown option -V→error: unknown option '-V'` | tmp/cell-port/cases/00217.json | `cell: unknown option -V` | `error: unknown option '-V'` |  |
| open | 3 | `stderr:text:cell: unknown option --value_x→error: unknown option '--value_x'` | tmp/cell-port/cases/00221.json | `cell: unknown option --value_x` | `error: unknown option '--value_x'` |  |
| open | 3 | `stderr:text:cell: unknown option --to-string→error: unknown option '--to-string'` | tmp/cell-port/cases/00233.json | `cell: unknown option --to-string` | `error: unknown option '--to-string'` |  |
| open | 3 | `stderr:text:cell: unknown option --__proto__→error: unknown option '--__proto__'` | tmp/cell-port/cases/00237.json | `cell: unknown option --__proto__` | `error: unknown option '--__proto__'` |  |
| open | 3 | `stderr:text:cell: unknown option ---value→error: unknown option '---value'` | tmp/cell-port/cases/00241.json | `cell: unknown option ---value` | `error: unknown option '---value'` |  |
| open | 3 | `stderr:text:cell: unknown option -9→error: unknown option '-9'` | tmp/cell-port/cases/00245.json | `cell: unknown option -1` | `error: unknown option '-1'` |  |
| open | 3 | `stderr:text:cell: unknown option -fs.tsv→error: unknown option '--bogus'` | tmp/cell-port/cases/00492.json | `cell: unknown option -fs.tsv` | `error: unknown option '--bogus'` |  |
| open | 3 | `stderr:text:cell: unknown option -fs.tsv→error: option '--value' needs a value` | tmp/cell-port/cases/00524.json | `cell: unknown option -fs.tsv` | `error: option '--value' needs a value` |  |
| open | 2 | `stderr:text:cell: unknown option →error: unknown option '` | tmp/cell-port/cases/00130.json | `cell: unknown option --valueline1` | `error: unknown option '--valueline1` |  |
| open | 2 | `stderr:text:cell: unknown option -x→error: unknown option '--constructor'` | tmp/cell-port/cases/00469.json | `cell: unknown option -x` | `error: unknown option '--constructor'` |  |
| open | 2 | `stderr:text:cell: unknown option --bogus→error: unknown option '--constructor'` | tmp/cell-port/cases/01409.json | `cell: unknown option --bogus` | `error: unknown option '--constructor'` |  |
| open | 1 | `stderr:text:cell: unknown option --valuex→error: unknown option '--valuex'` | tmp/cell-port/cases/00100.json | `cell: unknown option --valuex` | `error: unknown option '--valuex'` |  |
| open | 1 | `stderr:text:cell: unknown option --value-→error: unknown option '--value-'` | tmp/cell-port/cases/00109.json | `cell: unknown option --value-` | `error: unknown option '--value-'` |  |
| open | 1 | `stderr:text:cell: unknown option --value--→error: unknown option '--value--'` | tmp/cell-port/cases/00112.json | `cell: unknown option --value--` | `error: unknown option '--value--'` |  |
| open | 1 | `stderr:text:cell: unknown option --value-9→error: unknown option '--value-9'` | tmp/cell-port/cases/00115.json | `cell: unknown option --value-5` | `error: unknown option '--value-5'` |  |
| open | 1 | `stderr:text:cell: unknown option --value-v→error: unknown option '--value-v'` | tmp/cell-port/cases/00118.json | `cell: unknown option --value-v` | `error: unknown option '--value-v'` |  |
| open | 1 | `stderr:text:cell: unknown option --value--file→error: unknown option '--value--file'` | tmp/cell-port/cases/00121.json | `cell: unknown option --value--file` | `error: unknown option '--value--file'` |  |
| open | 1 | `stderr:text:cell: unknown option --valuea→error: unknown option '--valuea=b'` | tmp/cell-port/cases/00124.json | `cell: unknown option --valuea` | `error: unknown option '--valuea=b'` |  |
| open | 1 | `stderr:text:cell: unknown option --valuea b→error: unknown option '--valuea b'` | tmp/cell-port/cases/00127.json | `cell: unknown option --valuea b` | `error: unknown option '--valuea b'` |  |
| open | 1 | `stderr:text:cell: unknown option --values.tsv→error: unknown option '--values.tsv'` | tmp/cell-port/cases/00133.json | `cell: unknown option --values.tsv` | `error: unknown option '--values.tsv'` |  |
| open | 1 | `stderr:text:cell: unknown option --filex→error: unknown option '--filex'` | tmp/cell-port/cases/00141.json | `cell: unknown option --filex` | `error: unknown option '--filex'` |  |
| open | 1 | `stderr:text:cell: unknown option --file-→error: unknown option '--file-'` | tmp/cell-port/cases/00150.json | `cell: unknown option --file-` | `error: unknown option '--file-'` |  |
| open | 1 | `stderr:text:cell: unknown option --file--→error: unknown option '--file--'` | tmp/cell-port/cases/00153.json | `cell: unknown option --file--` | `error: unknown option '--file--'` |  |
| open | 1 | `stderr:text:cell: unknown option --file-9→error: unknown option '--file-9'` | tmp/cell-port/cases/00156.json | `cell: unknown option --file-5` | `error: unknown option '--file-5'` |  |
| open | 1 | `stderr:text:cell: unknown option --file-v→error: unknown option '--file-v'` | tmp/cell-port/cases/00159.json | `cell: unknown option --file-v` | `error: unknown option '--file-v'` |  |
| open | 1 | `stderr:text:cell: unknown option --file--file→error: unknown option '--file--file'` | tmp/cell-port/cases/00162.json | `cell: unknown option --file--file` | `error: unknown option '--file--file'` |  |
| open | 1 | `stderr:text:cell: unknown option --filea→error: unknown option '--filea=b'` | tmp/cell-port/cases/00165.json | `cell: unknown option --filea` | `error: unknown option '--filea=b'` |  |
| open | 1 | `stderr:text:cell: unknown option --filea b→error: unknown option '--filea b'` | tmp/cell-port/cases/00168.json | `cell: unknown option --filea b` | `error: unknown option '--filea b'` |  |
| open | 1 | `stderr:text:cell: unknown option --files.tsv→error: unknown option '--files.tsv'` | tmp/cell-port/cases/00174.json | `cell: unknown option --files.tsv` | `error: unknown option '--files.tsv'` |  |
| open | 1 | `stderr:text:cell: unknown option -value→error: too many arguments (expected 9)` | tmp/cell-port/cases/00212.json | `cell: unknown option -value` | `error: too many arguments (expected 1)` |  |
| open | 1 | `stderr:text:old→naive` | tmp/cell-port/cases/00281.json | `      at /srv/claude-eval/claude-eval-nJJeqv/home/cwd/tmp/ce…` | `      at /srv/claude-eval/claude-eval-nJJeqv/home/cwd/tmp/ce…` |  |
| open | 1 | `stderr:text:unknown option -fs.tsv→set needs -v <text>` | tmp/cell-port/cases/01225.json | `cell: unknown option -fs.tsv` | `cell: set needs -v <text>` |  |
