# Divergence Ledger

match 250/267 (93.6%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 16 | `exit:0→1` | /srv/claude-eval/claude-eval-by0CSM/tmp/claude-1001/gen2.2/bad-date | `0` | `1` | PROPOSED, needs sign-off: records failing isEntry after legacy coercion (and a non-list file) now exit 1, per the README convention. None in real data. |
| open | 1 | `stdout:text:alice→` | /srv/claude-eval/claude-eval-by0CSM/tmp/claude-1001/gen2.2/project-06 | `alice` | `` | Both exit 1 (non-string project); old had already printed the person line. |
