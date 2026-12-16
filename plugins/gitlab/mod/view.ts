import type { JsonObject } from "../json.ts";
import type { Merging } from "./snapshot.ts";

type Reader<T> = (value: unknown) => T | undefined;
type Out<R> = R extends Reader<infer T> ? T : never;
type Shaped<S> = { [K in keyof S]: Out<S[K]> };

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str: Reader<string> = (value) => (typeof value === "string" ? value : undefined);
const num: Reader<number> = (value) => (typeof value === "number" ? value : undefined);
const bool: Reader<boolean> = (value) => (typeof value === "boolean" ? value : undefined);

const or =
  <T, F>(read: Reader<T>, fallback: F): Reader<T | F> =>
  (value) =>
    read(value) ?? fallback;

const map =
  <T, U>(read: Reader<T>, to: (value: T) => U): Reader<U> =>
  (value) => {
    const result = read(value);
    return result === undefined ? undefined : to(result);
  };

const list =
  <T>(item: Reader<T>): Reader<T[]> =>
  (value) =>
    Array.isArray(value)
      ? value.map(item).filter((entry): entry is T => entry !== undefined)
      : undefined;

function obj<S extends Record<string, Reader<unknown>>>(shape: S): Reader<Shaped<S>> {
  // Every field holds its own reader's output, so a full read fits the shape.
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type
  const isRead = (out: Record<string, unknown>): out is Shaped<S> =>
    Object.keys(shape).every((key) => out[key] !== undefined);
  return (value) => {
    if (!isRecord(value)) {
      return undefined;
    }
    const out = Object.fromEntries(
      Object.entries(shape).map(([key, read]) => [key, read(value[key])]),
    );
    return isRead(out) ? out : undefined;
  };
}

function decoded<T>(stdout: string, read: Reader<T>): T | undefined {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    // The caller reports malformed output as an unexpected shape.
    return undefined;
  }
  return read(value);
}

const readUsername = map(obj({ username: str }), (user) => user.username);

const readPipeline = map(obj({ id: num, project_id: num, status: str }), (p) => ({
  id: p.id,
  projectId: p.project_id,
  status: p.status,
}));

const readView = map(
  obj({
    iid: num,
    project_id: num,
    title: or(str, ""),
    web_url: str,
    references: or(
      map(obj({ full: str }), (r) => r.full),
      "",
    ),
    author: or(readUsername, null),
    state: str,
    sha: str,
    updated_at: or(str, ""),
    target_branch: or(str, ""),
    has_conflicts: or(bool, false),
    detailed_merge_status: or(str, null),
    head_pipeline: or(readPipeline, null),
  }),
  (v) => ({
    iid: v.iid,
    projectId: v.project_id,
    title: v.title,
    url: v.web_url,
    projectPath: v.references.replace(/!\d+$/, ""),
    author: v.author,
    state: v.state,
    sha: v.sha,
    updatedAt: v.updated_at,
    target: v.target_branch,
    hasConflicts: v.has_conflicts,
    detailedMergeStatus: v.detailed_merge_status,
    pipeline: v.head_pipeline,
  }),
);

const readApprovals = map(
  obj({
    approvals_required: or(num, 0),
    approvals_left: or(num, 0),
    approved_by: list(map(obj({ user: readUsername }), (entry) => entry.user)),
  }),
  (a) => ({
    approvalsRequired: a.approvals_required,
    approvalsLeft: a.approvals_left,
    approvedBy: a.approved_by,
  }),
);

/** A comment to quote, with the diff location it was left on. */
export interface Quote {
  body: string;
  /** `path:line`, or the bare path for a comment on a whole file. */
  at?: string;
}

// The path is the branch author's to name, so a backtick or control character could break its code span.
export function locationOf(path: string | null, line: number | null): string | undefined {
  if (path === null) {
    return undefined;
  }
  const clean = path.replaceAll(/[`\p{Cc}\p{Cf}]/gu, "");
  return line === null ? clean : `${clean}:${line}`;
}

export const quoteOf = (body: string, at: string | undefined): Quote =>
  at === undefined ? { body } : { body, at };

// A note on a removed line has only the old side.
const readPosition = map(
  obj({
    new_path: or(str, null),
    old_path: or(str, null),
    new_line: or(num, null),
    old_line: or(num, null),
  }),
  (p) => locationOf(p.new_path ?? p.old_path, p.new_line ?? p.old_line) ?? null,
);

const readNote = map(
  obj({
    id: num,
    author: or(readUsername, "someone"),
    body: or(str, ""),
    system: or(bool, false),
    type: or(str, ""),
    created_at: or(str, ""),
    position: or(readPosition, null),
  }),
  (n) => {
    const note: Note = {
      id: n.id,
      author: n.author,
      body: n.body,
      isSystem: n.system,
      type: n.type,
      createdAt: n.created_at,
    };
    if (n.position !== null) {
      note.at = n.position;
    }
    return note;
  },
);

const readJob = map(
  obj({ id: num, name: or(str, "job"), status: str, allow_failure: or(bool, false) }),
  (j) => ({ id: j.id, name: j.name, status: j.status, allowFailure: j.allow_failure }),
);

const readReviewer = map(
  obj({
    username: str,
    mergeRequestInteraction: or(obj({ reviewState: or(str, "") }), { reviewState: "" }),
  }),
  (r) => ({ user: r.username, state: r.mergeRequestInteraction.reviewState }),
);

// REST reports every reviewer as active, so review state comes from GraphQL.
const readReviewers = map(
  obj({
    data: obj({
      project: obj({ mergeRequest: obj({ reviewers: obj({ nodes: list(readReviewer) }) }) }),
    }),
  }),
  (r) => r.data.project.mergeRequest.reviewers.nodes,
);

const readDiscussion = map(
  obj({
    notes: list(
      obj({
        author: or(readUsername, "someone"),
        body: or(str, ""),
        created_at: or(str, ""),
        resolvable: or(bool, false),
        resolved: or(bool, false),
      }),
    ),
  }),
  (d) => ({
    isOpen: d.notes.some((n) => n.resolvable && !n.resolved),
    last: d.notes.at(-1),
  }),
);

const readMerge = map(
  obj({
    data: obj({
      project: obj({
        ciCdSettings: or(obj({ mergeTrainsEnabled: or(bool, false) }), {
          mergeTrainsEnabled: false,
        }),
        mergeRequest: obj({
          autoMergeEnabled: or(bool, false),
          mergeTrainIndex: or(num, null),
        }),
      }),
    }),
  }),
  ({ data: { project } }): Merging => {
    const index = project.mergeRequest.mergeTrainIndex;
    if (index !== null) {
      return { kind: "queued", position: index + 1 };
    }
    const hasQueue = project.ciCdSettings.mergeTrainsEnabled;
    return { kind: project.mergeRequest.autoMergeEnabled ? "auto" : "none", hasQueue };
  },
);

export type MrView = Out<typeof readView>;
export type Approvals = Out<typeof readApprovals>;
export interface Note {
  id: number;
  author: string;
  body: string;
  isSystem: boolean;
  type: string;
  createdAt: string;
  /** Where a diff note sits, as `path:line`. */
  at?: string;
}
export type Job = Out<typeof readJob>;
export type Reviewer = Out<typeof readReviewer>;
export type Discussion = Out<typeof readDiscussion>;

/** Narrows `glab mr view -F json` output to an MrView, or undefined when it is not one. */
export const parseView = (stdout: string): MrView | undefined => decoded(stdout, readView);
export const parseApprovals = (stdout: string): Approvals | undefined =>
  decoded(stdout, readApprovals);
export const parseNotes = (stdout: string): Note[] | undefined => decoded(stdout, list(readNote));
// `glab api --paginate --output ndjson` prints one item per line across every page.
const ndjson = (stdout: string) => `[${stdout.split("\n").filter(Boolean).join(",")}]`;
export const parseJobs = (stdout: string): Job[] | undefined =>
  decoded(ndjson(stdout), list(readJob));
export const parseUser = (stdout: string): string | undefined => decoded(stdout, readUsername);
export const parseReviewers = (stdout: string): Reviewer[] | undefined =>
  decoded(stdout, readReviewers);
export const parseDiscussions = (stdout: string): Discussion[] | undefined =>
  decoded(ndjson(stdout), list(readDiscussion));
export const parseMerge = (stdout: string): Merging | undefined => decoded(stdout, readMerge);

const readMember = map(obj({ username: str, access_level: num }), (m) => ({
  username: m.username,
  accessLevel: m.access_level,
}));

/** Narrows `projects/:id/members/all` output, direct and inherited members alike. */
export const parseMembers = (
  stdout: string,
): { username: string; accessLevel: number }[] | undefined => decoded(stdout, list(readMember));

// Reporter, the least role above a guest's, matching a GitHub collaborator with triage.
const REPORTER = 20;

/** Whether `username` is among `members` with at least Reporter access. */
export const isMemberOf = (
  members: { username: string; accessLevel: number }[],
  username: string,
): boolean =>
  members.some(
    (m) => m.username.toLowerCase() === username.toLowerCase() && m.accessLevel >= REPORTER,
  );
