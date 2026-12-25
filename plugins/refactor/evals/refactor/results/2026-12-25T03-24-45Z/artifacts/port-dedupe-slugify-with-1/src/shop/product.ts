import { slugify } from "../slug";
export const productUrl = (name: string, sku: string) => `/shop/${slugify(name, "shop")}-${sku}`;
