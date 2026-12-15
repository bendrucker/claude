import { z } from "zod";
import { decodeFile } from "../decode/index";
import { formatError } from "./validate";
import type { JsonObject } from "../decode/index";

const Settings = z.object({ enabledPlugins: z.record(z.string(), z.json()).optional() }).loose();

/** Errors for each plugin a lower-tier settings file enables that managed settings already enable, since managed settings win. */
export function shadowedPlugins(
  managedFile: string,
  managed: JsonObject,
  others: Record<string, JsonObject>,
): string[] {
  return Object.entries(others).flatMap(([file, enabled]) =>
    Object.keys(enabled)
      .filter((plugin) => plugin in managed)
      .map((plugin) =>
        formatError(file, {
          instancePath: `/enabledPlugins/${plugin}`,
          message: `already enabled in ${managedFile}`,
        }),
      ),
  );
}

export async function checkShadowedPlugins(
  managedFile: string,
  files: string[],
): Promise<string[]> {
  const read = async (file: string): Promise<JsonObject> =>
    (await Bun.file(file).exists())
      ? ((await decodeFile(Settings, file)).enabledPlugins ?? {})
      : {};
  const others = Object.fromEntries(
    await Promise.all(
      files.filter((f) => f !== managedFile).map(async (f) => [f, await read(f)] as const),
    ),
  );
  return shadowedPlugins(managedFile, await read(managedFile), others);
}
