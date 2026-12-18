Create the pull request. From the session:

- Admin CSV exports of appointment history OOM-kill the admin worker on large clinics.
- The export now streams rows from a server-side cursor instead of building the whole file in memory.
- Exports cap at 100,000 rows, because the admin workers sit behind a 30-second proxy timeout and 100k rows is what finishes inside it.
- Async export to S3 for larger clinics is the second half of this work and isn't started.
- Exporting the largest clinic's 100k rows on staging: 11 s, with worker memory flat at 140 MB. Before, the same export reached 1.9 GB and was killed.
- ruff and mypy pass.
