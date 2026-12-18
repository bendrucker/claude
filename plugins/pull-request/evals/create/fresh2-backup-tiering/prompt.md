Open the PR. Notes:

- The backup bucket is the largest line on the AWS bill and nothing ever leaves Standard storage.
- Database backups under `db/` now move to Glacier after 30 days.
- The `audit/` prefix is left out, because the compliance team needs audit exports readable within minutes and Glacier takes hours.
- Expiring backups older than a year is still to do. It waits on legal signing off on the retention period.
- Last month's S3 inventory report shows 14.2 TB under `db/` older than 30 days.
- `terraform fmt` and `validate` pass, and CI runs the plan.
