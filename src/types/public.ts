export type Equality<T = unknown> = (previous: T, next: T) => boolean;

export interface Disposable {
  dispose: () => void;
}

export type Accessor<T = unknown> = (() => T) & {
  peek?: () => T;
  toJSON?: () => T;
};

export type DisposableAccessor<T = unknown> = Accessor<T> & Disposable;
export type MemoAccessor<T = unknown> = DisposableAccessor<T>;

export type Setter<T = unknown> = (next: T | ((previous: T) => T)) => T;
export type SignalTuple<T = unknown> = [Accessor<T>, Setter<T>];
export type MaybeAccessor<T = unknown> = T | (() => T);
export type MaybeArray<T> = T | readonly T[];

export type Renderable =
  | Node
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly Renderable[]
  | (() => Renderable);

export type Component<P = Record<string, unknown>> = (props: P) => Renderable;

export interface DebugOptions {
  name?: string;
  debugName?: string;
}

export interface SignalOptions<T = unknown> extends DebugOptions {
  equals?: false | Equality<T>;
}

export interface EffectOptions extends DebugOptions {
  defer?: boolean;
  priority?: number;
}

export interface MemoOptions<T = unknown> extends SignalOptions<T> {
  defer?: boolean;
}

export interface Computation extends Disposable {
  id: number;
  type: string;
  disposed: boolean;
}

export interface RootController extends Disposable {
  run: <T = unknown>(fn: () => T) => T | undefined;
}

export interface ResourceState<T = unknown, E = Error> {
  data: T | undefined;
  latest: T | undefined;
  loading: boolean;
  error: E | null;
  isStale: boolean;
}

export interface ResourceAccessor<T = unknown, E = Error> extends Accessor<
  T | undefined
> {
  loading: () => boolean;
  error: () => E | null;
  latest: () => T | undefined;
}

export interface ResourceFetcherContext<S = unknown> {
  value: S;
  refetching: boolean;
  signal?: AbortSignal;
}

export type ResourceFetcher<T = unknown, S = undefined> = (
  value: S,
  context: ResourceFetcherContext<S>
) => T | Promise<T>;

export interface ResourceOptions<
  T = unknown,
  _S = unknown,
  E = Error,
> extends DebugOptions {
  initialValue?: T;
  loadingDelay?: number;
  suspense?: boolean;
  throwErrors?: boolean;
  source?: MaybeAccessor<_S>;
  onError?: (error: E) => void;
}

export interface ResourceControls<T = unknown, S = unknown, E = Error> {
  state: ResourceState<T, E>;
  mutate: (value: T | ((previous: T | undefined) => T)) => void;
  reload: (value?: S) => Promise<T>;
  refetch: (value?: S) => Promise<T>;
}

export interface ListOptions<T = unknown, K = unknown> extends DebugOptions {
  key?: (item: T, index: number) => K;
  fallback?: Renderable;
}

export interface StoreOptions extends DebugOptions {
  strictReadonly?: boolean;
}

export interface RawOptions {
  warn?: boolean;
}

export interface ForProps<T = unknown, K = unknown> extends ListOptions<T, K> {
  each: MaybeAccessor<readonly T[]>;
  children?:
    | Renderable
    | ((item: Accessor<T>, index: Accessor<number>) => Renderable);
}

export interface ShowProps<T = unknown> {
  when: MaybeAccessor<T>;
  children?: Renderable | ((value: NonNullable<T>) => Renderable);
  fallback?: Renderable;
}

export interface LazyProps extends Pick<
  IntersectionObserverInit,
  'root' | 'rootMargin'
> {
  when?: MaybeAccessor<boolean>;
  threshold?: number;
  children: Accessor<Renderable>;
}

export interface LoadingProps {
  children: Accessor<Renderable | PromiseLike<Renderable>>;
  fallback?: Renderable;
  errored?: Renderable | ((error: unknown) => Renderable);
}

type StoreLeaf =
  | Date
  | RegExp
  | Map<unknown, unknown>
  | Set<unknown>
  | WeakMap<object, unknown>
  | WeakSet<object>
  | Promise<unknown>;

export type DeepReadonly<T> = T extends (...args: any[]) => unknown
  ? T
  : T extends StoreLeaf
    ? T
    : T extends readonly (infer Item)[]
      ? ReadonlyArray<DeepReadonly<Item>>
      : T extends object
        ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
        : T;

export type UnwrapStore<T> = T extends (...args: any[]) => unknown
  ? T
  : T extends StoreLeaf
    ? T
    : T extends readonly (infer Item)[]
      ? UnwrapStore<Item>[]
      : T extends object
        ? { -readonly [Key in keyof T]: UnwrapStore<T[Key]> }
        : T;

export type AccessorValue<T> = T extends () => infer Value ? Value : T;
export type WatchValue<Source> = Source extends readonly unknown[]
  ? { readonly [Key in keyof Source]: AccessorValue<Source[Key]> }
  : AccessorValue<Source>;

export interface ElementProps<T extends Element = Element> {
  children?: Renderable;
  class?: MaybeAccessor<string | null | undefined>;
  className?: MaybeAccessor<string | null | undefined>;
  classList?: MaybeAccessor<Record<string, MaybeAccessor<boolean>>>;
  ref?: ((element: T) => void) | { current?: T | null };
  style?: MaybeAccessor<
    | string
    | Partial<CSSStyleDeclaration>
    | Record<string, MaybeAccessor<unknown>>
  >;
  [key: `on${string}`]: ((event: Event) => void) | undefined;
  [name: string]: unknown;
}

export interface SignalDevtoolsEvent<T extends string = string> {
  type: T;
  timestamp: number;
  payload: Record<string, unknown>;
}

export interface SignalDevtoolsHook {
  enabled?: boolean;
  emit?: (event: SignalDevtoolsEvent) => void;
  snapshot?: () => SignalGraphSnapshot;
}

export interface SignalGraphSourceNode {
  id: number;
  type: 'signal' | 'memo' | 'store-key';
  name?: string;
  ownerId?: number | null;
  storeId?: number;
  key?: string;
  observers: number[];
  disposed?: boolean;
}

export interface SignalGraphComputationNode {
  id: number;
  type: string;
  name?: string;
  ownerId?: number | null;
  sources: number[];
  observers: number[];
  disposed: boolean;
  lastTrigger?: SignalGraphTrigger;
}

export interface SignalGraphOwnerNode {
  id: number;
  type: string;
  name?: string;
  parentId?: number | null;
  ownedIds: number[];
  disposed: boolean;
  path: string;
}

export interface SignalGraphDependency {
  sourceId: number;
  computationId: number;
}

export interface SignalGraphTrigger {
  sourceId?: number;
  sourceType?: string;
  name?: string;
  key?: string;
  storeId?: number;
}

export interface SignalGraphSnapshot {
  version: number;
  sources: SignalGraphSourceNode[];
  computations: SignalGraphComputationNode[];
  owners: SignalGraphOwnerNode[];
  dependencies: SignalGraphDependency[];
}
