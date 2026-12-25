import { slugify } from "../slugify";

export const anchor = (heading: string): string =>
  slugify(heading, { foldAccents: false, trimDashes: false, punctuation: "drop" });
