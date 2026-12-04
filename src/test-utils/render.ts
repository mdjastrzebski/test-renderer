import type { PerformanceEntry } from "node:perf_hooks";
import type { ReactElement } from "react";
import { act as reactAct } from "react";

import { mark } from "../performance";
import type { Root } from "../renderer";
import type { TestElement } from "../test-element";

/** @internal */
export async function act<T>(callback: () => T | Promise<T>): Promise<T> {
  mark("act:start");
  const result = await reactAct(async () => {
    mark("act callback:start");
    const result = await callback();
    mark("act callback:end");
    return result;
  });
  mark("act:end");
  return result;
}

/** @internal */
export async function renderWithAct(root: Root, element: ReactElement) {
  await act(() => {
    root.render(element);
  });
}

/** @internal */
export async function unmountWithAct(root: Root) {
  await act(() => {
    root.unmount();
  });
}

/** @internal */
export function getRootInstance(renderer: Root): TestElement {
  const firstChild = renderer.container.children[0];
  if (typeof firstChild === "string") {
    throw new Error(`Root instance should not be text (got "${firstChild}")`);
  }

  if (firstChild.kind === "container") {
    throw new Error(`Root instance should be an element (got a container)`);
  }

  return firstChild;
}

/** @internal */
export function formatPerfEntries(entries: PerformanceEntry[]): string {
  const referenceTime = entries[0]?.startTime ?? 0;

  let result = "";
  for (const entry of entries) {
    const relativeTime = entry.startTime - referenceTime;
    if (entry.duration === 0) {
      result += `${relativeTime.toFixed(2)}ms: ${entry.name}${getEntryData(entry)}\n`;
    } else {
      result += `${relativeTime.toFixed(2)}ms (${entry.duration.toFixed(2)}ms): ${entry.name}${getEntryData(entry)}\n`;
    }
  }

  return result;
}

function getEntryData(entry: PerformanceEntry): string {
  if (!(entry instanceof PerformanceMark) && !(entry instanceof PerformanceMeasure)) {
    return "";
  }

  if (entry.detail == null) {
    return "";
  }

  if (typeof entry.detail !== "object") {
    return " " + JSON.stringify(entry.detail);
  }

  const entries = [];
  for (const [key, value] of Object.entries(entry.detail as Record<string, unknown>)) {
    entries.push(`${key}=${JSON.stringify(value)}`);
  }

  return ` (${entries.join(", ")})`;
}
