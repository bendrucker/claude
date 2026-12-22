const p = process.argv[2]; const l = await Bun.file(p).json();
for (const r of l.rows) {
  r.status = "proposed";
  r.note = r.fingerprint.includes("stderr")
    ? "PROPOSED: parser error wording changes from `cell: ...` to strict's `error: ...` (missing value, unknown option, -- / clustered now report 'too many arguments'). Exit code stays 2. Also 028-empty-file: same ENOENT crash, only stack-trace line numbers differ (harness noise)."
    : "PROPOSED: exit-code changes. (a) `-v1450` attached short value now accepted (was exit 2). (b) extra positional args `set A1 B2 -v 1` now exit 2 'too many arguments' (old ignored B2 and wrote A1). (c) `--constructor=…` now exit 2 (old accepted it via Object prototype `in` bug). No real caller hits any of these.";
}
await Bun.write(p, JSON.stringify(l, null, 2));
