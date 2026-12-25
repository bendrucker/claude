export function tagFilter(tags: string[]): RegExp {
  const alternatives = tags.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(^|,)(${alternatives.join("|")})(,|$)`);
}
