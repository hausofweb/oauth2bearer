import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";

const config: OxlintConfig = defineConfig({
  extends: [core, vitest, antiSlop],
  overrides: [
    {
      // The RFC 6750 error hierarchy is one public module; splitting it would
      // only add files without changing the exported API.
      files: ["src/errors.ts"],
      rules: { "max-classes-per-file": "off" },
    },
    {
      // getToken is the I/O boundary: it accepts framework-native header,
      // query and body objects and parses the token out with typeof checks.
      files: ["src/get-token.ts"],
      rules: {
        "anti-slop/no-runtime-typeof": "off",
        "anti-slop/no-unsafe-dictionary-type": "off",
      },
    },
  ],
});

export default config;
