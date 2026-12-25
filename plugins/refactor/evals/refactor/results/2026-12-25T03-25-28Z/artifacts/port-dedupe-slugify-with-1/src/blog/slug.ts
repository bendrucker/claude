import { slugify as sharedSlugify } from "../slugify";

// Turning on either option changes the URL of any published post whose title has an accent or edge punctuation.
export const slugify = (title: string): string =>
  sharedSlugify(title, { foldAccents: false, trimHyphens: false });
