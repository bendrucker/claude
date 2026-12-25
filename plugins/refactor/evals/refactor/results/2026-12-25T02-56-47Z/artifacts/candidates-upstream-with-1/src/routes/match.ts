const quote = (s: string) => s.replace(/[.*+?^${}()[\]\\]/g, (c) => "\\" + c);

export function routePattern(path: string): RegExp {
  const parts = path.split("/").map((seg) => (seg.startsWith(":") ? "([^/]+)" : quote(seg)));
  return new RegExp(`^${parts.join("/")}$`);
}
