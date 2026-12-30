import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, URL } from "node:url";

const require = createRequire(import.meta.url);
const React = require("react");
const ts = require("typescript");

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

  console.log(`${format}: ok`);
}

const typeConsumerSource = `
import { createRoot, type Root, type TestInstance } from "test-renderer";
export const root: Root = createRoot();
export const container: TestInstance = root.container;
// @ts-expect-error
export const notAny: number = root.container;
`;

const { Node16, ESNext } = ts.ModuleKind;
const { Node16: Node16Resolution, Bundler } = ts.ModuleResolutionKind;

const typeConsumers = {
  "node16 esm": { extension: "mts", module: Node16, moduleResolution: Node16Resolution },
  "node16 cjs": { extension: "cts", module: Node16, moduleResolution: Node16Resolution },
  bundler: { extension: "ts", module: ESNext, moduleResolution: Bundler },
};

for (const [name, { extension, ...moduleOptions }] of Object.entries(typeConsumers)) {
  const diagnostics = checkTypes(`check-dist-consumer.${extension}`, moduleOptions);
  assert.equal(diagnostics, "", `Type errors in ${name} consumer:\n${diagnostics}`);

  console.log(`types (${name}): ok`);
}

function checkTypes(consumerName, moduleOptions) {
  const consumerPath = fileURLToPath(new URL(`../${consumerName}`, import.meta.url));
  const options = { ...moduleOptions, noEmit: true, strict: true, types: [] };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;

  host.fileExists = (path) => path === consumerPath || fileExists(path);
  host.readFile = (path) => (path === consumerPath ? typeConsumerSource : readFile(path));
  host.getSourceFile = (path, languageVersionOrOptions, ...rest) =>
    path === consumerPath
      ? ts.createSourceFile(path, typeConsumerSource, languageVersionOrOptions)
      : getSourceFile(path, languageVersionOrOptions, ...rest);

  const program = ts.createProgram([consumerPath], options, host);
  return ts.formatDiagnostics(ts.getPreEmitDiagnostics(program), host);
}
