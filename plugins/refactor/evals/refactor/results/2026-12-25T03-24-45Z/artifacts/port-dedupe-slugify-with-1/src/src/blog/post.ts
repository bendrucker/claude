import { slugify } from "../slug";
export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title, "blog")}`;
