function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function highlight(body: string, term: string): string {
  if (!term) return body;
  return body.replace(new RegExp(escapeRegex(term), "gi"), (m) => `<mark>${m}</mark>`);
}
