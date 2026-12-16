// Shared runtime for dashboard pages served by ah. Copy it beside index.html and load it with
// <script src="dash.js"></script>. It sends button presses to the session's ah thread, tracks
// each request until the session answers, and shows a banner when data.json goes stale.
//
// A button opts in with data attributes, and dash.js builds the message from them alone:
//   <button data-action="retry" data-item="reports/2026-q3.csv">Retry</button>
// The session receives `Dashboard request: retry reports/2026-q3.csv` with
// args {action, itemId}, and reads the item's detail from the source itself.
//
// dash.load(render) fetches data.json, checks its generatedAt, and calls render(data).
// Optional on the script tag: data-stale-minutes (default 15).

(() => {
  const script = document.currentScript;
  const staleMinutes = Number(script?.dataset.staleMinutes ?? "15");
  const FINISHED = new Set(["done", "error", "interrupted"]);
  // Requests in flight or waiting on the session, by `${action}\n${itemId}`.
  const open = new Map();
  let generatedAt = "";
  let timer;

  function key(action, itemId) {
    return `${action}\n${itemId}`;
  }

  function buttonsFor(action, itemId) {
    const matches = [];
    for (const button of document.querySelectorAll("button[data-action][data-item]")) {
      if (button.dataset.action === action && button.dataset.item === itemId) {
        matches.push(button);
      }
    }
    return matches;
  }

  function mark(action, itemId, state, note) {
    const busy = !FINISHED.has(state) && state !== "failed";
    for (const button of buttonsFor(action, itemId)) {
      button.dataset.state = state;
      button.disabled = busy;
      button.setAttribute("aria-busy", String(busy));
      button.title = note;
    }
  }

  function threadUrl() {
    const thread = document.querySelector("script[data-ah-thread]")?.dataset.ahThread;
    if (thread === undefined) {
      return undefined;
    }
    return new URL("request", new URL(thread, location.href));
  }

  function requestId(body) {
    if (typeof body?.request === "string") {
      return body.request;
    }
    if (typeof body?.request?.id === "string") {
      return body.request.id;
    }
    return undefined;
  }

  async function ask(action, itemId) {
    const k = key(action, itemId);
    if (open.has(k)) {
      return;
    }
    const url = threadUrl();
    if (url === undefined) {
      mark(action, itemId, "failed", "Not opened through ah");
      return;
    }
    open.set(k, { action, itemId, id: undefined });
    mark(action, itemId, "sending", "Sending");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "chat",
          text: `Dashboard request: ${action} ${itemId}`,
          args: { action, itemId },
        }),
      });
      if (!res.ok) {
        open.delete(k);
        mark(action, itemId, "failed", `Not sent: HTTP ${res.status}`);
        return;
      }
      const body = await res.json().catch(() => ({}));
      open.set(k, { action, itemId, id: requestId(body) });
      const held = body?.agentConnected === false;
      mark(
        action,
        itemId,
        held ? "held" : "sent",
        held ? "Held until the session connects" : "Sent",
      );
    } catch (error) {
      open.delete(k);
      mark(action, itemId, "failed", `Not sent: ${String(error)}`);
    }
  }

  // ah dispatches the thread snapshot on document; each request carries its latest status.
  document.addEventListener("ah-thread", (event) => {
    const requests = event.detail?.requests ?? [];
    const list = Array.isArray(requests) ? requests : Object.values(requests);
    for (const [k, entry] of open) {
      const request = list.find((r) => r?.id !== undefined && r.id === entry.id);
      if (request === undefined || typeof request.status !== "string") {
        continue;
      }
      if (FINISHED.has(request.status)) {
        open.delete(k);
      }
      mark(entry.action, entry.itemId, request.status, request.status);
    }
  });

  document.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    const action = button?.dataset.action;
    const itemId = button?.dataset.item;
    if (action === undefined || itemId === undefined) {
      return;
    }
    event.preventDefault();
    void ask(action, itemId);
  });

  function banner() {
    let el = document.querySelector("main > .dash-stale");
    if (el === null) {
      const main = document.querySelector("main");
      if (main === null) {
        return undefined;
      }
      el = document.createElement("div");
      el.className = "dash-stale";
      el.setAttribute("role", "status");
      el.style.cssText =
        "padding:8px 12px;margin:0 0 12px;border-radius:6px;background:#fff3cd;color:#5c4400";
      main.prepend(el);
    }
    return el;
  }

  function checkStale() {
    const at = Date.parse(generatedAt);
    const minutes = Number.isNaN(at) ? Number.POSITIVE_INFINITY : (Date.now() - at) / 60_000;
    const el = banner();
    if (el === undefined) {
      return;
    }
    if (minutes <= staleMinutes) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = Number.isFinite(minutes)
      ? `Data is ${Math.round(minutes)} minutes old. The generator may have stopped.`
      : "data.json has no generatedAt, so its age is unknown.";
  }

  async function load(render) {
    const res = await fetch("data.json", { cache: "no-store" });
    const data = await res.json();
    generatedAt = typeof data?.generatedAt === "string" ? data.generatedAt : "";
    checkStale();
    timer ??= setInterval(checkStale, 30_000);
    render(data);
    return data;
  }

  globalThis.dash = { load, ask };
})();
