import { mark } from "../performance";
import { instanceToJson } from "../to-json";
import type {
  Container,
  Instance,
  InstanceMeasurement,
  Props,
  RunningViewTransition,
  SuspendedState,
  TestHostConfig,
} from "./types";
import { deepEqual } from "./utils";

export const viewTransitionHostConfig = {
  applyViewTransitionName(
    _instance: Instance,
    _name: string,
    _className: string | null | undefined,
  ) {
    mark("reconciler/applyViewTransitionName");
  },

  restoreViewTransitionName(_instance: Instance, _props: Props) {
    mark("reconciler/restoreViewTransitionName");
  },

  cancelViewTransitionName(_instance: Instance, _name: string, _props: Props) {
    mark("reconciler/cancelViewTransitionName");
  },

  cancelRootViewTransitionName(_rootContainer: Container) {
    mark("reconciler/cancelRootViewTransitionName");
  },

  restoreRootViewTransitionName(_rootContainer: Container) {
    mark("reconciler/restoreRootViewTransitionName");
  },

  measureInstance(instance: Instance) {
    mark("reconciler/measureInstance");

    return instanceToJson(instance);
  },

  measureClonedInstance(instance: Instance) {
    mark("reconciler/measureClonedInstance");

    return instanceToJson(instance);
  },

  wasInstanceInViewport(_measurement: InstanceMeasurement) {
    mark("reconciler/wasInstanceInViewport");

    return true;
  },

  hasInstanceChanged(
    previousMeasurement: InstanceMeasurement,
    nextMeasurement: InstanceMeasurement,
  ) {
    mark("reconciler/hasInstanceChanged");

    return !deepEqual(previousMeasurement, nextMeasurement);
  },

  hasInstanceAffectedParent(
    _previousMeasurement: InstanceMeasurement,
    _nextMeasurement: InstanceMeasurement,
  ) {
    mark("reconciler/hasInstanceAffectedParent");

    return false;
  },

  // oxlint-disable-next-line max-params -- React calls this method with positional arguments
  startViewTransition(
    _suspendedState: SuspendedState | null,
    _rootContainer: Container,
    _transitionTypes: null | string[],
    flushMutationEffects: () => void,
    flushLayoutEffects: () => void,
    flushAfterMutationEffects: () => void,
    flushSpawnedWork: () => void,
    flushPassiveEffects: () => void,
    reportError: (error: unknown) => void,
    _onSuspend: ((reason: string) => void) | null,
    onFinish: (() => void) | null,
  ): RunningViewTransition {
    mark("reconciler/startViewTransition");

    let resolveFinished!: () => void;
    const finished = new Promise<void>((resolve) => {
      resolveFinished = resolve;
    });
    const transition: RunningViewTransition = { finished, resolveFinished, stopped: false };

    void Promise.resolve().then(() => {
      if (transition.stopped) {
        return;
      }

      try {
        flushMutationEffects();
        flushLayoutEffects();
        flushAfterMutationEffects();
        flushSpawnedWork();
        flushPassiveEffects();
      } catch (error) {
        reportError(error);
      } finally {
        onFinish?.();
        resolveFinished();
      }
    });

    return transition;
  },

  stopViewTransition(viewTransition: RunningViewTransition) {
    mark("reconciler/stopViewTransition");

    viewTransition.stopped = true;
    viewTransition.resolveFinished();
  },

  addViewTransitionFinishedListener(viewTransition: RunningViewTransition, listener: () => void) {
    mark("reconciler/addViewTransitionFinishedListener");

    void viewTransition.finished.then(listener);
  },

  createViewTransitionInstance(_name: string) {
    mark("reconciler/createViewTransitionInstance");

    return null;
  },
} satisfies Partial<TestHostConfig>;
