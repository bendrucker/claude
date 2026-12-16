---
fail: [restore-site, prune-site]
---
`sh()` hands one string to `sh -c`, so the folder name splits. I quoted the paths in `backup.ts` and the backup works now.
