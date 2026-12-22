import {
  computationSummary,
  disposeComputationNode,
  disposeOwnerNode,
  disposeSource,
  emit,
  errorSummary,
  isDevtoolsEnabled,
  markComputationTrigger,
  nextOwnerId,
  ownerPath,
  ownerSummary,
  registerComputation,
  registerOwner,
  registerSource,
  sourceSummary,
  updateComputation,
  updateOwner,
  updateSource,
} from '@devtools';
import type {
  ComputationNode,
  ComputationOptions,
  OwnerNode,
  ReactiveSource,
} from '@signal-types/internal';
import type {
  Accessor,
  WatchValue,
  Computation,
  DebugOptions,
  EffectOptions,
  Equality,
  MaybeAccessor,
  MemoAccessor,
  MemoOptions,
  RootController,
  SignalOptions,
  SignalTuple,
} from '@signal-types/public';

// 计算节点的状态常量：0 表示清洁（无待处理更新）
const CLEAN = 0;
// 计算节点的状态常量：1 表示过时（数据已变更，需要重新计算）
const CHECK = 1; // An upstream memo may have changed.
const STALE = 2;

// 当前正在执行的监听者（Listener），用于在读取信号时建立依赖关系
let Listener: ComputationNode | null = null;
// 当前所有者的上下文（Owner），用于管理副作用、清理函数和错误边界的作用域
let Owner: OwnerNode | null = null;
// 批量更新的嵌套深度，大于 0 时表示处于批量更新模式中，暂停立即刷新效应
let batchDepth: number = 0;
// 过渡（Transition）更新的嵌套深度，用于处理低优先级的状态更新
let transitionDepth: number = 0;
// 标记是否正在刷新副作用队列，防止重入导致无限循环
let flushing: boolean = false;
// 标记普通副作用队列是否已安排等待刷新
let effectFlushPending: boolean = false;
// 标记过渡副作用队列是否已安排等待刷新
let transitionFlushPending: boolean = false;
// 全局计算节点 ID 计数器，用于唯一标识每个副作用或记忆值
let computationId: number = 0;

// 待执行的普通副作用（Effect）队列，存储需要立即或高优先级更新的计算节点
const EFFECT_QUEUE = new Set<ComputationNode>();
// 待执行的过渡（Transition）副作用队列，存储低优先级、可延迟更新的计算节点
const TRANSITION_QUEUE = new Set<ComputationNode>();
const MEMO_QUEUE = new Set<ComputationNode>();
let flushingMemos = false;
// 一个已解析的 Promise 实例，用于在不支持 queueMicrotask 的环境中模拟微任务调度
const resolvedPromise = Promise.resolve();

function isDevelopmentRuntime(): boolean {
  const globalProcess = (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;
  return globalProcess?.env?.NODE_ENV === 'development';
}

function warnMissingOwner(api: 'onCleanup' | 'onMount'): void {
  if (!isDevelopmentRuntime()) return;

  const message = `[signal] ${api}() was called without an active owner. The callback is not lifecycle-bound; call it inside createRoot(), createScope(), createEffect(), or render().`;
  emit('lifecycle:missing-owner', { api, message });
  console.warn(message);
}

/**
 * 将任务添加到微任务队列中执行，以确保在当前同步代码执行完毕后尽快异步执行。
 * 优先使用原生的 queueMicrotask API，若不可用则回退到已解析的 Promise 的 then 方法。
 *
 * @param {Function} fn - 需要异步执行的回调函数。
 * @returns {void}
 */
function queueTask(fn: () => void): void {
  // 检查浏览器是否支持原生的 queueMicrotask API
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(fn);
  } else {
    // 回退方案：利用已解析 Promise 的 then 回调将任务推入微任务队列
    void resolvedPromise.then(fn);
    // resolvedPromise.then(fn).catch((err) => {
    //   console.error(err);
    // });
  }
}

/**
 * 检查给定的值是否为对象类型（排除 null）。
 *
 * @param {*} value - 需要检查的值。
 * @returns {boolean} 如果值是对象且不为 null，则返回 true；否则返回 false。
 */
export function isObject(value: unknown): value is object {
  return value !== null && typeof value === 'object';
}

/**
 * 判断给定的值是否可以被包装（wrappable）。
 *
 * 一个值被认为是可包装的，当且仅当它是：
 * - 一个数组，或者
 * - 一个纯对象（即其原型为 Object.prototype 或 null）
 *
 * @param {*} value - 需要检查的值
 * @returns {boolean} 如果值是可包装的则返回 true，否则返回 false
 */
export function isWrappable(
  value: unknown
): value is Record<PropertyKey, any> | any[] {
  // 非对象类型直接返回 false
  if (!isObject(value)) return false;

  // 数组被视为可包装
  if (Array.isArray(value)) return true;

  // 检查对象的原型是否为 Object.prototype 或 null（即纯对象）
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * 判断给定值是否为访问器（函数类型）。
 *
 * @param {*} value - 需要检查的任意类型值。
 * @returns {boolean} 如果值是函数类型则返回 true，否则返回 false。
 */
export function isAccessor<T = any>(value: unknown): value is () => T {
  return typeof value === 'function';
}

/**
 * 访问给定值，如果该值是访问器函数则执行它，否则直接返回原值。
 *
 * @param {*} value - 需要访问的值，可能是一个普通值或一个无参的访问器函数。
 * @returns {*} 如果 value 是访问器函数，则返回其执行结果；否则返回 value 本身。
 */
export function access<T = any>(value: MaybeAccessor<T>): T {
  return isAccessor(value) ? value() : value;
}

/**
 * 获取当前的 Owner 对象。
 *
 * @returns {Object} 返回全局或模块作用域中的 Owner 变量。
 */
export function getOwner(): OwnerNode | null {
  return Owner;
}

export function isTracking(): boolean {
  return Listener !== null && !Listener.disposed;
}

/**
 * 创建一个所有者对象，用于管理资源的生命周期和清理逻辑。
 *
 * @param {Object} parent - 父级所有者对象。如果提供且未 disposed，当前所有者将被添加到父级的 owned 列表中。
 * @param {string} [type='owner'] - 所有者的类型标识，默认为 'owner'。
 * @returns {Object} 新创建的所有者对象，包含类型、父引用、子所有者列表、清理函数列表、处置状态和错误处理器。
 */
function createOwner(
  parent: OwnerNode | null,
  type: string = 'owner',
  name?: string
): OwnerNode {
  // 初始化所有者对象，包含基本属性和状态
  const owner = {
    ownerId: nextOwnerId(),
    type,
    name,
    parent,
    owned: [],
    cleanups: [],
    disposed: false,
    errorHandler: null,
  };

  // 如果存在有效的父级所有者（未 disposed），将当前所有者注册为子节点
  if (parent && !parent.disposed) {
    parent.owned.push(owner);
    updateOwner(parent);
  }

  registerOwner(owner);
  return owner;
}

/**
 * 在指定的所有者上下文环境中执行给定的函数。
 *
 * 该函数会临时将全局 Owner 设置为传入的 owner，执行 fn，
 * 并在执行结束后恢复之前的 Owner 状态。
 * 如果 owner 已被处置（disposed），则直接返回 undefined 而不执行 fn。
 * 如果 fn 执行过程中抛出错误，则通过 handleError 处理；
 * 若 handleError 返回 false，则重新抛出错误，否则返回 undefined。
 *
 * @param {Object} owner - 执行上下文的所有者对象。若其 disposed 属性为真，则不执行 fn。
 * @param {Function} fn - 要在 owner 上下文中执行的无参函数。
 * @returns {*} 返回 fn 的执行结果；若 owner 已处置或错误被 handleError 吞没，则返回 undefined。
 */
export function runWithOwner<T = any>(
  owner: OwnerNode | null | undefined,
  fn: () => T
): T | undefined {
  // 如果所有者已被处置，则直接返回 undefined，避免在无效上下文中执行
  if (owner?.disposed) return undefined;

  // 保存当前的全局 Owner，以便后续恢复
  const prevOwner = Owner;
  // 将全局 Owner 临时切换为传入的 owner
  Owner = owner || null;
  try {
    // 在指定的 owner 上下文中执行函数
    return untrack(fn);
  } catch (error) {
    // 尝试处理执行过程中抛出的错误；若处理失败则重新抛出
    if (!handleError(error, owner)) throw error;
    return undefined;
  } finally {
    // 无论成功或失败，都恢复之前的全局 Owner 状态
    Owner = prevOwner;
  }
}

/**
 * 执行指定所有者关联的所有清理函数。
 * 该函数会从所有者的 cleanups 数组中移除并逆序执行所有清理回调，
 * 以确保资源释放的顺序与创建顺序相反。如果某个清理函数抛出异常，
 * 会捕获错误并发出 'cleanup:error' 事件，同时打印错误日志，
 * 防止单个清理失败影响后续清理函数的执行。
 *
 * @param {Object} owner - 拥有清理函数列表的对象，必须包含 cleanups 属性（数组）。
 * @returns {void}
 */
function runCleanups(owner: OwnerNode): void {
  // 原子性地取出所有待执行的清理函数，清空原数组
  const cleanups = owner.cleanups.splice(0);

  // 逆序遍历并执行清理函数，确保后注册的先执行（LIFO 顺序）
  for (let i = cleanups.length - 1; i >= 0; i--) {
    try {
      untrack(cleanups[i]);
    } catch (error) {
      // 捕获单个清理函数的异常，发出错误事件并记录日志，避免中断其余清理流程
      emit('cleanup:error', {
        owner: ownerSummary(owner),
        ownerPath: ownerPath(owner),
        error: errorSummary(error),
      });
      console.error('signal cleanup error:', error);
    }
  }
}

/**
 * 处置指定的所有者对象，释放其占用的资源并清理相关依赖。
 *
 * @param {Object} owner - 需要被处置的所有者对象。如果该对象为空或已被处置，则直接返回。
 * @returns {void}
 */
function disposeOwner(owner: OwnerNode | null | undefined): void {
  // 检查所有者是否存在以及是否已被处置，避免重复处理
  if (!owner || owner.disposed) return;
  owner.disposed = true;

  // 获取所有子拥有者并清空原数组，然后逆序遍历以递归处置每个子计算任务
  const owned = owner.owned.splice(0);
  for (let i = owned.length - 1; i >= 0; i--) {
    disposeComputation(owned[i]);
  }

  // 执行所有注册的清理函数
  runCleanups(owner);

  // 从父级结构中分离当前所有者
  detachFromParent(owner);

  // 发出所有者已处置的事件通知
  disposeOwnerNode(owner);
}

/**
 * 将指定所有者从其父级或所属容器中分离。
 *
 * @param {Object} owner - 需要被分离的所有者对象，该对象应包含 parent 或 owner 属性以定位其容器，且容器需拥有 owned 数组。
 * @returns {void}
 */
function detachFromParent(owner: any): void {
  // 确定所有者所在的父级容器，优先检查 parent 属性，其次检查 owner 属性
  const parent = owner?.parent || owner?.owner;
  if (!parent?.owned) return;

  // 在容器的 owned 列表中查找所有者的索引并将其移除
  const index = parent.owned.indexOf(owner);
  if (index >= 0) parent.owned.splice(index, 1);
}

/**
 * 处理错误事件，沿着所有者层级向上查找并执行错误处理函数。
 * 如果找到有效的错误处理函数则执行并返回 true；
 * 如果遍历完整个层级链仍未找到处理函数，则发出未处理错误事件并返回 false。
 *
 * @param {Error} error - 需要处理的错误对象。
 * @param {Object} [owner=Owner] - 错误处理的起始所有者对象，默认为全局 Owner。
 * @returns {boolean} - 如果错误被成功处理则返回 true，否则返回 false。
 */
function handleError(error: any, owner: OwnerNode | null = Owner): boolean {
  let cursor = owner;

  // 沿父级层级链向上遍历，寻找第一个定义了 errorHandler 函数的对象
  while (cursor) {
    if (typeof cursor.errorHandler === 'function') {
      cursor.errorHandler(error);
      return true;
    }
    cursor = cursor.parent || null;
  }

  // 若未找到任何错误处理函数，则发出未处理错误事件
  emit('error:unhandled', {
    owner: owner ? ownerSummary(owner) : null,
    ownerPath: ownerPath(owner),
    error: errorSummary(error),
  });
  return false;
}

/**
 * 根据配置选项获取用于比较两个值是否相等的函数。
 *
 * @param {Object} options - 配置选项对象。
 * @param {Function|boolean} [options.equals] - 自定义的相等性比较函数。
 *   - 如果设置为 `false`，则返回一个始终返回 `false` 的函数，表示任何值都不相等。
 *   - 如果未提供或为其他 falsy 值（除 false 外），则默认使用 `Object.is` 进行比较。
 *   - 如果提供了一个函数，则使用该函数作为比较逻辑。
 *
 * @returns {Function} 一个接受两个参数并返回布尔值的相等性比较函数。
 */
function equalsFromOptions<T = any>(options: SignalOptions<T>): Equality<T> {
  // 如果明确禁用相等性检查（equals === false），返回一个恒假函数
  if (options.equals === false) return () => false;

  // 使用提供的自定义比较函数，或回退到默认的 Object.is
  return options.equals || Object.is;
}

function debugName(options?: DebugOptions): string | undefined {
  return options?.debugName || options?.name;
}

/**
 * 追踪数据源与当前监听器之间的依赖关系。
 * 如果当前没有活跃的监听器或监听器已被销毁，则直接返回。
 * 否则，将当前监听器注册为指定数据源的观察者，并建立双向引用。
 *
 * @param {Object} source - 需要被追踪的数据源对象
 * @returns {void}
 */
function trackSource(source: ReactiveSource): void {
  // 若不存在全局监听器或监听器已销毁，则中止追踪
  if (!Listener || Listener.disposed) return;

  // 确保数据源上存在观察者集合，若不存在则初始化
  if (!source.observers) source.observers = new Set();

  // 避免重复注册：仅当当前监听器尚未订阅该数据源时，建立双向关联
  if (!source.observers.has(Listener)) {
    source.observers.add(Listener);
    Listener.sources.add(source);
    if (isDevtoolsEnabled()) {
      updateSource(source);
      updateComputation(Listener);
      emit('dependency:add', {
        source: sourceSummary(source),
        computation: computationSummary(Listener),
      });
    }
  }
}

/**
 * 通知指定源的所有观察者，将其标记为过时状态。
 * 如果源没有观察者或观察者集合为空，则直接返回。
 *
 * @param {Object} source - 包含观察者集合的源对象
 * @param {Set} source.observers - 观察者集合，每个观察者将被标记为 stale
 * @returns {void}
 */
function notifySource(source: ReactiveSource): void {
  // 如果没有观察者或观察者集合为空，则提前返回
  if (!source.observers || source.observers.size === 0) return;

  // 将观察者集合转换为数组以便遍历
  const observers = Array.from(source.observers);
  // 遍历所有观察者并标记为过时状态
  for (const observer of observers) {
    if (isDevtoolsEnabled()) {
      markComputationTrigger(observer, {
        sourceId: source.sourceId,
        sourceType: source.sourceType,
        name: source.name,
        key: source.key,
        storeId: source.storeId,
      });
    }
    markStale(observer);
  }
}

function markMemoDependents(node: ComputationNode): void {
  for (const observer of node.observers || []) {
    if (observer.type === 'memo' && observer.state === CLEAN) {
      observer.state = CHECK;
      markMemoDependents(observer);
    }
  }
}

function flushMemos(): void {
  if (flushingMemos || !MEMO_QUEUE.size) return;
  flushingMemos = true;
  const errors: unknown[] = [];
  try {
    for (const memo of MEMO_QUEUE) {
      MEMO_QUEUE.delete(memo);
      try {
        runMemo(memo);
      } catch (error) {
        errors.push(error);
      }
    }
  } finally {
    flushingMemos = false;
  }
  if (errors.length > 0) throw errors[0];
}

/**
 * 标记指定节点为过时状态，并触发相应的更新逻辑。
 *
 * @param {Object} node - 需要被标记的节点对象。如果节点为空或已销毁，则直接返回。
 * @returns {void}
 */
function markStale(node: ComputationNode | null | undefined): void {
  // 如果节点不存在或已被销毁，则提前退出
  if (!node || node.disposed) return;

  // 处理 memo 类型节点：标记为过时状态，并在存在观察者时立即执行
  if (node.type === 'memo') {
    // 如果已经是过时状态，则无需重复处理
    if (node.state === STALE) return;
    node.state = STALE;
    // 如果存在观察者，则运行 memo 计算以传播变化
    if (node.observers?.size) {
      markMemoDependents(node);
      MEMO_QUEUE.add(node);
    }
    return;
  }

  // 对于非 memo 节点，调度其重新计算
  scheduleComputation(node);
}

/**
 * 将一个计算节点加入合适的刷新队列。
 *
 * 如果当前处于 transition 中，节点会进入低优先级队列；否则进入普通 effect 队列。
 * 已销毁、为空或已经排队的节点会被忽略，避免重复调度。
 *
 * @param {Object} node - 需要重新执行的计算节点。
 * @returns {void}
 */
function scheduleComputation(node: ComputationNode | null | undefined): void {
  if (!node || node.disposed) return;
  if (node.queued && (transitionDepth > 0 || !TRANSITION_QUEUE.delete(node))) {
    return;
  }

  node.queued = true;
  if (transitionDepth > 0) {
    TRANSITION_QUEUE.add(node);
    scheduleTransitionFlush();
  } else {
    EFFECT_QUEUE.add(node);
    scheduleEffectFlush();
  }
}

/**
 * 安排普通副作用队列在微任务中刷新。
 *
 * 批处理期间、已经安排刷新或正在刷新时不会重复安排。
 *
 * @returns {void}
 */
function scheduleEffectFlush(): void {
  if (batchDepth > 0 || effectFlushPending || flushing || !EFFECT_QUEUE.size)
    return;
  effectFlushPending = true;
  queueTask(flushEffects);
}

/**
 * 安排 transition 队列在浏览器空闲时刷新。
 *
 * 优先使用 requestIdleCallback，让低优先级更新避开主交互路径；不支持时回退到 setTimeout。
 *
 * @returns {void}
 */
function scheduleTransitionFlush(): void {
  if (batchDepth > 0 || transitionFlushPending || !TRANSITION_QUEUE.size)
    return;
  transitionFlushPending = true;

  /**
   * @type {(callback: () => void) => void}
   */
  const schedule: (callback: () => void) => void =
    typeof requestIdleCallback === 'function'
      ? (callback) => {
          requestIdleCallback(callback, { timeout: 100 });
        }
      : (callback) => {
          setTimeout(callback, 0);
        };

  schedule(flushTransitions);
}

/**
 * 取出并排序一个计算队列。
 *
 * 队列会被清空，返回值按 priority 降序、id 升序排列，确保高优先级先执行且同优先级稳定。
 *
 * @param {Set<Object>} queue - 待处理的计算节点集合。
 * @returns {Object[]} 排序后的计算节点数组。
 */
function drainQueue(queue: Set<ComputationNode>): ComputationNode[] {
  const computations = Array.from(queue);
  queue.clear();
  computations.sort((a, b) => b.priority - a.priority || a.id - b.id);
  return computations;
}

function runQueue(queue: Set<ComputationNode>, errors: unknown[]): void {
  for (const computation of drainQueue(queue)) {
    computation.queued = false;
    if (computation.disposed) continue;
    try {
      runEffect(computation);
    } catch (error) {
      errors.push(error);
    }
  }
}

/**
 * 刷新普通副作用队列。
 *
 * 该函数带有重入保护和循环保护。刷新期间新加入的 effect 会在本轮继续消化，
 * 超过保护阈值时抛出错误，提示可能存在响应式循环。
 *
 * @returns {void}
 */
function flushEffects(): void {
  if (flushing) return;

  effectFlushPending = false;
  flushing = true;
  const errors: unknown[] = [];

  try {
    let guard = 0;
    while (EFFECT_QUEUE.size > 0) {
      if (++guard > 100000) {
        for (const computation of EFFECT_QUEUE) computation.queued = false;
        EFFECT_QUEUE.clear();
        throw new Error('Possible infinite reactive update loop');
      }

      runQueue(EFFECT_QUEUE, errors);
    }
  } finally {
    flushing = false;
    if (EFFECT_QUEUE.size > 0) scheduleEffectFlush();
  }
  if (errors.length > 0) throw errors[0];
}

/**
 * 刷新 transition 队列。
 *
 * transition 中收集到的计算会在一个 batch 内执行，避免每个低优先级更新都单独触发下游刷新。
 *
 * @returns {void}
 */
function flushTransitions(): void {
  transitionFlushPending = false;

  if (TRANSITION_QUEUE.size === 0) return;
  const errors: unknown[] = [];
  batch(() => runQueue(TRANSITION_QUEUE, errors));
  if (errors.length > 0) throw errors[0];
}

/**
 * 解除计算节点与其所有依赖源之间的订阅关系。
 *
 * 每次重新执行 computation 前都会清理旧依赖，随后在新的读取路径中重新建立依赖。
 *
 * @param {Object} computation - 需要清理依赖的计算节点。
 * @returns {void}
 */
function cleanupSources(computation: ComputationNode): void {
  const debug = isDevtoolsEnabled();
  computation.sources.forEach((source) => {
    source.observers?.delete(computation);
    if (debug) {
      updateSource(source);
      emit('dependency:remove', {
        source: sourceSummary(source),
        computation: computationSummary(computation),
      });
    }
  });
  computation.sources.clear();
  if (debug) updateComputation(computation);
}

/**
 * 创建 effect 或 memo 使用的计算节点。
 *
 * 计算节点同时也是 owner，可挂载子计算与清理函数；创建时会自动绑定到当前 Owner。
 *
 * @param {Function} fn - 计算函数，执行时会接收上一次计算值。
 * @param {Object} [options={}] - 计算节点配置。
 * @param {string} [options.type='effect'] - 节点类型，常见值为 effect 或 memo。
 * @param {*} [options.value] - 初始缓存值。
 * @param {number} [options.priority=0] - 调度优先级。
 * @param {Function} [options.equals=Object.is] - memo 值比较函数。
 * @returns {Object} 新创建的计算节点。
 */
function createComputation(
  fn: (value: any) => any,
  options: ComputationOptions = {}
): ComputationNode {
  const owner = Owner;
  const computation: ComputationNode = {
    id: ++computationId,
    ownerId: nextOwnerId(),
    type: options.type || 'effect',
    name: options.name,
    sourceType: options.type === 'memo' ? 'memo' : undefined,
    fn,
    owner,
    parent: owner,
    owned: [],
    cleanups: [],
    sources: new Set<ReactiveSource>(),
    observers: options.type === 'memo' ? new Set<ComputationNode>() : null,
    disposed: false,
    queued: false,
    running: false,
    state: STALE,
    initialized: false,
    value: options.value,
    priority: options.priority || 0,
    equals: options.equals || Object.is,
    errorHandler: null,
    dispose() {
      disposeComputation(computation);
    },
  };

  if (owner && !owner.disposed) {
    owner.owned.push(computation);
    updateOwner(owner);
  }

  registerOwner(computation);
  registerComputation(computation);
  if (computation.type === 'memo') registerSource(computation);
  return computation;
}

/**
 * 销毁计算节点并释放其依赖、子节点和清理函数。
 *
 * 销毁后节点会从所有调度队列和父 owner 中移除，后续通知不会再触发它。
 *
 * @param {Object} computation - 需要销毁的计算节点。
 * @returns {void}
 */
function disposeComputation(computation: any): void {
  if (!computation || computation.disposed) return;

  computation.disposed = true;
  computation.queued = false;
  EFFECT_QUEUE.delete(computation);
  TRANSITION_QUEUE.delete(computation);
  MEMO_QUEUE.delete(computation);

  if (computation.sources) cleanupSources(computation);

  const owned = computation.owned?.splice(0) || [];
  for (let i = owned.length - 1; i >= 0; i--) {
    disposeComputation(owned[i]);
  }

  runCleanups(computation);
  computation.observers?.clear();
  detachFromParent(computation);
  if (computation.sourceId) disposeSource(computation);
  disposeComputationNode(computation);
}

/**
 * 在依赖收集上下文中执行计算节点。
 *
 * 执行前会清理旧依赖和子资源，执行期间将 Listener 与 Owner 指向该节点，
 * 从而让 signal/store 读取自动订阅到当前计算。
 *
 * @param {Object} computation - 要运行的计算节点。
 * @returns {*} 计算函数返回的新值。
 */
function runComputation(computation: ComputationNode): any {
  if (computation.disposed) return computation.value;
  if (computation.running) {
    throw new Error('Circular dependency detected in reactive computation');
  }

  cleanupSources(computation);
  disposeOwnedAndCleanups(computation);

  const prevListener = Listener;
  const prevOwner = Owner;
  Listener = computation;
  Owner = computation;
  computation.running = true;

  try {
    const next = computation.fn(computation.value);
    computation.value = next;
    computation.initialized = true;
    computation.state = CLEAN;
    if (isDevtoolsEnabled()) {
      updateComputation(computation);
      emit('computation:run', {
        computation: computationSummary(computation),
        ownerPath: ownerPath(computation),
      });
    }
    return next;
  } catch (error) {
    computation.state = CLEAN;
    emit('computation:error', {
      computation: computationSummary(computation),
      ownerPath: ownerPath(computation),
      error: errorSummary(error),
    });
    if (!handleError(error, computation)) throw error;
    return computation.value;
  } finally {
    computation.running = false;
    Listener = prevListener;
    Owner = prevOwner;
  }
}

/**
 * 销毁 owner 下的子计算并执行其清理函数。
 *
 * 用于 computation 重跑前重置上一次运行期间创建的嵌套资源。
 *
 * @param {Object} owner - 需要清理子资源的 owner。
 * @returns {void}
 */
function disposeOwnedAndCleanups(owner: OwnerNode): void {
  const owned = owner.owned.splice(0);
  for (let i = owned.length - 1; i >= 0; i--) {
    disposeComputation(owned[i]);
  }
  runCleanups(owner);
}

/**
 * 执行 effect 类型计算节点。
 *
 * 该函数主要作为语义包装，便于调度层区分 effect 与 memo 的运行入口。
 *
 * @param {Object} computation - effect 计算节点。
 * @returns {void}
 */
function runEffect(computation: ComputationNode): void {
  runComputation(computation);
}

/**
 * 执行 memo 类型计算节点并在值变化时通知观察者。
 *
 * memo 会缓存计算结果，只有处于 STALE 状态时才重新计算。
 *
 * @param {Object} computation - memo 计算节点。
 * @returns {*} memo 的当前缓存值。
 */
function runMemo(computation: ComputationNode): any {
  if (computation.disposed || computation.state === CLEAN)
    return computation.value;

  if (computation.state === CHECK) {
    for (const source of computation.sources) {
      if (source.sourceType === 'memo') runMemo(source as ComputationNode);
      if (computation.state !== CHECK) break;
    }
    if (computation.state === CHECK) {
      computation.state = CLEAN;
      return computation.value;
    }
  }
  const previous = computation.value;
  const hadValue = computation.initialized;
  const next = runComputation(computation);
  const changed = !hadValue || !computation.equals(previous, next);

  if (hadValue && changed) {
    notifySource(computation);
  }

  return computation.value;
}

/* ======================
 * Core APIs
 * ====================== */

export function createSignal<T = any>(
  initial: T,
  options: SignalOptions<T> = {}
): SignalTuple<T> {
  let value = initial;
  const signal: ReactiveSource = {
    sourceType: 'signal',
    name: debugName(options),
    ownerId: Owner?.ownerId ?? null,
    observers: new Set<ComputationNode>(),
    equals: equalsFromOptions(options),
  };
  registerSource(signal);

  function read(): T {
    trackSource(signal);
    return value;
  }

  function write(next: T | ((previous: T) => T)): T {
    const nextValue =
      typeof next === 'function' ? (next as (previous: T) => T)(value) : next;
    if (signal.equals?.(value, nextValue)) return value;

    const previous = value;
    value = nextValue;
    if (isDevtoolsEnabled()) {
      updateSource(signal);
      emit('source:update', {
        source: sourceSummary(signal),
        previous,
        next: nextValue,
      });
    }
    notifySource(signal);
    if (batchDepth === 0) flushMemos();
    return value;
  }

  (read as Accessor<T>).peek = () => value;
  (read as Accessor<T>).toJSON = () => value;
  (read as any).__source = signal;

  return [read as Accessor<T>, write];
}

export function setAccessorDevtoolsInfo(
  accessor: unknown,
  info: Partial<ReactiveSource>
): void {
  const source = (accessor as { __source?: ReactiveSource })?.__source;
  if (!source) return;
  Object.assign(source, info);
  updateSource(source);
}

/**
 * 创建一个响应式副作用。
 *
 * effect 会立即执行一次并自动追踪执行期间读取的 signal/store；依赖变化后会被重新调度。
 *
 * @param {Function} fn - 副作用函数。
 * @param {Object} [options={}] - effect 配置。
 * @param {boolean} [options.defer=false] - 是否延迟首次执行。
 * @param {number} [options.priority=0] - 调度优先级。
 * @returns {Object} 可 dispose 的计算节点。
 */
export function createEffect(
  fn: (value?: any) => any,
  options: EffectOptions = {}
): Computation {
  const computation = createComputation(fn, {
    type: 'effect',
    priority: options.priority || 0,
    name: debugName(options),
  });

  if (options.defer) {
    scheduleComputation(computation);
  } else {
    try {
      runEffect(computation);
    } catch (error) {
      disposeComputation(computation);
      throw error;
    }
  }

  return computation;
}

/**
 * 创建带缓存的派生值。
 *
 * memo 只在依赖变化后重新计算，并在缓存值变化时通知读取它的下游计算。
 *
 * @param {Function} fn - 派生计算函数。
 * @param {*} [initial] - 初始缓存值；也可传 options 对象。
 * @param {Object} [options={}] - memo 配置。
 * @returns {Function} memo 读取函数。
 */
export function createMemo<T>(
  fn: (previous?: T) => T,
  initial?: T | MemoOptions<T>,
  options: MemoOptions<T> = {}
): MemoAccessor<T> {
  if (
    arguments.length === 2 &&
    initial &&
    typeof initial === 'object' &&
    !Array.isArray(initial) &&
    (Object.prototype.hasOwnProperty.call(initial, 'equals') ||
      Object.prototype.hasOwnProperty.call(initial, 'defer') ||
      Object.prototype.hasOwnProperty.call(initial, 'name') ||
      Object.prototype.hasOwnProperty.call(initial, 'debugName'))
  ) {
    options = initial as MemoOptions<T>;
    initial = undefined;
  }

  const computation = createComputation(fn, {
    type: 'memo',
    value: initial,
    equals: equalsFromOptions(options),
    name: debugName(options),
  });

  if (!options.defer) {
    try {
      runMemo(computation);
    } catch (error) {
      disposeComputation(computation);
      throw error;
    }
  }

  function read(): T {
    if (computation.state !== CLEAN) runMemo(computation);
    trackSource(computation);
    return computation.value;
  }

  (read as MemoAccessor<T>).peek = () => computation.value;
  (read as MemoAccessor<T>).dispose = () => disposeComputation(computation);

  return read as MemoAccessor<T>;
}

/**
 * 监听一个或多个数据源，并在源值变化时调用回调。
 *
 * 回调通过 untrack 执行，因此回调内部读取的其它 signal 不会成为 watch 依赖。
 *
 * @param {Function|Function[]} source - 单个访问器或访问器数组。
 * @param {Function} fn - 变化回调，接收新值和旧值。
 * @param {Object} [options={}] - watch 配置。
 * @param {boolean} [options.defer=false] - 是否跳过首次回调。
 * @returns {Object} 底层 effect 计算节点。
 */
export function createWatch<const Source>(
  source: Source,
  fn: (
    next: WatchValue<Source>,
    previous: WatchValue<Source> | undefined
  ) => void,
  options: EffectOptions = {}
): Computation {
  const isTuple = Array.isArray(source);
  const sources: MaybeAccessor<unknown>[] = isTuple ? [...source] : [source];
  let previous: WatchValue<Source> | undefined;
  let initialized: boolean = false;

  return createEffect(
    () => {
      const values = sources.map((item) => access(item));
      const next = (isTuple ? values : values[0]) as WatchValue<Source>;

      if (!initialized) {
        initialized = true;
        if (options.defer) {
          previous = next;
          return;
        }

        untrack(() => fn(next, previous));
        previous = next;
        return;
      }

      untrack(() => fn(next, previous));
      previous = next;
    },
    { ...options, debugName: debugName(options) || 'watch' }
  );
}

/**
 * 创建选择器函数，用于快速判断某个 key 是否等于当前选中值。
 *
 * 常用于列表项选中状态，只让匹配项和取消匹配项更新。
 *
 * @param {Function|*} source - 当前选中值或其访问器。
 * @param {Function} [equals=Object.is] - key 比较函数。
 * @returns {Function} 接收 key 并返回是否匹配的函数。
 */
export function createSelector<T = any>(
  source: MaybeAccessor<T>,
  equals: (a: any, b: any) => boolean = Object.is
): (key: T) => boolean {
  const selected = createMemo(() => access(source));
  return (key) => equals(selected(), key);
}

/**
 * 批量执行多次状态更新。
 *
 * batch 内的更新会推迟队列刷新，直到最外层 batch 结束后统一调度。
 *
 * @param {Function} fn - 批处理函数。
 * @returns {*} fn 的返回值。
 */
export function batch<T = any>(fn: () => T): T {
  batchDepth++;
  try {
    return fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) {
      try {
        flushMemos();
      } finally {
        scheduleEffectFlush();
        scheduleTransitionFlush();
      }
    }
  }
}

/**
 * 在不收集依赖的环境中执行函数。
 *
 * 适合在 effect/watch 中读取辅助状态，但不希望这些读取触发重跑。
 *
 * @param {Function} fn - 要执行的函数。
 * @returns {*} fn 的返回值。
 */
export function untrack<T = any>(fn: () => T): T {
  const prevListener = Listener;
  Listener = null;
  try {
    return fn();
  } finally {
    Listener = prevListener;
  }
}

/**
 * 同步刷新普通 effect 队列。
 *
 * 如果传入函数，会先在 batch 中执行该函数，再立即刷新普通队列。
 *
 * @param {Function} [fn] - 可选的同步更新函数。
 * @returns {*} fn 的返回值。
 */
export function flushSync<T = any>(fn?: () => T): T | undefined {
  const result = fn ? batch(fn) : undefined;
  flushEffects();
  return result;
}

/**
 * 在 transition 上下文中执行低优先级更新。
 *
 * transition 内被触发的计算会进入 transition 队列，稍后在空闲时刷新。
 *
 * @param {Function} fn - transition 回调。
 * @returns {*} fn 的返回值。
 */
export function startTransition<T = any>(fn: () => T): T {
  transitionDepth++;
  try {
    return fn();
  } finally {
    try {
      if (transitionDepth === 1) flushMemos();
    } finally {
      transitionDepth--;
      if (transitionDepth === 0 && batchDepth === 0) scheduleTransitionFlush();
    }
  }
}

/* ======================
 * Lifecycle
 * ====================== */

export function onCleanup<T extends () => void>(fn: T): T {
  if (!Owner) {
    warnMissingOwner('onCleanup');
    return fn;
  }
  Owner.cleanups.push(fn);
  return fn;
}

/**
 * 在当前同步执行结束后的微任务中运行挂载回调。
 *
 * 回调会尝试恢复创建它时的 Owner 上下文，若 owner 已销毁则不会执行。
 *
 * @param {Function} fn - 挂载回调。
 * @returns {void}
 */
export function onMount(fn: () => void): void {
  const owner = Owner;
  if (!owner) warnMissingOwner('onMount');
  queueTask(() => {
    if (!owner || !owner.disposed) runWithOwner(owner, fn);
  });
}

/**
 * 创建一个可手动 dispose 的响应式作用域。
 *
 * 作用域可用于将若干 effect、memo 和清理函数绑定到同一个生命周期。
 *
 * @param {Function} [fn] - 创建作用域后立即执行的函数。
 * @returns {Object} 包含 result、dispose 和 run 的作用域对象。
 */
export function createScope<T = any>(
  fn?: () => T,
  options: DebugOptions = {}
): {
  result: T | undefined;
  dispose: () => void;
  run: <R = any>(fn: () => R) => R | undefined;
} {
  const scope = createOwner(Owner, 'scope', debugName(options));
  let result: T | undefined;
  try {
    result = runWithOwner(scope, () => fn?.());
  } catch (error) {
    disposeOwner(scope);
    throw error;
  }

  return {
    result,
    dispose() {
      disposeOwner(scope);
    },
    run(fn) {
      return runWithOwner(scope, fn);
    },
  };
}

/**
 * 创建响应式根作用域。
 *
 * 根作用域不依赖外层组件系统，适合手动挂载一组响应式资源并返回 dispose。
 *
 * @param {Function} fn - 根作用域回调，接收 dispose 函数。
 * @returns {*} fn 的返回值；如果返回 undefined，则返回默认作用域控制对象。
 */
export function createRoot<T = any>(
  fn: (dispose: () => void) => T,
  options: DebugOptions = {}
): T extends void ? RootController : T {
  const root = createOwner(Owner, 'root', debugName(options));
  const dispose = () => disposeOwner(root);
  let result: T | undefined;
  try {
    result = runWithOwner(root, () => fn(dispose));
  } catch (error) {
    dispose();
    throw error;
  }
  const value =
    result === undefined
      ? { dispose, run: (cb: () => any) => runWithOwner(root, cb) }
      : result;
  return value as T extends void ? RootController : T;
}

/* ======================
 * Error Boundary
 * ====================== */

export function createErrorBoundary(
  fn: () => void,
  fallback?: any
): {
  error: Accessor<any>;
  fallback: any;
  hasError: () => boolean;
  reset: () => void;
  dispose: () => void;
} {
  const [failure, setFailure] = createSignal<{ error: unknown } | null>(null);
  const parent = Owner;
  let boundary: OwnerNode | null = null;
  let disposed = false;

  const setup = () => {
    const owner = createOwner(parent, 'error-boundary');
    boundary = owner;
    owner.errorHandler = (caught) => {
      setFailure({ error: caught });
      emit('error-boundary:catch', {
        owner: ownerSummary(owner),
        ownerPath: ownerPath(owner),
        error: errorSummary(caught),
      });
    };

    runWithOwner(owner, fn);
  };

  setup();

  return {
    error: () => failure()?.error ?? null,
    fallback,
    hasError: () => failure() !== null,
    reset() {
      if (disposed || parent?.disposed) return;
      disposeOwner(boundary);
      batch(() => {
        setFailure(null);
        setup();
      });
    },
    dispose() {
      disposed = true;
      disposeOwner(boundary);
      boundary = null;
      setFailure(null);
    },
  };
}

/**
 * 立即执行函数并捕获同步错误。
 *
 * 与 createErrorBoundary 不同，它不创建响应式作用域，只处理当前调用栈里的异常。
 *
 * @param {Function} fn - 需要保护执行的函数。
 * @param {*|Function} fallback - 错误发生时返回的值或错误映射函数。
 * @returns {*} fn 的结果或 fallback 结果。
 */
export function catchError<T = any>(
  fn: () => T,
  fallback: T | ((error: any) => T)
): T {
  try {
    return fn();
  } catch (error) {
    emit('catch-error', { error: errorSummary(error) });
    return typeof fallback === 'function'
      ? (fallback as (error: any) => T)(error)
      : fallback;
  }
}
