import { writeFileSync } from "node:fs";
const cases: Record<string, { args: string[]; stdin?: string }> = {
  // what the ops/ scripts pass
  "deploy": { args: ["oncall", "api deployed"] },
  "disk-none": { args: ["-l", "warn", "storage"], stdin: "" },
  "disk-one": { args: ["-l", "warn", "storage"], stdin: "/var is 93% full\n" },
  "disk-many": { args: ["-l", "warn", "storage"], stdin: "/var is 93% full\n/home is 99% full\n" },
  "job-backup": { args: ["-l", "warn", "jobs-backup", "backup is late"] },
  "job-reindex": { args: ["-l", "", "jobs-reindex", "reindex finished"] },
  "job-heartbeat": { args: ["-l", "off", "jobs-heartbeat", "still running"] },
  // edges
  "empty-arg": { args: ["builds", ""], stdin: "ignored\n" },
  "blank-stdin": { args: ["builds"], stdin: "\n\n" },
  "trailing-space": { args: ["builds"], stdin: "  red  \n\n" },
  "multiline-arg": { args: ["builds", "a\nb\n"] },
  "crlf": { args: ["builds"], stdin: "a\r\nb\r\n" },
  "dash-message": { args: ["builds", "-1 replicas"] },
  "option-after-channel": { args: ["builds", "-l", "warn"] },
  "attached-level": { args: ["-lwarn", "builds", "x"] },
  "repeated-level": { args: ["-l", "off", "-l", "warn", "builds", "x"] },
  "double-dash": { args: ["--", "builds", "x"] },
  "extra-args": { args: ["builds", "x", "y"] },
  "utf8": { args: ["builds", "déploy"] },
  "non-utf8-stdin": { args: ["builds"], stdin: "/mnt/\xff is full\n" },
  "unknown-option": { args: ["-x", "builds", "x"] },
  "level-without-value": { args: ["-l"] },
  "no-channel": { args: [] },
  "empty-channel": { args: ["", "x"] },
};
for (const [name, value] of Object.entries(cases)) writeFileSync(`${import.meta.dir}/cases/${name}.json`, JSON.stringify(value));
