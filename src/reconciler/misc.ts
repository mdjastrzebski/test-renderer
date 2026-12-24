import { createContext } from "react";

import { mark } from "../performance";
import type { Instance, TestHostConfig, TransitionStatus } from "./types";

export const miscHostConfig = {
  NotPendingTransition: null,
  HostTransitionContext: createContext<TransitionStatus>(null),

  resetFormInstance(_form: Instance) {
    mark("reconciler/resetFormInstance");
  },

  requestPostPaintCallback(_callback: (endTime: number) => void) {
    mark("reconciler/requestPostPaintCallback");
  },

  bindToConsole(methodName: string, args: unknown[], _badgeName: string) {
    mark("reconciler/bindToConsole", { methodName });

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React only passes names of console methods, but types them as string
    return (console[methodName as keyof Console] as (...args: unknown[]) => void).bind(
      console,
      ...args,
    );
  },
} satisfies Partial<TestHostConfig>;
