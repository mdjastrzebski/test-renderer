import node from "@callstack/oxlint-preset/node";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [node],
  env: node.env,
  ignorePatterns: ["dist/**", "coverage/**", "references/**", "*.config.{js,ts}"],
  rules: {
    "no-excuses/no-comments": ["error", { jsdoc: "public", entries: ["src/index.ts"] }],
    "quality/no-unsafe-dictionary-type": "off",
  },
  overrides: [{ files: ["scripts/**"], rules: { "no-console": "off" } }],
});
