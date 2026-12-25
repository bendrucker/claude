import { slugify } from "../slugify";
export const postUrl = (title: string, year: number) => `/blog/${year}/${slugify(title, "published-blog-url")}`;
