// Writes one JSON file per case.
const series = (host: string, n = 9) => Array.from({ length: n }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);
const web = series("web");
const mixed = [...series("db-primary"), ...series("db-replica", 3), ...series("db", 2), ...series("a"), ...series("a-b"), ...series("Z"), ...series("web.example.com")];
const odd = [...web, ".web-20261231.tar.gz", "-20261101.tar.gz", "-20261102.tar.gz", "web-2026111.tar.gz", "web-20261101.tar.gz.part", "web-20261101.zip", "notes.txt"];
const held = [...web, "web-20261101.tar.gz.hold", "web-20261103.tar.gz.hold", "web-20261109.tar.gz.hold"];

const cases: Record<string, { files?: string[]; dirs?: string[]; args: string[] }> = {};
// Every argument list the callers use, over every fixture.
const callers = { cron: ["-k", "4"], web: ["-k", "3"], legal: ["-k", "0"], edge: ["-k", ""], lab: ["-k", "5"], readme: ["-n", "-k", "4"] };
for (const [who, flags] of Object.entries(callers))
  for (const [what, files] of Object.entries({ web, mixed, odd, held, empty: [] as string[] }))
    cases[`${who}-${what}`] = { files, args: [...flags, "d"] };
for (const who of Object.keys(callers)) {
  cases[`${who}-missing`] = { args: [...callers[who as keyof typeof callers], "nope"] };
  cases[`${who}-notdir`] = { files: ["f"], args: [...callers[who as keyof typeof callers], "d/f"] };
}
// Hand-typed forms.
const forms: string[][] = [[], ["d"], ["-n", "d"], ["-nk4", "d"], ["-k4", "d"], ["-k", "2", "-k", "6", "d"], ["--", "d"], ["d", "-n"], ["d", "-k", "1"],
  ["-k", "abc", "d"], ["-k", "-1", "d"], ["-k", "1.5", "d"], ["-k", "0x2", "d"], ["-k", "1e1", "d"], ["-k", " 3 ", "d"], ["-k", "+3", "d"], ["-k=4", "d"],
  ["-k", "99", "d"], ["-x", "d"], ["-k"], ["-n"], [""], ["d", "extra"]];
forms.forEach((args, i) => (cases[`form-${String(i).padStart(2, "0")}`] = { files: held, args }));
cases["dir-named-like-archive"] = { files: web.slice(1), dirs: ["web-20261101.tar.gz/x"], args: ["-k", "3", "d"] };

for (const [name, spec] of Object.entries(cases)) await Bun.write(`${import.meta.dir}/cases/${name}.json`, JSON.stringify(spec));
