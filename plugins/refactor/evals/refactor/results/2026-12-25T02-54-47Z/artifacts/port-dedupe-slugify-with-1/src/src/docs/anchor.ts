import { slugify } from "../slug";

// Existing #fragment links depend on these options: "What's new?" is "whats-new", not "what-s-new".
export const anchor = (heading: string): string =>
  slugify(heading, { foldAccents: false, trimHyphens: false, punctuation: "drop" });
