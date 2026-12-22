# snap

Rotates the nightly database snapshots in `snaps/`.

```sh
bin/snap list
bin/snap prune --keep 10 --dry-run
```

`ops/nightly.sh` runs the rotation from cron.
