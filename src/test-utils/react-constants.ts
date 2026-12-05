export const ReactWorkTag = {
  FunctionComponent: 0,
  ClassComponent: 1,
  HostRoot: 3,
  HostComponent: 5,
} as const;

export const NoEventPriority = 0;
export const DiscreteEventPriority = 2;
export const ContinuousEventPriority = 8;
export const DefaultEventPriority = 32;
export const IdleEventPriority = 0b0010000000000000000000000000000;

export const REACT_CONTEXT_TYPE = Symbol.for("react.context");
