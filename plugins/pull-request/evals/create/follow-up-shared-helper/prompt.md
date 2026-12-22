Open a pull request. Notes:

- `quill lint` exits 0 when a file can't be read, so CI passes on a typo in the file list.
- It now exits 2 and names each unreadable file on stderr.
- Exit 2 and not 1, because the pre-commit wrapper treats 1 as "findings" and retries with `--fix`.
- `quill format` has its own copy of the file loop that already exits 2. Merging the two loops into one helper is still to do, once the `format` rewrite lands.
- Ran `quill lint missing.md`: it printed `missing.md: no such file` and exited 2.
- gofmt and go vet are clean.
