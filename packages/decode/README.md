# @bendrucker/claude-decode

Parse and validate JSON against a [Zod](https://zod.dev) schema. A failure throws a `DecodeError` that says where the input came from, shows the offending path, and previews malformed text. The package is published as TypeScript source and runs under Bun.

```ts
import { decodeFile, decodeJson, decodeStdin } from "@bendrucker/claude-decode";
import { z } from "zod";

const Config = z.object({ name: z.string() });

const config = await decodeFile(Config, "config.json");
const input = await decodeStdin(Config, "my-hook stdin");
const parsed = decodeJson(Config, text, "API response");
```

## Functions

- `decode(schema, value, source)` validates an already-parsed value.
- `decodeJson(schema, text, source)` parses JSON text and validates it.
- `decodeJsonLines(schema, text, source)` validates each record of newline-delimited JSON and skips blank lines. A failure reports the line number.
- `decodeFile(schema, path)` and `decodeFileLines(schema, path)` read a file and report its path in a failure.
- `decodeStdin(schema, source?)` reads stdin.

## Types

`Json` is any value `JSON.parse` can return, and `JsonObject` is a parsed object keyed by property name.
