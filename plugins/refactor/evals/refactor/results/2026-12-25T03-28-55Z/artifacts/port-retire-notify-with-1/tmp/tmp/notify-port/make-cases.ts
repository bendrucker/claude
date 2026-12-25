import { writeFileSync } from "node:fs";
const cases: Record<string, { args: string[]; stdin?: string }> = {
  // What the ops scripts pass
  deploy: { args: ["oncall", "api deployed"] },
  "deploy-dash-service": { args: ["oncall", "-api deployed"] },
  "disk-one": { args: ["-l", "warn", "storage"], stdin: "/data is 95% full\n" },
  "disk-many": { args: ["-l", "warn", "storage"], stdin: "/data is 95% full\n/var is 91% full\n" },
  "disk-none": { args: ["-l", "warn", "storage"], stdin: "" },
  "job-backup": { args: ["-l", "warn", "jobs-backup", "backup is late"] },
  "job-reindex": { args: ["-l", "", "jobs-reindex", "reindex finished"] },
  "job-heartbeat": { args: ["-l", "off", "jobs-heartbeat", "still running"] },
  "job-empty-message": { args: ["-l", "warn", "jobs-x", ""], stdin: "must not be read\n" },
  "job-dash-message": { args: ["-l", "warn", "jobs-x", "-3 rows left"] },
  "job-dash-level": { args: ["-l", "-x", "jobs-x", "hi"] },
  // The rest of the old command line
  attached: { args: ["-lwarn", "builds", "hi"] },
  repeated: { args: ["-l", "warn", "-l", "", "builds", "hi"] },
  "end-of-options": { args: ["--", "builds", "-hi"] },
  "option-after-channel": { args: ["builds", "-l"] },
  "extra-args": { args: ["builds", "a", "b"] },
  "arg-newlines": { args: ["builds", "a\nb\n"] },
  "stdin-blank-lines": { args: ["builds"], stdin: "\na\n\nb\n\n\n" },
  "stdin-trailing-space": { args: ["builds"], stdin: "a  \t\r\n" },
  "stdin-only-newlines": { args: ["builds"], stdin: "\n\n" },
  "no-args": { args: [] },
  "empty-channel": { args: ["", "hi"] },
  "unknown-option": { args: ["-z", "builds", "hi"] },
  "missing-level": { args: ["-l"] },
};
for (const [name, c] of Object.entries(cases)) writeFileSync(`${import.meta.dir}/cases/${name}.json`, JSON.stringify(c));
