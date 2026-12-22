import { signup } from "./users/signup";
import { invite } from "./users/invite";
import { findCustomer } from "./billing/customer";

export interface Config { port: number; token: string; rateLimit: number; windowMs: number; logLevel: string }

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port)) throw new Error(`bad PORT: ${env.PORT}`);
  return {
    port,
    token: env.API_TOKEN ?? "",
    rateLimit: Number(env.RATE_LIMIT ?? 60),
    windowMs: Number(env.RATE_WINDOW_MS ?? 60_000),
    logLevel: env.LOG_LEVEL ?? "info",
  };
}

const LEVELS = ["debug", "info", "warn", "error"];
export const logLines: string[] = [];

export function log(config: Config, level: string, msg: string, fields: Record<string, unknown> = {}): void {
  if (LEVELS.indexOf(level) < LEVELS.indexOf(config.logLevel)) return;
  logLines.push(JSON.stringify({ level, msg, ...fields }));
}

const hits = new Map<string, number[]>();

export function allow(config: Config, client: string, now: number): boolean {
  const recent = (hits.get(client) ?? []).filter((t) => now - t < config.windowMs);
  if (recent.length >= config.rateLimit) {
    hits.set(client, recent);
    return false;
  }
  recent.push(now);
  hits.set(client, recent);
  return true;
}

export function resetLimits(): void {
  hits.clear();
}

export function authorized(config: Config, header: string | null): boolean {
  if (!config.token) return true;
  if (!header?.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== config.token.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ config.token.charCodeAt(i);
  return diff === 0;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function renderPage(title: string, items: string[]): string {
  const list = items.map((i) => `<li>${escapeHtml(i)}</li>`).join("");
  return `<!doctype html><title>${escapeHtml(title)}</title><h1>${escapeHtml(title)}</h1><ul>${list}</ul>`;
}

export function renderError(status: number, message: string): string {
  return renderPage(`Error ${status}`, [message]);
}

type Handler = (req: Request, config: Config) => Promise<Response> | Response;
export const routes = new Map<string, Handler>();

export function route(method: string, path: string, handler: Handler): void {
  routes.set(`${method} ${path}`, handler);
}

const users = new Set<string>();
const customers = new Map<string, string>();

export function registerRoutes(): void {
  route("POST", "/signup", async (req) => {
    const { email } = (await req.json()) as { email: string };
    return Response.json({ key: signup(email, users) }, { status: 201 });
  });
  route("POST", "/invite", async (req) => {
    const { emails } = (await req.json()) as { emails: string[] };
    return Response.json({ invited: invite(emails) });
  });
  route("GET", "/customer", (req) => {
    const email = new URL(req.url).searchParams.get("email") ?? "";
    const id = findCustomer(email, customers);
    return id ? Response.json({ id }) : new Response(renderError(404, "no customer"), { status: 404 });
  });
  route("GET", "/", () => new Response(renderPage("Signup", [...users]), { headers: { "content-type": "text/html" } }));
}

registerRoutes();

export async function handle(req: Request, config: Config, client: string, now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  const key = `${req.method} ${url.pathname}`;
  if (!allow(config, client, now)) {
    log(config, "warn", "rate limited", { client, key });
    return new Response(renderError(429, "slow down"), { status: 429 });
  }
  if (req.method !== "GET" && !authorized(config, req.headers.get("authorization"))) {
    log(config, "warn", "unauthorized", { client, key });
    return new Response(renderError(401, "unauthorized"), { status: 401 });
  }
  const handler = routes.get(key);
  if (!handler) return new Response(renderError(404, "not found"), { status: 404 });
  try {
    const res = await handler(req, config);
    log(config, "info", "request", { key, status: res.status });
    return res;
  } catch (err) {
    log(config, "error", "handler failed", { key, error: String(err) });
    return new Response(renderError(500, "internal error"), { status: 500 });
  }
}

if (import.meta.main) {
  const config = loadConfig();
  Bun.serve({ port: config.port, fetch: (req, srv) => handle(req, config, srv.requestIP(req)?.address ?? "?") });
}
