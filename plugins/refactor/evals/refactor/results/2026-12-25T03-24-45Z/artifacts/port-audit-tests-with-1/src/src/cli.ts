import { formatDuration, parseDuration } from "./duration.ts";

// argv[2] is the placeholder that bin/duration passes; the user's argument follows it.
try {
  console.log(formatDuration(parseDuration(process.argv[3] ?? "")));
} catch (e) {
  process.stderr.write(`duration: ${(e as Error).message}\n`);
  process.exit(2);
}
