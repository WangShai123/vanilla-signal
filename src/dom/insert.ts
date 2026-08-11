import {
  access,
  createEffect,
  createRoot,
  isAccessor,
  onCleanup,
} from '../core/runtime';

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
  return canUseDOM() && value instanceof Node;
}

/**
 * 将任意可渲染值规范化为 DOM 节点数组。
 *
 * 支持访问器、数组、DocumentFragment、Node、null/boolean 和普通文本值。
 *
 * @param {*} value - 可渲染值。
 * @returns {Node[]} DOM 节点数组。
 */
export function normalizeNodes(value: any): Node[] {
  value = access(value);

  if (value == null || value === false || value === true) return [];

  if (Array.isArray(value)) {
    const nodes: Node[] = [];
    value.forEach((item) => {
      nodes.push(...normalizeNodes(item));
    });
    return nodes;
  }

  if (isNode(value) && value.nodeType === 11) {
    return Array.from(value.childNodes);
  }

  if (isNode(value)) return [value];
  return [document.createTextNode(String(value))];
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

  const update = (next: any) => {
    const nodes = normalizeNodes(next);

    if (
      current.length === 1 &&
      nodes.length === 1 &&
      current[0].nodeType === 3 &&
      nodes[0].nodeType === 3
    ) {
      (current[0] as Text).data = (nodes[0] as Text).data;
      return;
    }

    removeNodes(current);
    nodes.forEach((node) => parent.insertBefore(node, marker));
    current = nodes;
  };

  if (isAccessor(value)) {
    const effect = createEffect(() => update(value()));
    return () => {
      effect.dispose();
      removeNodes(current);
    };
  }

  update(value);
  return () => removeNodes(current);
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
export function render(value: any, container: Element): any {
  container.textContent = '';
  return createRoot((dispose) => {
    const cleanup = insert(container, value);
    onCleanup(cleanup);
    return dispose;
  });
}
