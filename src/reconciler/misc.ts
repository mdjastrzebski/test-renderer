import type ReactReconciler from "react-reconciler";

import { mark } from "../performance";
import { REACT_CONTEXT_TYPE } from "../test-utils/react-constants";
import type { Instance, TestHostConfig, TransitionStatus } from "./types";

export const miscHostConfig = {
  NotPendingTransition: null,
  HostTransitionContext: {
    $$typeof: REACT_CONTEXT_TYPE,
    // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- same shape as in the React renderers, which never use this field
    Provider: null as unknown as ReactReconciler.ReactContext<TransitionStatus>,
    // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- same shape as in the React renderers, which never use this field
    Consumer: null as unknown as ReactReconciler.ReactConsumerType<TransitionStatus>,
    _currentValue: null,
    _currentValue2: null,
    _threadCount: 0,
  } satisfies ReactReconciler.ReactContext<TransitionStatus>,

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
