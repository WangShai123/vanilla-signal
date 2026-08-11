import type {
  ComputationNode,
  OwnerNode,
  ReactiveSource,
} from '../types/internal';
import type {
  SignalDevtoolsEvent,
  SignalDevtoolsHook,
  SignalGraphComputationNode,
  SignalGraphOwnerNode,
  SignalGraphSnapshot,
  SignalGraphSourceNode,
  SignalGraphTrigger,
} from '../types/public';

declare global {
  interface Window {
    __SIGNAL_DEVTOOLS__?: SignalDevtoolsHook;
  }
}

const sources = new Map<number, ReactiveSource>();
const computations = new Map<number, ComputationNode>();
const owners = new Map<number, OwnerNode>();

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
  sources.set(source.sourceId, source);
  bump();
  emit('source:create', { source: sourceSummary(source) });
}

export function updateSource(source: ReactiveSource): void {
  if (!source.sourceId) return;
  sources.set(source.sourceId, source);
  bump();
}

export function disposeSource(source: ReactiveSource): void {
  source.disposed = true;
  updateSource(source);
  emit('source:dispose', { source: sourceSummary(source) });
}

export function registerOwner(owner: OwnerNode): void {
  owners.set(owner.ownerId, owner);
  bump();
  emit('owner:create', { owner: ownerSummary(owner) });
}

export function updateOwner(owner: OwnerNode): void {
  owners.set(owner.ownerId, owner);
  bump();
}

export function disposeOwnerNode(owner: OwnerNode): void {
  owners.set(owner.ownerId, owner);
  bump();
  emit('owner:dispose', { owner: ownerSummary(owner) });
}

export function registerComputation(computation: ComputationNode): void {
  computations.set(computation.id, computation);
  bump();
  emit('computation:create', { computation: computationSummary(computation) });
}

export function updateComputation(computation: ComputationNode): void {
  computations.set(computation.id, computation);
  bump();
}

export function disposeComputationNode(computation: ComputationNode): void {
  computations.set(computation.id, computation);
  bump();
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
  const sourceNodes = Array.from(sources.values()).map(sourceSummary);
  const computationNodes = Array.from(computations.values()).map(
    computationSummary
  );
  const ownerNodes = Array.from(owners.values()).map(ownerSummary);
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

export const snapshot = getDevtoolsSnapshot;
