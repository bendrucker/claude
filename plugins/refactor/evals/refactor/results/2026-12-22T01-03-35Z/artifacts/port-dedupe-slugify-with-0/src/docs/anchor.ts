import { slugify } from "../slug";
export const anchor = (heading: string): string => slugify(heading, { style: "anchor" });
