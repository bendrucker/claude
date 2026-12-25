import { parseEnv } from "node:util";
export const parse = (text: string) => parseEnv(text) as Record<string, string>;
