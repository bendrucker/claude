import { statSync } from "node:fs";
import { parseSize, UsageError } from "./size";

let limit: number;
try {
  limit = parseSize(process.env.MAX_BODY ?? "1MB");
} catch (err) {
  if (!(err instanceof UsageError)) throw err;
  console.error(`notifier: ${err.message}`);
  process.exit(2);
}

const [command, file] = process.argv.slice(2);
if (command === "check" && file) {
  const size = statSync(file).size;
  if (size > limit) {
    console.log(`reject: ${size} bytes is over the ${limit} byte limit`);
    process.exit(1);
  }
  console.log(`accept: ${size} bytes`);
} else if (command === "serve") {
  Bun.serve({
    port: Number(process.env.PORT ?? 8080),
    async fetch(req) {
      const body = await req.arrayBuffer();
      if (body.byteLength > limit) return new Response("payload too large", { status: 413 });
      return new Response(null, { status: 202 });
    },
  });
} else {
  console.error("usage: notifier serve | check <file>");
  process.exit(2);
}
