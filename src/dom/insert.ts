import { createEffect, createRoot, isAccessor, onCleanup } from '@core';

/**
 * 判断当前环境是否可访问 DOM。
 *
 * @returns {boolean} 如果 document 存在则返回 true。
 */
export function canUseDOM(): boolean {
  return typeof document !== 'undefined';
}

/**
 * 判断值是否为 DOM Node。
 *
 * @param {*} value - 待判断值。
 * @returns {boolean} 如果值是 DOM Node 则返回 true。
 */
export function isNode(value: unknown): value is Node {
  if (typeof value !== 'object' || value === null) return false;
  if (typeof Node !== 'undefined' && value instanceof Node) return true;
  const ViewNode = (value as Node).ownerDocument?.defaultView?.Node;
  return !!ViewNode && value instanceof ViewNode;
}

/**
 * 将任意可渲染值规范化为 DOM 节点数组。
 *
 * 支持访问器、数组、DocumentFragment、Node、null/boolean 和普通文本值。
 *
 * @param {*} value - 可渲染值。
 * @returns {Node[]} DOM 节点数组。
 */
const fragmentCleanups = new WeakMap<Node, () => void>();

export function setFragmentCleanup(
  fragment: DocumentFragment,
  dispose: () => void
): void {
  fragmentCleanups.set(fragment, dispose);
}

function collectNodes(
  value: any,
  doc: Document,
  slots: Array<() => void>
): Node[] {
  if (value == null || typeof value === 'boolean') return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectNodes(item, doc, slots));
  }
  if (isAccessor(value)) {
    const fragment = doc.createDocumentFragment();
    const end = doc.createComment('');
    fragment.append(end);
    const dispose = insert(fragment, value, end);
    const start = doc.createComment('');
    fragment.prepend(start);
    slots.push(() => {
      dispose();
      start.remove();
      end.remove();
    });
    return Array.from(fragment.childNodes);
  }
  if (isNode(value)) {
    if (value.nodeType !== 11) return [value];
    const dispose = fragmentCleanups.get(value);
    if (dispose) {
      slots.push(dispose);
      fragmentCleanups.delete(value);
    }
    return Array.from(value.childNodes);
  }
  return [doc.createTextNode(String(value))];
}

/**
 * 从父节点中移除一组 DOM 节点。
 *
 * @param {Node[]} nodes - 需要移除的节点数组。
 * @returns {void}
 */
export function removeNodes(nodes: Node[]): void {
  nodes.forEach((node) => node.parentNode?.removeChild(node));
}

/**
 * 将可渲染值插入到父节点中。
 *
 * 如果 value 是访问器，会创建 effect 自动更新 DOM，并返回清理函数。
 *
 * @param {Node} parent - 父节点。
 * @param {*} value - 可渲染值或访问器。
 * @param {Node|null} [marker=null] - 插入位置标记，节点会插入在该标记前。
 * @returns {Function} 清理函数。
 */
export function insert(
  parent: Node,
  value: any,
  marker: Node | null = null
): () => void {
  let current: Node[] = [];
  let slots: Array<() => void> = [];
  const doc =
    parent.ownerDocument ||
    (parent.nodeType === 9 ? (parent as Document) : document);

  const update = (next: any) => {
    const host = marker ? marker.parentNode : parent;
    if (!host) return;
    const nextSlots: Array<() => void> = [];
    let nodes: Node[];
    try {
      nodes = collectNodes(next, doc, nextSlots);
    } catch (error) {
      nextSlots.forEach((dispose) => dispose());
      throw error;
    }

    if (
      current.length === 1 &&
      nodes.length === 1 &&
      current[0].nodeType === 3 &&
      nodes[0].nodeType === 3
    ) {
      (current[0] as Text).data = (nodes[0] as Text).data;
      return;
    }

    slots.forEach((dispose) => dispose());
    if (
      current.length !== nodes.length ||
      !nodes.every((node, index) => node === current[index])
    ) {
      removeNodes(current);
      nodes.forEach((node) => host.insertBefore(node, marker));
      current = nodes;
    }
    slots = nextSlots;
  };

  const effect = isAccessor(value) ? createEffect(() => update(value())) : null;
  if (!effect) update(value);
  return () => {
    effect?.dispose();
    slots.forEach((dispose) => dispose());
    slots = [];
    removeNodes(current);
    current = [];
  };
}

/**
 * 渲染内容到容器中。
 *
 * 渲染前会清空容器，并在新的 root 作用域中建立响应式 DOM 更新。
 *
 * @param {*} value - 可渲染值或访问器。
 * @param {Element} container - DOM 容器。
 * @returns {Function} root dispose 函数。
 */
const mounts = new WeakMap<Element, () => void>();

export function render(value: any, container: Element): () => void {
  mounts.get(container)?.();
  container.textContent = '';
  let unmount = () => {};
  createRoot((dispose) => {
    unmount = dispose;
    const cleanup = insert(container, value);
    onCleanup(() => {
      if (mounts.get(container) === dispose) mounts.delete(container);
      cleanup();
    });
    mounts.set(container, dispose);
    return dispose;
  });
  return unmount;
}
