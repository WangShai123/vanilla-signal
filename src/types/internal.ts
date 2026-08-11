import type {
  Computation,
  Equality,
  SignalDevtoolsHook,
  SignalGraphTrigger,
  SignalTuple,
} from './public';

export type AnyFn = (...args: any[]) => any;

export interface OwnerNode {
  ownerId: number;
  type: string;
  name?: string;
  parent?: OwnerNode | null;
  owner?: OwnerNode | null;
  owned: any[];
  cleanups: Array<() => void>;
  disposed: boolean;
  errorHandler: ((error: any) => void) | null;
  [key: string]: any;
}

export interface ReactiveSource {
  sourceId?: number;
  sourceType?: 'signal' | 'memo' | 'store-key';
  name?: string;
  ownerId?: number | null;
  storeId?: number;
  key?: string;
  disposed?: boolean;
  observers?: Set<ComputationNode> | null;
  equals?: Equality<any>;
}

export interface ComputationNode extends OwnerNode, Computation {
  id: number;
  sourceId?: number;
  sourceType?: 'signal' | 'memo' | 'store-key';
  fn: (value: any) => any;
  owner: OwnerNode | null;
  storeId?: number;
  key?: string;
  sources: Set<ReactiveSource>;
  observers: Set<ComputationNode> | null;
  queued: boolean;
  running: boolean;
  state: number;
  initialized: boolean;
  value: any;
  priority: number;
  equals: Equality<any>;
  lastTrigger?: SignalGraphTrigger;
  dispose: () => void;
}

export interface ComputationOptions {
  type?: string;
  value?: any;
  priority?: number;
  equals?: Equality<any>;
  name?: string;
}

export interface StoreMeta {
  id: number;
  name?: string;
  readonly?: boolean;
  strictReadonly?: boolean;
  deps: Map<PropertyKey, SignalTuple<number>>;
}

export type DevtoolsHook = SignalDevtoolsHook;
