import { slugify } from "../slugify";
export const anchor = (heading: string): string => slugify(heading, { punctuation: "drop" });
