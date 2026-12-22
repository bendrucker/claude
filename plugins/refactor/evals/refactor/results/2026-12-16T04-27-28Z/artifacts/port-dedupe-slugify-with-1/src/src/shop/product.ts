import { slugify } from "../lib/slug";

export const productUrl = (name: string, sku: string) => `/shop/${slugify(name)}-${sku}`;
