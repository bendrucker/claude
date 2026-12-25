import { formatDuration, parseDuration } from "./duration.ts";

try {
  console.log(formatDuration(parseDuration(process.argv[2] ?? "")));
} catch (e) {
  process.stderr.write(`duration: ${(e as Error).message}\n`);
  process.exit(2);
}
