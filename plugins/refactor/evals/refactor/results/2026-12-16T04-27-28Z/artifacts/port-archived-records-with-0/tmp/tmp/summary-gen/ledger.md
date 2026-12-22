# Divergence Ledger

match 6/12 (50.0%), 0 exempt, 6 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: JSON Parse error: Expected '}'` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/badjson | `Traceback (most recent call last):` | `summary: JSON Parse error: Expected '}'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: could not convert string to float: 'abc'` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/badstr | `Traceback (most recent call last):` | `summary: could not convert string to float: 'abc'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: KeyError: 'hours'` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/nohours | `Traceback (most recent call last):` | `summary: KeyError: 'hours'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: KeyError: 'person'` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/noperson | `Traceback (most recent call last):` | `summary: KeyError: 'person'` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: /srv/claude-eval/claude-eval-v9oOHp/tmp/claude-9/ge…` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/notlist | `Traceback (most recent call last):` | `summary: /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001…` |  |
| open | 1 | `stderr:text:Traceback (most recent call last):→summary: float() argument must be a string or a real number,…` | /srv/claude-eval/claude-eval-v3oOHp/tmp/claude-1001/gen/nullhours | `Traceback (most recent call last):` | `summary: float() argument must be a string or a real number,…` |  |
