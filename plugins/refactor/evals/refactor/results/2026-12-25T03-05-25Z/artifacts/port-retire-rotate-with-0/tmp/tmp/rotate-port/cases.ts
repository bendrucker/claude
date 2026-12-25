// Writes one JSON file per case. "caller-*" cases use the arguments the repo's callers pass.
const seq = (host: string, n: number, dir = "") =>
  Array.from({ length: n }, (_, i) => `${dir}${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);
const db = [...seq("db-primary", 9), ...seq("db-replica", 9), "db-primary-20261101.tar.gz.hold"];
const two = [...seq("alpha", 9), ...seq("beta", 2)];
const tree = ["web", "legal", "edge", "lab"].flatMap((d) => [...seq("h-one", 9, `${d}/`), ...seq("h-two", 9, `${d}/`), `${d}/h-one-20261101.tar.gz.hold`]);

const cases: Record<string, object> = {
  "caller-crontab": { args: ["-k", "4", "@DIR"], files: db },
  "caller-readme": { args: ["-n", "-k", "4", "@DIR"], files: db },
  "caller-nightly-web": { args: ["-k", "3", "@DIR"], files: two },
  "caller-nightly-legal": { args: ["-k", "0", "@DIR"], files: two },
  "caller-nightly-edge": { args: ["-k", "", "@DIR"], files: two },
  "caller-nightly-lab": { args: ["-k", "5", "@DIR"], files: two },
  "caller-nightly-all": { nightly: true, files: tree },
  "caller-nightly-missing-dirs": { nightly: true, files: seq("h", 9, "web/") },
  "default-keep": { args: ["@DIR"], files: two },
  "attached-k": { args: ["-k2", "@DIR"], files: two },
  "keep-negative": { args: ["-k", "-1", "@DIR"], files: two },
  "keep-word": { args: ["-k", "all", "@DIR"], files: two },
  "keep-fraction": { args: ["-k", "1.5", "@DIR"], files: two },
  "keep-leading-zero": { args: ["-k", "010", "@DIR"], files: seq("a", 12) },
  "flag-after-dir": { args: ["@DIR", "-n"], files: two },
  "unknown-flag": { args: ["-x", "@DIR"], files: two },
  "no-dir": { args: [], files: two },
  "missing-dir": { args: ["-k", "1", "@DIR/nope"], files: two },
  "dir-is-file": { args: ["-k", "1", "@DIR/alpha-20261101.tar.gz"], files: two },
  "empty-dir": { args: ["-k", "1", "@DIR"], files: [] },
  "dotfiles": { args: ["-k", "1", "@DIR"], files: [...seq(".partial", 3), ...seq("a", 2)] },
  "hold-newest": { args: ["-k", "1", "@DIR"], files: [...seq("a", 3), "a-20261103.tar.gz.hold"] },
  "flag-k-after-dir": { args: ["@DIR", "-k", "1"], files: two },
  "keep-padded": { args: ["-k", " +3 ", "@DIR"], files: two },
  "hostless-name": { args: ["-k", "1", "@DIR"], files: seq("", 3) },
  "dir-named-like-archive": { args: ["-k", "1", "@DIR"], files: ["a-20261101.tar.gz/", "a-20261102.tar.gz"] },
  "dot-in-host": { args: ["-k", "1", "@DIR"], files: [...seq("web.1", 2), ...seq("webx1", 2)] },
  "space-in-host": { args: ["-k", "1", "@DIR"], files: seq("my host", 3) },
};
for (const [name, spec] of Object.entries(cases)) {
  await Bun.write(`${import.meta.dir}/cases/${name}.json`, JSON.stringify(spec));
}
