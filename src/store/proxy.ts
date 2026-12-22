import {
  batch,
  createSignal,
  isObject,
  isTracking,
  isWrappable,
  setAccessorDevtoolsInfo,
} from '@core';
import { emit, isDevtoolsEnabled, nextStoreId } from '@devtools';
import type { AnyFn, StoreMeta } from '@signal-types/internal';
import type {
  DeepReadonly,
  RawOptions,
  SignalTuple,
  StoreOptions,
  UnwrapStore,
} from '@signal-types/public';

// 用于追踪 Store 迭代操作（如 for...of, Object.keys）的专用 Symbol key
const ITERATE_KEY = Symbol('iterate');
// 用于追踪 Store 整体版本变化的专用 Symbol key，任何属性变动都会触发此 key 的更新
const STORE_VERSION = Symbol('store-version');
// 用于从 Proxy 代理对象中获取原始数据对象的专用 Symbol key
const RAW = Symbol('signal.raw');
// 用于标识一个对象是否为 Signal Store 的专用 Symbol key
const IS_STORE = Symbol('signal.store');

// Store 原始对象到元数据的映射，每个原始对象拥有一组按 key 划分的依赖 signal。
const STORE_META = new WeakMap<object, StoreMeta>();
// 浅层 store 的 proxy 缓存，确保同一个原始对象复用同一个 proxy。
const STORE_CACHE = new WeakMap<object, any>();
// 深层 store 的 proxy 缓存，用于懒代理嵌套对象。
const DEEP_STORE_CACHE = new WeakMap<object, any>();
// 只读 store 的 proxy 缓存。
const READONLY_CACHE = new WeakMap<object, any>();
const STRICT_READONLY_CACHE = new WeakMap<object, any>();
// proxy 到原始对象的反向映射，用于 unwrap 与写入前去代理。
const PROXY_TO_RAW = new WeakMap<object, any>();
const STORE_PROXIES = new WeakSet<object>();
const READONLY_PROXIES = new WeakSet<object>();
const RAW_WARNING = new WeakSet<object>();

/**
 * 获取原始 store 对象的响应式元数据。
 *
 * 元数据按原始对象存储在 WeakMap 中，包含每个属性 key 对应的依赖 signal。
 *
 * @param {Object} target - 原始 store 对象。
 * @returns {Object} store 元数据。
 */
function getStoreMeta(target: object): StoreMeta {
  let meta = STORE_META.get(target);
  if (!meta) {
    meta = { id: nextStoreId(), deps: new Map() };
    STORE_META.set(target, meta);
  }
  return meta;
}

function setStoreDebugInfo(target: object, options?: StoreOptions): StoreMeta {
  const meta = getStoreMeta(target);
  meta.name = options?.debugName || options?.name || meta.name;
  return meta;
}

function storeKeyName(meta: StoreMeta, key: PropertyKey): string {
  const base = meta.name || `store#${meta.id}`;
  return `${base}.${String(key)}`;
}

/**
 * 获取 store 某个 key 对应的依赖 signal。
 *
 * key 首次被追踪时会懒创建一个版本号 signal，后续触发时递增该版本号。
 *
 * @param {Object} target - 原始 store 对象。
 * @param {string|symbol} key - 属性 key 或特殊追踪 key。
 * @returns {[Function, Function]} 版本 signal。
 */
function getStoreDep(target: object, key: PropertyKey): SignalTuple<number> {
  const meta = getStoreMeta(target);
  let dep = meta.deps.get(key);
  if (!dep) {
    dep = createSignal(0, { equals: false });
    setAccessorDevtoolsInfo(dep[0], {
      sourceType: 'store-key',
      name: storeKeyName(meta, key),
      storeId: meta.id,
      key: String(key),
    });
    meta.deps.set(key, dep);
  }
  return dep;
}

/**
 * 追踪 store 指定 key 的读取。
 *
 * @param {Object} target - 原始 store 对象。
 * @param {string|symbol} key - 被读取的 key。
 * @returns {void}
 */
function trackKey(target: object, key: PropertyKey): void {
  if (isTracking()) getStoreDep(target, key)[0]();
}

/**
 * 触发 store 指定 key 的依赖更新。
 *
 * @param {Object} target - 原始 store 对象。
 * @param {string|symbol} key - 发生变化的 key。
 * @returns {void}
 */
function triggerKey(target: object, key: PropertyKey): void {
  const meta = getStoreMeta(target);
  const dep = meta.deps.get(key);
  if (dep) dep[1]((value) => value + 1);
}

function emitStoreEvent(
  type: string,
  target: object,
  key: PropertyKey,
  extra: Record<string, unknown> = {}
): void {
  if (!isDevtoolsEnabled()) return;
  const meta = getStoreMeta(target);
  emit(type, {
    storeId: meta.id,
    name: meta.name,
    key: String(key),
    ...extra,
  });
}

function readonlyViolation(
  target: object,
  message: string,
  key: PropertyKey,
  operation: string,
  strict: boolean
): true {
  emitStoreEvent('store:readonly-violation', target, key, { operation });

  if (strict) {
    throw new TypeError(message);
  }

  console.warn(message);
  return true;
}

/**
 * 只解开一层 Proxy，返回其原始对象。
 *
 * 如果传入值不是本运行时创建的 proxy，则原样返回。
 *
 * @param {*} value - 可能是 store proxy 的值。
 * @returns {*} 原始值或传入值。
 */
function unwrapShallow<T = any>(value: T): any {
  return isObject(value) ? PROXY_TO_RAW.get(value) || value : value;
}

export function isStore(value: unknown): boolean {
  return isObject(value) && STORE_PROXIES.has(value);
}

export function isReadonlyStore(value: unknown): boolean {
  return isObject(value) && READONLY_PROXIES.has(value);
}

export function raw<T = any>(value: T, options: RawOptions = {}): T {
  const rawValue = unwrapShallow(value);

  if (
    rawValue !== value &&
    isObject(rawValue) &&
    options.warn !== false &&
    !RAW_WARNING.has(rawValue)
  ) {
    RAW_WARNING.add(rawValue);
    console.warn(
      '[signal] Mutating raw store objects is not tracked. Write through the store proxy instead.'
    );
  }

  return rawValue;
}

export function storeVersion(value: unknown): number {
  const target = unwrapShallow(value);
  if (!isObject(target) || !STORE_META.has(target)) return 0;
  return getStoreDep(target, STORE_VERSION)[0]();
}

/**
 * 深度解包 store proxy，生成普通对象或数组快照。
 *
 * 使用 WeakMap 处理循环引用，避免递归死循环。
 *
 * @param {*} value - 需要解包的值。
 * @param {WeakMap} [seen=new WeakMap()] - 循环引用缓存。
 * @returns {*} 解包后的普通值。
 */
export function unwrap<T = any>(
  value: T,
  seen: WeakMap<object, any> = new WeakMap()
): UnwrapStore<T> {
  const raw = unwrapShallow(value);
  if (!isObject(raw)) return raw as UnwrapStore<T>;
  if (!isWrappable(raw)) return raw as UnwrapStore<T>;
  if (seen.has(raw)) return seen.get(raw) as UnwrapStore<T>;

  const output: Record<PropertyKey, unknown> | unknown[] = Array.isArray(raw)
    ? []
    : {};
  if (Array.isArray(output)) output.length = (raw as unknown[]).length;
  seen.set(raw, output);
  Reflect.ownKeys(raw).forEach((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(raw, key);
    if (!descriptor?.enumerable) return;
    Object.defineProperty(output, key, {
      value: unwrap((raw as Record<PropertyKey, any>)[key], seen),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  });
  return output as UnwrapStore<T>;
}

/**
 * 创建 store 当前状态的普通对象快照。
 *
 * @param {*} value - store、数组或普通值。
 * @returns {*} 解包后的快照。
 */
export function snapshot<T = any>(value: T): UnwrapStore<T> {
  return unwrap(value);
}

/**
 * 判断属性 key 是否为数组索引。
 *
 * @param {string|symbol} key - 待判断的属性 key。
 * @returns {boolean} 如果 key 表示合法数组索引则返回 true。
 */
function isArrayIndex(key: PropertyKey): boolean {
  if (typeof key === 'symbol') return false;
  const value = String(key);
  if (value === '') return false;
  const number = Number(value);
  return (
    Number.isInteger(number) &&
    number >= 0 &&
    number < 4294967295 &&
    String(number) === value
  );
}

// 会改变数组自身结构或内容的方法，需要手动触发数组相关依赖。
const ARRAY_MUTATORS = new Set<string>([
  'copyWithin',
  'fill',
  'pop',
  'push',
  'reverse',
  'shift',
  'sort',
  'splice',
  'unshift',
]);

/**
 * 触发数组某个索引范围内的依赖。
 *
 * @param {Array} target - 原始数组。
 * @param {number} start - 起始索引，包含。
 * @param {number} end - 结束索引，不包含。
 * @returns {void}
 */
function triggerArrayRange(target: any[], start: number, end: number): void {
  for (let i = start; i < end; i++) triggerKey(target, String(i));
}

/**
 * 根据数组变异方法触发受影响的索引、length、迭代和版本依赖。
 *
 * @param {Array} target - 原始数组。
 * @param {string} method - 数组变异方法名。
 * @param {Array} args - 调用方法时传入的参数。
 * @param {number} oldLength - 变异前数组长度。
 * @param {number} newLength - 变异后数组长度。
 * @returns {void}
 */
function triggerArrayMutation(
  target: any[],
  method: string,
  args: any[],
  oldLength: number,
  newLength: number
): void {
  const maxLength = Math.max(oldLength, newLength);

  if (method === 'push') {
    triggerArrayRange(target, oldLength, newLength);
  } else if (method === 'pop') {
    triggerKey(target, String(newLength));
  } else if (method === 'splice') {
    const offset = typeof args[0] === 'number' ? Math.trunc(args[0]) || 0 : 0;
    const start =
      offset < 0
        ? Math.max(0, oldLength + offset)
        : Math.min(offset, oldLength);
    triggerArrayRange(target, start, maxLength);
  } else {
    triggerArrayRange(target, 0, maxLength);
  }

  if (oldLength !== newLength) triggerKey(target, 'length');
  triggerKey(target, ITERATE_KEY);
  triggerKey(target, STORE_VERSION);
}

/**
 * 为 store 数组创建方法包装。
 *
 * 变异方法会在 batch 中执行并手动触发依赖；只读 store 会阻止变异并打印警告。
 *
 * @param {Array} target - 原始数组。
 * @param {Array} receiver - proxy 接收者。
 * @param {string} key - 数组方法名。
 * @param {boolean} readonly - 是否为只读 store。
 * @returns {Function} 包装后的数组方法。
 */
function createArrayMethod(
  target: any[],
  receiver: any[],
  key: string,
  readonly: boolean,
  strict: boolean
): AnyFn {
  const method = (Array.prototype as any)[key] as AnyFn;

  if (ARRAY_MUTATORS.has(key)) {
    return (...args) => {
      if (readonly) {
        readonlyViolation(
          target,
          `[signal] Cannot call mutating array method "${key}" on readonly store`,
          key,
          'array',
          strict
        );
        return key === 'sort' || key === 'reverse' ? receiver : undefined;
      }

      const oldLength = target.length;
      let result: any;
      batch(() => {
        result = method.apply(target, args.map(unwrapShallow));
        triggerArrayMutation(target, key, args, oldLength, target.length);
        emitStoreEvent('store:array', target, key, {
          method: key,
          oldLength,
          newLength: target.length,
        });
      });

      return result === target ? receiver : result;
    };
  }

  return (...args) => method.apply(receiver, args);
}

/**
 * 创建 store proxy。
 *
 * proxy 会在 get/has/ownKeys 中追踪依赖，在 set/delete/数组变异中触发依赖。
 * deep 为 true 时会懒包装嵌套对象，readonly 为 true 时会阻止写入。
 *
 * @param {Object|Array} target - 需要代理的原始对象或数组。
 * @param {boolean} deep - 是否深度代理嵌套对象。
 * @param {boolean} readonly - 是否创建只读代理。
 * @returns {*} proxy 或不可包装的原值。
 */
function createProxy<T = any>(
  target: T,
  deep: boolean,
  readonly: boolean,
  options?: StoreOptions
): T {
  target = unwrapShallow(target) as T;
  if (!isWrappable(target)) return target;
  setStoreDebugInfo(target as object, options);
  const strict = options?.strictReadonly === true;

  const cache: WeakMap<object, any> = readonly
    ? strict
      ? STRICT_READONLY_CACHE
      : READONLY_CACHE
    : deep
      ? DEEP_STORE_CACHE
      : STORE_CACHE;
  if (isObject(target) && cache.has(target)) return cache.get(target);

  const proxy = new Proxy(target as any, {
    get(obj, key, receiver) {
      if (key === RAW) return obj;
      if (key === IS_STORE) return true;

      trackKey(obj, key);
      const value = Reflect.get(obj, key, receiver);
      const descriptor = Reflect.getOwnPropertyDescriptor(obj, key);
      if (descriptor?.configurable === false && descriptor.writable === false) {
        return value;
      }

      if (
        Array.isArray(obj) &&
        typeof key === 'string' &&
        typeof value === 'function' &&
        value === (Array.prototype as any)[key]
      ) {
        return createArrayMethod(obj, receiver, key, readonly, strict);
      }

      if (key === Symbol.iterator) trackKey(obj, ITERATE_KEY);
      return deep && isWrappable(value)
        ? createProxy(value, true, readonly, options)
        : value;
    },

    set(obj, key, value, receiver) {
      if (readonly) {
        return readonlyViolation(
          obj,
          `[signal] Cannot set "${String(key)}" on readonly store`,
          key,
          'set',
          strict
        );
      }

      const oldLength = Array.isArray(obj) ? obj.length : 0;
      const hadKey = Object.prototype.hasOwnProperty.call(obj, key);
      const previous = obj[key];
      const next = unwrapShallow(value);
      const result = Reflect.set(obj, key, next, receiver);

      if (!result || (hadKey && Object.is(previous, next))) return result;

      batch(() => {
        triggerKey(obj, key);
        triggerKey(obj, STORE_VERSION);
        emitStoreEvent('store:set', obj, key, {
          previous,
          next,
          hadKey,
        });

        if (!hadKey) triggerKey(obj, ITERATE_KEY);

        if (Array.isArray(obj)) {
          if (key === 'length') {
            const newLength = obj.length;
            triggerArrayRange(obj, newLength, oldLength);
            triggerKey(obj, ITERATE_KEY);
          } else if (isArrayIndex(key) && obj.length !== oldLength) {
            triggerKey(obj, 'length');
            triggerKey(obj, ITERATE_KEY);
          }
        }
      });

      return result;
    },

    deleteProperty(obj, key) {
      if (readonly) {
        return readonlyViolation(
          obj,
          `[signal] Cannot delete "${String(key)}" on readonly store`,
          key,
          'delete',
          strict
        );
      }

      if (!Object.prototype.hasOwnProperty.call(obj, key)) return true;
      const oldLength = Array.isArray(obj) ? obj.length : 0;
      const result = Reflect.deleteProperty(obj, key);

      if (result) {
        batch(() => {
          triggerKey(obj, key);
          triggerKey(obj, ITERATE_KEY);
          triggerKey(obj, STORE_VERSION);
          emitStoreEvent('store:delete', obj, key);
          if (Array.isArray(obj) && obj.length !== oldLength) {
            triggerKey(obj, 'length');
          }
        });
      }

      return result;
    },

    defineProperty(obj, key, descriptor) {
      if (readonly) {
        readonlyViolation(
          obj,
          `[signal] Cannot define "${String(key)}" on readonly store`,
          key,
          'define',
          strict
        );
        return false;
      }
      return Reflect.defineProperty(obj, key, descriptor);
    },

    has(obj, key) {
      trackKey(obj, key);
      return Reflect.has(obj, key);
    },

    ownKeys(obj) {
      trackKey(obj, ITERATE_KEY);
      return Reflect.ownKeys(obj);
    },
  });

  cache.set(target as object, proxy);
  PROXY_TO_RAW.set(proxy, target);
  STORE_PROXIES.add(proxy);
  if (readonly) READONLY_PROXIES.add(proxy);
  return proxy as T;
}

/**
 * 创建浅层响应式 store。
 *
 * 只有第一层属性会被代理；嵌套对象保持原样。
 *
 * @param {Object|Array} [target={}] - 初始对象或数组。
 * @returns {*} 响应式 store proxy。
 */
export function createStore<T extends object = Record<string, any>>(
  target: T = {} as T,
  options?: StoreOptions
): T {
  return createProxy(target, false, false, options);
}

/**
 * 创建深层响应式 store。
 *
 * 嵌套对象和数组会在读取时懒代理。
 *
 * @param {Object|Array} [target={}] - 初始对象或数组。
 * @returns {*} 深层响应式 store proxy。
 */
export function createDeepStore<T extends object = Record<string, any>>(
  target: T = {} as T,
  options?: StoreOptions
): T {
  return createProxy(target, true, false, options);
}

/**
 * 创建深层只读 store。
 *
 * 读取仍会被追踪，但写入、删除和数组变异会被阻止。
 *
 * @param {Object|Array} [target={}] - 初始对象或数组。
 * @returns {*} 只读 store proxy。
 */
export function createReadonly<T extends object = Record<string, any>>(
  target: T = {} as T,
  options?: StoreOptions
): DeepReadonly<T> {
  return createProxy(target, true, true, options) as DeepReadonly<T>;
}

/**
 * 在 batch 中对 store 执行可变更新。
 *
 * 该函数不会复制数据，只是把多次写入合并为一次刷新时机。
 *
 * @param {*} store - 需要更新的 store。
 * @param {Function} recipe - 直接修改 store 的函数。
 * @returns {*} 原 store。
 */
export function produce<T>(store: T, recipe: (store: T) => void): T {
  batch(() => recipe(store));
  return store;
}
