import type {
  ComputationNode,
  OwnerNode,
  ReactiveSource,
} from '@signal-types/internal';
import type {
  SignalDevtoolsEvent,
  SignalDevtoolsHook,
  SignalGraphComputationNode,
  SignalGraphOwnerNode,
  SignalGraphSnapshot,
  SignalGraphSourceNode,
  SignalGraphTrigger,
} from '@signal-types/public';

declare global {
  interface Window {
    __SIGNAL_DEVTOOLS__?: SignalDevtoolsHook;
  }
}

const sources = new Map<number, WeakRef<ReactiveSource>>();
const computations = new Map<number, WeakRef<ComputationNode>>();
const owners = new Map<number, WeakRef<OwnerNode>>();
const collect = new FinalizationRegistry<() => void>((remove) => remove());

let sourceId = 0;
let ownerId = 0;
let storeId = 0;
let version = 0;

function getHook(): SignalDevtoolsHook | null {
  return typeof window !== 'undefined'
    ? window.__SIGNAL_DEVTOOLS__ || null
    : null;
}

export function isDevtoolsEnabled(): boolean {
  const hook = getHook();
  return !!hook && hook.enabled !== false;
}

export function nextSourceId(): number {
  return ++sourceId;
}

export function nextOwnerId(): number {
  return ++ownerId;
}

export function nextStoreId(): number {
  return ++storeId;
}

function bump(): void {
  version++;
}

function remember<T extends object>(
  index: Map<number, WeakRef<T>>,
  id: number,
  node: T
): void {
  if (!index.has(id)) {
    index.set(id, new WeakRef(node));
    collect.register(node, () => {
      index.delete(id);
      bump();
    });
  }
  bump();
}

function liveNodes<T extends object>(index: Map<number, WeakRef<T>>): T[] {
  return Array.from(index.values()).flatMap((reference) => {
    const node = reference.deref();
    return node ? [node] : [];
  });
}

function eventOf(
  type: string | SignalDevtoolsEvent,
  payload: Record<string, unknown> = {}
): SignalDevtoolsEvent {
  if (typeof type !== 'string') return type;
  return {
    type,
    timestamp: Date.now(),
    payload,
  };
}

export function emit(
  type: string | SignalDevtoolsEvent,
  payload: Record<string, unknown> = {}
): void {
  const hook = getHook();
  if (!hook || hook.enabled === false || typeof hook.emit !== 'function')
    return;
  const event = eventOf(type, payload);

  try {
    hook.emit(event);
  } catch (error) {
    setTimeout(() => {
      throw error;
    }, 0);
  }
}

export function registerSource(source: ReactiveSource): void {
  if (!source.sourceId) source.sourceId = nextSourceId();
  if (!isDevtoolsEnabled()) return;
  updateSource(source);
  emit('source:create', { source: sourceSummary(source) });
}

export function updateSource(source: ReactiveSource): void {
  if (!source.sourceId || source.disposed || !isDevtoolsEnabled()) return;
  remember(sources, source.sourceId, source);
}

export function disposeSource(source: ReactiveSource): void {
  source.disposed = true;
  if (source.sourceId && sources.delete(source.sourceId)) bump();
  if (isDevtoolsEnabled())
    emit('source:dispose', { source: sourceSummary(source) });
}

export function registerOwner(owner: OwnerNode): void {
  if (!isDevtoolsEnabled()) return;
  updateOwner(owner);
  emit('owner:create', { owner: ownerSummary(owner) });
}

export function updateOwner(owner: OwnerNode): void {
  if (owner.disposed || !isDevtoolsEnabled()) return;
  remember(owners, owner.ownerId, owner);
}

export function disposeOwnerNode(owner: OwnerNode): void {
  if (owners.delete(owner.ownerId)) bump();
  if (isDevtoolsEnabled())
    emit('owner:dispose', { owner: ownerSummary(owner) });
}

export function registerComputation(computation: ComputationNode): void {
  if (!isDevtoolsEnabled()) return;
  updateComputation(computation);
  emit('computation:create', { computation: computationSummary(computation) });
}

export function updateComputation(computation: ComputationNode): void {
  if (computation.disposed || !isDevtoolsEnabled()) return;
  remember(computations, computation.id, computation);
}

export function disposeComputationNode(computation: ComputationNode): void {
  if (computations.delete(computation.id)) bump();
  disposeOwnerNode(computation);
  if (!isDevtoolsEnabled()) return;
  emit('computation:dispose', {
    computation: computationSummary(computation),
    ownerPath: ownerPath(computation),
  });
}

export function markComputationTrigger(
  computation: ComputationNode,
  trigger: SignalGraphTrigger
): void {
  computation.lastTrigger = trigger;
  updateComputation(computation);
}

export function sourceSummary(source: ReactiveSource): SignalGraphSourceNode {
  return {
    id: source.sourceId || 0,
    type: source.sourceType || 'signal',
    name: source.name,
    ownerId: source.ownerId ?? null,
    storeId: source.storeId,
    key: source.key,
    observers: Array.from(source.observers || []).map((node) => node.id),
    disposed: !!source.disposed,
  };
}

export function computationSummary(
  computation: ComputationNode
): SignalGraphComputationNode {
  return {
    id: computation.id,
    type: computation.type,
    name: computation.name,
    ownerId: computation.ownerId,
    sources: Array.from(computation.sources || [])
      .map((source) => source.sourceId)
      .filter((id): id is number => typeof id === 'number'),
    observers: Array.from(computation.observers || []).map((node) => node.id),
    disposed: !!computation.disposed,
    lastTrigger: computation.lastTrigger,
  };
}

export function ownerSummary(owner: OwnerNode): SignalGraphOwnerNode {
  return {
    id: owner.ownerId,
    type: owner.type,
    name: owner.name,
    parentId: owner.parent?.ownerId ?? null,
    ownedIds: owner.owned
      .map((node) => node?.ownerId)
      .filter((id): id is number => typeof id === 'number'),
    disposed: !!owner.disposed,
    path: ownerPath(owner),
  };
}

export function ownerPath(owner: OwnerNode | null | undefined): string {
  const parts: string[] = [];
  let cursor: OwnerNode | null | undefined = owner;

  while (cursor) {
    parts.push(cursor.name || cursor.type || 'owner');
    cursor = cursor.parent || cursor.owner || null;
  }

  return parts.reverse().join(' > ');
}

export function errorSummary(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return {
    message: String(error),
  };
}

export function getDevtoolsSnapshot(): SignalGraphSnapshot {
  const sourceNodes = liveNodes(sources).map(sourceSummary);
  const computationNodes = liveNodes(computations).map(computationSummary);
  const ownerNodes = liveNodes(owners).map(ownerSummary);
  const dependencies = computationNodes.flatMap((computation) =>
    computation.sources.map((sourceId) => ({
      sourceId,
      computationId: computation.id,
    }))
  );

  return {
    version,
    sources: sourceNodes,
    computations: computationNodes,
    owners: ownerNodes,
    dependencies,
  };
}
