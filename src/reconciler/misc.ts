import type ReactReconciler from "react-reconciler";

import { mark } from "../performance";
import { REACT_CONTEXT_TYPE } from "../test-utils/react-constants";
import type { Instance, TestHostConfig, TransitionStatus } from "./types";

export const miscHostConfig = {
  NotPendingTransition: null,
  HostTransitionContext: {
    $$typeof: REACT_CONTEXT_TYPE,
    Provider: null as unknown as ReactReconciler.ReactContext<TransitionStatus>,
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

    return (console[methodName as keyof Console] as (...args: unknown[]) => void).bind(
      console,
      ...args,
    );
  },
} satisfies Partial<TestHostConfig>;
