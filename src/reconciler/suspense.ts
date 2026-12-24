import { mark } from "../performance";
import type { Container, Instance, Props, SuspendedState, TestHostConfig, Type } from "./types";

export const suspenseHostConfig = {
  maySuspendCommit(type: Type, _props: Props): boolean {
    mark("reconciler/maySuspendCommit", { type });

    return false;
  },

  maySuspendCommitOnUpdate(type: Type, _prevProps: Props, _nextProps: Props): boolean {
    mark("reconciler/maySuspendCommitOnUpdate", { type });

    return false;
  },

  maySuspendCommitInSyncRender(type: Type, _props: Props): boolean {
    mark("reconciler/maySuspendCommitInSyncRender", { type });

    return false;
  },

  preloadInstance(_instance: Instance, type: Type, _props: Props): boolean {
    mark("reconciler/preloadInstance", { type });

    return true;
  },

  startSuspendingCommit(): SuspendedState {
    mark("reconciler/startSuspendingCommit");
  },

  suspendInstance(_state: SuspendedState, _instance: Instance, type: Type, _props: Props) {
    mark("reconciler/suspendInstance", { type });
  },

  waitForCommitToBeReady(_state: SuspendedState, _timeoutOffset: number) {
    mark("reconciler/waitForCommitToBeReady");

    return null;
  },

  getSuspendedCommitReason(_state: SuspendedState, _rootContainer: Container): null {
    mark("reconciler/getSuspendedCommitReason");

    return null;
  },

  suspendOnActiveViewTransition(_suspendedState: SuspendedState, _rootContainer: Container) {
    mark("reconciler/suspendOnActiveViewTransition");
  },
} satisfies Partial<TestHostConfig>;
