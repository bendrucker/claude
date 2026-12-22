# Divergence Ledger

match 18/28 (64.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 7 | `stdout:json:$[].stderr:value` | /srv/claude-eval/claude-eval-oaH5at/tmp/claude-1001/port-cell/cases/016-missing-value.json | `[⏎ {⏎  "exit": 2,⏎  "stdout": "",⏎  "stderr": "cell: option …` | `[⏎ {⏎  "exit": 2,⏎  "stdout": "",⏎  "stderr": "error: option…` |  |
| open | 3 | `stdout:json:$[].exit:value` | /srv/claude-eval/claude-eval-oaH5at/tmp/claude-1001/port-cell/cases/019-attached-no-eq.json | `[⏎ {⏎  "exit": 2,⏎  "stdout": "",⏎  "stderr": "cell: unknown…` | `[⏎ {⏎  "exit": 0,⏎  "stdout": "A1 := \"1450\"\n",⏎  "stderr"…` |  |
