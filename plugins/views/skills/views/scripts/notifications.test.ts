import { describe, expect, test } from "bun:test";
import type { BucketId, Item, SubjectState, Thread } from "./notifications";
import {
  bucketOf,
  fetchStates,
  parseNotifications,
  parseState,
  refOf,
  shape,
} from "./notifications";

interface Notification {
  id: string;
  reason: string;
  updated_at: string;
  repository: { full_name: string } | null;
  subject: { title: string; type: string; url: string | null };
}

function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: "1",
    reason: "review_requested",
    updated_at: "2026-12-17T10:00:00Z",
    repository: { full_name: "bendrucker/demo" },
    subject: {
      title: "Fix the thing",
      type: "PullRequest",
      url: "https://api.github.com/repos/bendrucker/demo/pulls/12",
    },
    ...overrides,
  };
}

function makeThread(overrides: Partial<Thread> = {}): Thread {
  return {
    id: "1",
    repo: "bendrucker/demo",
    type: "PullRequest",
    title: "Fix the thing",
    reason: "review_requested",
    apiUrl: "https://api.github.com/repos/bendrucker/demo/pulls/12",
    updatedAt: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "1",
    repo: "bendrucker/demo",
    ref: "bendrucker/demo#12",
    type: "PullRequest",
    title: "Fix the thing",
    reason: "review_requested",
    state: "open",
    updatedAt: "2026-12-17T10:00:00Z",
    ...overrides,
  };
}

describe("parseNotifications", () => {
  test("flattens the pages that --slurp wraps", () => {
    const pages = [[makeNotification({ id: "1" })], [makeNotification({ id: "2" })]];
    expect(parseNotifications(pages).map((thread) => thread.id)).toEqual(["1", "2"]);
  });

  test("reads a single unwrapped page", () => {
    expect(parseNotifications([makeNotification()])).toEqual([makeThread()]);
  });

  test("keeps a thread whose subject has no url", () => {
    const release = makeNotification({ subject: { title: "v1", type: "Release", url: null } });
    expect(parseNotifications([release])[0]?.apiUrl).toBeNull();
  });

  test("refuses a notification with no repository", () => {
    expect(() => parseNotifications([makeNotification({ repository: null })])).toThrow(
      "repository",
    );
  });
});

describe("refOf", () => {
  test.each<{ name: string; apiUrl: string | null; ref: string }>([
    { name: "pull", apiUrl: "https://api.github.com/repos/o/r/pulls/7", ref: "bendrucker/demo#7" },
    {
      name: "issue",
      apiUrl: "https://api.github.com/repos/o/r/issues/9",
      ref: "bendrucker/demo#9",
    },
    {
      name: "release",
      apiUrl: "https://api.github.com/repos/o/r/releases/123",
      ref: "bendrucker/demo",
    },
    {
      name: "commit",
      apiUrl: "https://api.github.com/repos/o/r/commits/abc123",
      ref: "bendrucker/demo",
    },
    { name: "no url", apiUrl: null, ref: "bendrucker/demo" },
  ])("$name", ({ apiUrl, ref }) => {
    expect(refOf(makeThread({ apiUrl }))).toBe(ref);
  });
});

describe("parseState", () => {
  test.each<{ name: string; value: unknown; state: SubjectState }>([
    { name: "merged pull", value: { state: "closed", merged: true }, state: "merged" },
    {
      name: "merged pull from a list shape",
      value: { state: "closed", merged_at: "2026-12-01" },
      state: "merged",
    },
    { name: "closed issue", value: { state: "closed" }, state: "closed" },
    { name: "draft pull", value: { state: "open", draft: true }, state: "draft" },
    { name: "open issue", value: { state: "open" }, state: "open" },
    { name: "failed fetch", value: null, state: "unknown" },
  ])("$name", ({ value, state }) => {
    expect(parseState(value)).toBe(state);
  });
});

describe("bucketOf", () => {
  test.each<{ name: string; item: Partial<Item>; bucket: BucketId }>([
    { name: "open review request", item: {}, bucket: "needs-you" },
    { name: "merged review request", item: { state: "merged" }, bucket: "closed" },
    { name: "closed mention", item: { reason: "mention", state: "closed" }, bucket: "closed" },
    { name: "ci activity", item: { reason: "ci_activity", state: null }, bucket: "ci" },
    { name: "own pull with comments", item: { reason: "author" }, bucket: "following" },
    {
      name: "release subscription",
      item: { reason: "subscribed", state: null },
      bucket: "following",
    },
  ])("$name", ({ item, bucket }) => {
    expect(bucketOf(makeItem(item))).toBe(bucket);
  });
});

describe("shape", () => {
  test("puts every thread in one bucket, newest first", () => {
    const threads = [
      makeThread({ id: "old", updatedAt: "2026-12-01T00:00:00Z" }),
      makeThread({ id: "new", updatedAt: "2026-12-17T00:00:00Z" }),
      makeThread({ id: "done", reason: "comment" }),
    ];
    const states = new Map<string, SubjectState>([
      ["old", "open"],
      ["new", "open"],
      ["done", "merged"],
    ]);
    const data = shape(threads, states, "2026-12-17T12:00:00Z");
    expect(data.total).toBe(3);
    expect(data.buckets.map((bucket) => [bucket.id, bucket.items.map((item) => item.id)])).toEqual([
      ["needs-you", ["new", "old"]],
      ["following", []],
      ["closed", ["done"]],
      ["ci", []],
    ]);
  });
});

describe("fetchStates", () => {
  test("looks up pulls and issues only, and marks a failed lookup unknown", async () => {
    const threads = [
      makeThread({ id: "pull", apiUrl: "https://api/pulls/1" }),
      makeThread({ id: "issue", type: "Issue", apiUrl: "https://api/issues/2" }),
      makeThread({ id: "release", type: "Release", apiUrl: "https://api/releases/3" }),
      makeThread({ id: "broken", apiUrl: "https://api/pulls/4" }),
    ];
    const fetched: string[] = [];
    const states = await fetchStates(threads, (url) => {
      fetched.push(url);
      if (url.endsWith("/4")) {
        return Promise.reject(new Error("boom"));
      }
      return Promise.resolve(url.includes("pulls") ? "merged" : "open");
    });
    expect(fetched.toSorted()).toEqual([
      "https://api/issues/2",
      "https://api/pulls/1",
      "https://api/pulls/4",
    ]);
    expect(Object.fromEntries(states)).toEqual({
      pull: "merged",
      issue: "open",
      broken: "unknown",
    });
  });
});
