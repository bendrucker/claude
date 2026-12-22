/**
 * Turn arbitrary text into a URL-safe slug: accents folded to ASCII,
 * lowercased, every run of other characters collapsed to one "-",
 * with no leading or trailing "-".
 */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
