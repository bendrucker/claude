import { checkShadowedPlugins } from "./managed";
import { runEntry, runValidation } from "./run";

runEntry(() =>
  runValidation({
    files: [
      ".claude/settings.json",
      "user/settings.json",
      "managed/settings.json",
      "platforms/remote/settings.json",
    ],
    schema: { overlay: "settings" },
    warnAdditional: true,
    successMessage: "All validations passed.",
    check: (files) => checkShadowedPlugins("managed/settings.json", files),
  }),
);
