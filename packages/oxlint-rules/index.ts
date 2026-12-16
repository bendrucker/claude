import { eslintCompatPlugin } from "@oxlint/plugins";

import { noModuleMockingRule } from "./no-module-mocking.ts";
import { noSilentCatchRule } from "./no-silent-catch.ts";
import { noTerminalWidthRule } from "./no-terminal-width.ts";

/** Repo-local Oxlint rules, registered as the `local` plugin in .oxlintrc.json. */
const plugin = eslintCompatPlugin({
  meta: { name: "local" },
  rules: {
    "no-module-mocking": noModuleMockingRule,
    "no-silent-catch": noSilentCatchRule,
    "no-terminal-width": noTerminalWidthRule,
  },
});

export default plugin;
