import {
  access,
  createEffect,
  createRoot,
  createSignal,
  getOwner,
  onCleanup,
  runWithOwner,
} from '../core/runtime';
import { emit } from '../devtools/hook';
import type {
  Accessor,
  ListOptions,
  MaybeAccessor,
  Renderable,
  Setter,
} from '../types/public';
import { insert, normalizeNodes, removeNodes } from './insert';

/**
 * 获取列表项默认 key。
 *
 * 对象优先使用 id 或 key 字段，否则回退到索引。
 *
 * @param {*} item - 列表项。
 * @param {number} index - 列表项索引。
 * @returns {*} 稳定 key。
 */
function defaultListKey(item: any, index: number): any {
  const value = access(item);
  if (value && typeof value === 'object') {
    if ('id' in value) return value.id;
    if ('key' in value) return value.key;
  }
  return index;
}

interface ListRecord<T = any> {
  key: any;
  item: T;
  nodes: Node[];
  dispose: () => void;
  setIndex: Setter<number>;
  setItem: Setter<T>;
}

function isPlacedBefore(nodes: readonly Node[], cursor: Node): boolean {
  if (nodes.length === 0) return true;

  for (let index = 0; index < nodes.length - 1; index += 1) {
    if (nodes[index].nextSibling !== nodes[index + 1]) return false;
  }

  return nodes[nodes.length - 1].nextSibling === cursor;
}

function placeRecord(parent: Node, record: ListRecord, cursor: Node): void {
  if (isPlacedBefore(record.nodes, cursor)) return;
  record.nodes.forEach((node) => parent.insertBefore(node, cursor));
}

function placeRecords(
  parent: Node,
  next: readonly ListRecord[],
  anchor: Node
): void {
  let cursor = anchor;

  for (let index = next.length - 1; index >= 0; index -= 1) {
    const record = next[index];
    if (!record) continue;
    placeRecord(parent, record, cursor);
    cursor = record.nodes[0] || cursor;
  }
}

/**
 * 将数组列表绑定到 DOM。
 *
 * 通过 key 复用已有节点，列表项会获得 item 和 index 的响应式访问器。
 *
 * @param {Node} anchor - 列表插入锚点。
 * @param {Array|Function} listSignal - 数组或数组访问器。
 * @param {Function} renderItem - 渲染单项的函数。
 * @param {Object} [options={}] - 列表配置。
 * @returns {Function} 清理函数。
 */
export function bindList<T>(
  anchor: Node,
  listSignal: MaybeAccessor<readonly T[]>,
  renderItem: (
    item: T,
    index: Accessor<number>,
    itemAccessor: Accessor<T>
  ) => Renderable,
  options?: ListOptions<T>
): () => void;
export function bindList<T = any>(
  anchor: Node,
  listSignal: MaybeAccessor<readonly T[]>,
  renderItem: (
    item: T,
    index: Accessor<number>,
    itemAccessor: Accessor<T>
  ) => Renderable,
  options: ListOptions<T> = {}
): () => void {
  const keyFn = options.key || defaultListKey;
  const listName = options.debugName || options.name;
  const listOwner = getOwner();
  let records: ListRecord<T>[] = [];
  let fallbackCleanup: (() => void) | null = null;

  function clearFallback() {
    fallbackCleanup?.();
    fallbackCleanup = null;
  }

  function showFallback(parent: Node) {
    if (!options.fallback || fallbackCleanup) return;
    fallbackCleanup = insert(parent, options.fallback, anchor);
  }

  const effect = createEffect(() => {
    const parent = anchor.parentNode as Node;
    const list = access(listSignal) || [];
    const old = new Map<any, ListRecord<T>>();
    const next: ListRecord<T>[] = [];
    const used = new Set<any>();
    const added: string[] = [];
    const reused: string[] = [];

    records.forEach((record) => {
      old.set(record.key, record);
    });

    if (list.length > 0) clearFallback();

    list.forEach((item, index) => {
      const key = keyFn(item, index);
      if (used.has(key)) {
        console.warn(`[bindList] Duplicate key "${String(key)}"`);
      }
      used.add(key);

      let record = old.get(key);
      if (record) {
        reused.push(String(key));
        record.setIndex(index);
        if (!Object.is(record.item, item)) {
          record.item = item;
          record.setItem(item);
        }
        old.delete(key);
      } else {
        added.push(String(key));
        const [itemAccessor, setItem] = createSignal(item);
        const [indexAccessor, setIndex] = createSignal(index);
        let nodes: Node[] = [];
        const dispose =
          runWithOwner(listOwner, () =>
            createRoot((rootDispose) => {
              nodes = normalizeNodes(
                renderItem(item, indexAccessor, itemAccessor)
              );
              onCleanup(() => removeNodes(nodes));
              return rootDispose;
            })
          ) || (() => undefined);

        record = {
          key,
          item,
          nodes,
          dispose,
          setIndex,
          setItem,
        };
      }

      next.push(record);
    });

    const removed = Array.from(old.keys()).map((key) => String(key));
    old.forEach((record) => record.dispose());
    placeRecords(parent, next, anchor);

    if (next.length === 0) showFallback(parent);
    emit('list:update', {
      name: listName,
      length: next.length,
      keys: next.map((record) => String(record.key)),
      added,
      reused,
      removed,
    });
    records = next;
  });

  return () => {
    effect.dispose();
    records.forEach((record) => record.dispose());
    records = [];
    clearFallback();
  };
}

/**
 * 创建基于单个属性的列表 key 函数。
 *
 * @param {string} property - 用作 key 的属性名。
 * @returns {Function} key 提取函数。
 */
export function createListKey(property: string): (item: any) => any {
  return (item) => access(item)?.[property];
}

/**
 * 创建组合属性 key 函数。
 *
 * 多个属性值会用下划线连接，适合复合主键场景。
 *
 * @param {...string} properties - 参与组合的属性名。
 * @returns {Function} key 提取函数。
 */
export function createCompositeKey(
  ...properties: string[]
): (item: any) => string {
  return (item) => {
    const value = access(item);
    return properties.map((property) => value?.[property]).join('_');
  };
}
