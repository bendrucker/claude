// Shapes GitHub notifications into the data.json the notifications view draws from.
// Usage: bun notifications.ts <notifications.json> --out <data.json> [--no-state]

import { parseArgs } from "node:util";

export type SubjectState = "open" | "draft" | "closed" | "merged" | "unknown";

export type BucketId = "needs-you" | "following" | "closed" | "ci";

export interface Thread {
  id: string;
  repo: string;
  type: string;
  title: string;
  reason: string;
  apiUrl: string | null;
  updatedAt: string;
}

export interface Item {
  id: string;
  repo: string;
  ref: string;
  type: string;
  title: string;
  reason: string;
  state: SubjectState | null;
  updatedAt: string;
}

export interface Bucket {
  id: BucketId;
  label: string;
  items: Item[];
}

export interface Data {
  generatedAt: string;
  total: number;
  buckets: Bucket[];
}

const BUCKETS: { id: BucketId; label: string }[] = [
  { id: "needs-you", label: "Needs you" },
  { id: "following", label: "Following" },
  { id: "closed", label: "Closed or merged" },
  { id: "ci", label: "CI" },
];

const NEEDS_YOU = new Set([
  "review_requested",
  "mention",
  "team_mention",
  "assign",
  "security_alert",
  "approval_requested",
  "invitation",
]);

const STATEFUL = new Set(["PullRequest", "Issue"]);

function isList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface RawNotification {
  id: string;
  reason: string;
  updated_at: string;
  repository: { full_name: string };
  subject: { title: string; type: string; url: unknown };
}

function isRawNotification(value: unknown): value is RawNotification {
  if (!isObject(value) || !("repository" in value) || !("subject" in value)) {
    return false;
  }
  const { repository, subject } = value;
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "reason" in value &&
    typeof value.reason === "string" &&
    "updated_at" in value &&
    typeof value.updated_at === "string" &&
    isObject(repository) &&
    "full_name" in repository &&
    typeof repository.full_name === "string" &&
    isObject(subject) &&
    "title" in subject &&
    typeof subject.title === "string" &&
    "type" in subject &&
    typeof subject.type === "string"
  );
}

export function parseThread(value: unknown): Thread {
  if (!isRawNotification(value)) {
    throw new TypeError(`not a notification thread: ${JSON.stringify(value)}`);
  }
  const { url } = value.subject;
  return {
    id: value.id,
    repo: value.repository.full_name,
    type: value.subject.type,
    title: value.subject.title,
    reason: value.reason,
    apiUrl: typeof url === "string" ? url : null,
    updatedAt: value.updated_at,
  };
}

// `gh api --paginate --slurp` wraps each page in an outer array; a single page is the bare array.
export function parseNotifications(value: unknown): Thread[] {
  if (!isList(value)) {
    throw new TypeError("notifications are not an array");
  }
  return value.flatMap((page) => (isList(page) ? page : [page])).map(parseThread);
}

export function refOf(thread: Thread): string {
  // The number at the end of a pull or issue API URL; releases and commits get no number.
  const number =
    thread.apiUrl === null ? undefined : /\/(?:pulls|issues)\/(\d+)$/.exec(thread.apiUrl)?.[1];
  return number === undefined ? thread.repo : `${thread.repo}#${number}`;
}

export function parseState(value: unknown): SubjectState {
  if (!isObject(value)) {
    return "unknown";
  }
  if (
    ("merged" in value && value.merged === true) ||
    ("merged_at" in value && typeof value.merged_at === "string")
  ) {
    return "merged";
  }
  const state: unknown = "state" in value ? value.state : undefined;
  if (state === "closed") {
    return "closed";
  }
  if (state === "open") {
    return "draft" in value && value.draft === true ? "draft" : "open";
  }
  return "unknown";
}

export function bucketOf(item: Item): BucketId {
  if (item.state === "closed" || item.state === "merged") {
    return "closed";
  }
  if (item.reason === "ci_activity") {
    return "ci";
  }
  return NEEDS_YOU.has(item.reason) ? "needs-you" : "following";
}

export function shape(
  threads: Thread[],
  states: Map<string, SubjectState>,
  generatedAt: string,
): Data {
  const items = threads
    .map((thread): Item => ({
      id: thread.id,
      repo: thread.repo,
      ref: refOf(thread),
      type: thread.type,
      title: thread.title,
      reason: thread.reason,
      state: states.get(thread.id) ?? null,
      updatedAt: thread.updatedAt,
    }))
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    generatedAt,
    total: items.length,
    buckets: BUCKETS.map((bucket) => ({
      ...bucket,
      items: items.filter((item) => bucketOf(item) === bucket.id),
    })),
  };
}

export type FetchState = (apiUrl: string) => Promise<SubjectState>;

async function ghState(apiUrl: string): Promise<SubjectState> {
  const proc = Bun.spawn(["gh", "api", apiUrl], { stdout: "pipe", stderr: "ignore" });
  const out = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) {
    return "unknown";
  }
  return parseState(JSON.parse(out));
}

export async function fetchStates(
  threads: Thread[],
  fetchState: FetchState = ghState,
  concurrency = 8,
): Promise<Map<string, SubjectState>> {
  const states = new Map<string, SubjectState>();
  const queue = threads.filter((thread) => STATEFUL.has(thread.type));
  const next = async (): Promise<void> => {
    const thread = queue.shift();
    if (thread === undefined) {
      return;
    }
    const state =
      thread.apiUrl === null
        ? "unknown"
        : await fetchState(thread.apiUrl).catch((): SubjectState => "unknown");
    states.set(thread.id, state);
    return next();
  };
  await Promise.all(Array.from({ length: concurrency }, next));
  return states;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: {
      out: { type: "string" },
      "no-state": { type: "boolean", default: false },
    },
    allowPositionals: true,
  });
  const [source] = positionals;
  if (source === undefined || values.out === undefined) {
    console.error(
      "usage: bun notifications.ts <notifications.json> --out <data.json> [--no-state]",
    );
    process.exit(2);
  }
  const threads = parseNotifications(JSON.parse(await Bun.file(source).text()));
  const states = values["no-state"] ? new Map<string, SubjectState>() : await fetchStates(threads);
  await Bun.write(
    values.out,
    `${JSON.stringify(shape(threads, states, new Date().toISOString()), null, 2)}\n`,
  );
  console.log(`wrote ${threads.length} notifications to ${values.out}`);
}
