import {
  access,
  batch,
  createEffect,
  createScope,
  createSignal,
  onCleanup,
} from '@core';
import { emit, isDevtoolsEnabled } from '@devtools';
import type {
  Accessor,
  ListOptions,
  MaybeAccessor,
  Renderable,
  Setter,
} from '@signal-types/public';
import { insert } from './insert';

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
  start: Comment;
  end: Comment;
  dispose: () => void;
  setIndex: Setter<number>;
  setItem: Setter<T>;
}

function placeRecords(
  parent: Node,
  records: readonly ListRecord[],
  anchor: Node
): void {
  let cursor = anchor;
  for (let i = records.length - 1; i >= 0; i--) {
    const { start, end } = records[i];
    if (end.nextSibling !== cursor) {
      let node: Node | null = start;
      while (node) {
        const next: Node | null = node.nextSibling;
        parent.insertBefore(node, cursor);
        if (node === end) break;
        node = next;
      }
    }
    cursor = start;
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
  options: ListOptions<T> = {}
): () => void {
  if (!anchor.parentNode)
    throw new Error('bindList requires an attached anchor');
  const keyFn = options.key || defaultListKey;
  const binding = createScope();
  let records: ListRecord<T>[] = [];
  let fallback: ReturnType<typeof createScope> | undefined;

  function createRecord(
    key: unknown,
    item: T,
    index: number
  ): ListRecord<T> | undefined {
    const scope = binding.run(() => createScope());
    if (!scope) return;

    try {
      const record = scope.run(() => {
        const [itemAccessor, setItem] = createSignal(item);
        const [indexAccessor, setIndex] = createSignal(index);
        const doc = anchor.ownerDocument || document;
        const fragment = doc.createDocumentFragment();
        const start = doc.createComment('');
        const end = doc.createComment('');
        fragment.append(start, end);
        onCleanup(() => {
          start.remove();
          end.remove();
        });
        onCleanup(
          insert(fragment, renderItem(item, indexAccessor, itemAccessor), end)
        );
        return {
          key,
          item,
          start,
          end,
          dispose: scope.dispose,
          setIndex,
          setItem,
        };
      });
      if (record) return record;
    } catch (error) {
      scope.dispose();
      throw error;
    }
    scope.dispose();
  }

  function update(): void {
    const parent = anchor.parentNode;
    if (!parent) return;
    const list = access(listSignal) || [];
    const entries: Array<{ item: T; index: number; key: unknown }> = [];
    const keys = new Set<unknown>();
    for (let index = 0; index < list.length; index++) {
      if (!(index in list)) continue;
      const item = list[index];
      const key = keyFn(item, index);
      if (keys.has(key)) {
        console.warn(`[bindList] Duplicate key "${String(key)}"`);
        return;
      }
      keys.add(key);
      entries.push({ item, index, key });
    }

    const old = new Map(records.map((record) => [record.key, record]));
    const next: ListRecord<T>[] = [];
    const created = new Set<ListRecord<T>>();
    let prepared = false;
    try {
      for (const { key, item, index } of entries) {
        let record = old.get(key);
        if (record) {
          old.delete(key);
        } else {
          record = createRecord(key, item, index);
          if (!record) return;
          created.add(record);
        }
        next.push(record);
      }
      prepared = true;
    } finally {
      if (!prepared) created.forEach((record) => record.dispose());
    }

    batch(() => {
      if (next.length > 0) {
        fallback?.dispose();
        fallback = undefined;
      } else if (!fallback && options.fallback != null) {
        fallback = binding.run(() => createScope());
        fallback?.run(() =>
          onCleanup(insert(parent, options.fallback, anchor))
        );
      }

      old.forEach((record) => record.dispose());
      placeRecords(parent, next, anchor);
      records = next;
      for (let i = 0; i < next.length; i++) {
        const record = next[i];
        const { item, index } = entries[i];
        record.setIndex(index);
        if (!Object.is(record.item, item)) {
          record.item = item;
          record.setItem(() => item);
        }
      }
    });

    if (isDevtoolsEnabled()) {
      emit('list:update', {
        name: options.debugName || options.name,
        length: next.length,
        keys: next.map((record) => String(record.key)),
        added: next
          .filter((record) => created.has(record))
          .map((record) => String(record.key)),
        reused: next
          .filter((record) => !created.has(record))
          .map((record) => String(record.key)),
        removed: Array.from(old.keys(), String),
      });
    }
  }

  try {
    binding.run(() => createEffect(update));
  } catch (error) {
    binding.dispose();
    throw error;
  }
  return binding.dispose;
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
