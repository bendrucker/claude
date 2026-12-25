# Divergence Ledger

match 37/51 (72.5%), 0 exempt, 7 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 7 | `exit:0→1` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/boolhours | `0` | `1` |  |
| open | 2 | `stderr:text:Traceback (most recent call last):→summary: /srv/claude-eval/claude-eval-9I9eos/tmp/claude-9/ca…` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/badhours | `Traceback (most recent call last):` | `summary: /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001…` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: EACCES: permission denied, open '.mcp.json'` |  | `Traceback (most recent call last):` | `summary: EACCES: permission denied, open '.mcp.json'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: JSON Parse error: Unexpected EOF` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/badjson | `Traceback (most recent call last):` | `summary: JSON Parse error: Unexpected EOF` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: The encoded data was not valid for encoding utf-9` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/badutf8 | `Traceback (most recent call last):` | `summary: The encoded data was not valid for encoding utf-8` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: JSON Parse error: Unrecognized token '﻿'` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/bom | `Traceback (most recent call last):` | `summary: JSON Parse error: Unrecognized token '﻿'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: EISDIR: illegal operation on a directory, read` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/jsondir | `Traceback (most recent call last):` | `summary: EISDIR: illegal operation on a directory, read` |  |
| fixed | 0 | `stdout:text:9.9→   9e+9` | /srv/claude-eval/claude-eval-8I1eos/tmp/claude-1001/cases/hours_1e22_7141 | `  x           10000000000000000000000.00` | `  x              1e+22` |  |
