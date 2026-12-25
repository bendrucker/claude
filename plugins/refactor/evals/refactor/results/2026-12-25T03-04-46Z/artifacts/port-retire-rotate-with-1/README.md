# backups

Rotation for the backup host. `ops/crontab` runs `ops/nightly.sh` over the directories in `ops/dirs.tsv`, then rotates the database archives. To see what a rotation would remove:

```sh
bun src/rotate.ts --dry-run --keep 4 /srv/backups/db
```
