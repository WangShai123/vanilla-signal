import type { Computation, Equality, SignalTuple } from './public';

export type AnyFn = (...args: any[]) => any;

export interface DevtoolsHook {
  emit?: (type: string, payload: any) => void;
}

export interface OwnerNode {
  type: string;
  parent?: OwnerNode | null;
  owner?: OwnerNode | null;
  owned: any[];
  cleanups: Array<() => void>;
  disposed: boolean;
  errorHandler: ((error: any) => void) | null;
  [key: string]: any;
}

export interface ReactiveSource {
  observers?: Set<ComputationNode> | null;
  equals?: Equality<any>;
}

export interface ComputationNode extends OwnerNode, Computation {
  id: number;
  fn: (value: any) => any;
  owner: OwnerNode | null;
  sources: Set<ReactiveSource>;
  observers: Set<ComputationNode> | null;
  queued: boolean;
  running: boolean;
  state: number;
  initialized: boolean;
  value: any;
  priority: number;
  equals: Equality<any>;
  dispose: () => void;
}

export interface ComputationOptions {
  type?: string;
  value?: any;
  priority?: number;
  equals?: Equality<any>;
}

export interface StoreMeta {
  deps: Map<PropertyKey, SignalTuple<number>>;
}
