import { DefaultEventPriority, NoEventPriority } from "react-reconciler/constants.js";

import { mark } from "../performance";
import type { TestHostConfig } from "./types";

let currentUpdatePriority: number = NoEventPriority;

export const schedulingHostConfig = {
  scheduleTimeout(fn: () => void, delay: number): ReturnType<typeof setTimeout> {
    const id = setTimeout(() => {
      mark("reconciler/scheduled timeout:start");
      fn();
      mark("reconciler/scheduled timeout:end");
    }, delay);
    mark("reconciler/scheduleTimeout", { id });
    return id;
  },

  cancelTimeout(id: ReturnType<typeof setTimeout>): void {
    mark("reconciler/cancelTimeout", { id });

    clearTimeout(id);
  },

  noTimeout: -1,

  supportsMicrotasks: true,

  scheduleMicrotask(fn: () => void): ReturnType<typeof queueMicrotask> {
    mark("reconciler/scheduleMicrotask");

    queueMicrotask(() => {
      mark("reconciler/scheduled microtask:start");
      fn();
      mark("reconciler/scheduled microtask:end");
    });
  },

  setCurrentUpdatePriority(priority: number) {
    mark("reconciler/setCurrentUpdatePriority", { priority });

    currentUpdatePriority = priority;
  },

  getCurrentUpdatePriority() {
    return currentUpdatePriority;
  },

  resolveUpdatePriority(): number {
    const priority = currentUpdatePriority || DefaultEventPriority;
    mark("reconciler/resolveUpdatePriority", { priority });

    return priority;
  },

  shouldAttemptEagerTransition() {
    mark("reconciler/shouldAttemptEagerTransition", { result: false });

    return false;
  },

  trackSchedulerEvent() {
    mark("reconciler/trackSchedulerEvent");
  },

  resolveEventType(): null {
    mark("reconciler/resolveEventType");

    return null;
  },

  resolveEventTimeStamp(): number {
    const timestamp = -1.1;
    mark("reconciler/resolveEventTimeStamp", { timestamp });

    return timestamp;
  },
} satisfies Partial<TestHostConfig>;
