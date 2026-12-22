import { slugify } from "../lib/slugify";

export const anchor = (heading: string): string => slugify(heading);
