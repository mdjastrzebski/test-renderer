import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { logger } from "./logger.ts";

const require = createRequire(import.meta.url);
const React = require("react");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const entriesBySelfReference = {
  esm: await import("test-renderer"),
  cjs: require("test-renderer"),
};

for (const [format, { createRoot }] of Object.entries(entriesBySelfReference)) {
  const root = createRoot();
  await React.act(async () => {
    root.render(React.createElement("div", { id: "root" }, "Hello"));
  });

  const { $$typeof: _$$typeof, ...json } = root.container.children[0].toJSON();
  assert.deepEqual(json, {
    type: "div",
    props: { id: "root" },
    children: ["Hello"],
  });

  await React.act(async () => {
    root.unmount();
  });

  logger.info(`${format}: ok`);
}
