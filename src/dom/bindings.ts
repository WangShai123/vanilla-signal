import { access, createEffect, createScope, onCleanup } from '@core';
import type { Computation, MaybeAccessor } from '@signal-types/public';
import { insert } from './insert';
import { setStyle, setStyleProperty } from './props';

/**
 * 将文本节点内容绑定到 signal。
 *
 * @param {Element} el - 目标元素。
 * @param {*|Function} signal - 文本值或访问器。
 * @returns {Object} effect 计算节点。
 */
export function bindText(el: Element, signal: MaybeAccessor<any>): Computation {
  return createEffect(() => {
    const value = access(signal);
    el.textContent = value == null ? '' : String(value);
  });
}

/**
 * 将元素属性绑定到 signal。
 *
 * null/false 会移除属性，true 会设置布尔属性，其它值会转为字符串。
 *
 * @param {Element} el - 目标元素。
 * @param {string} name - 属性名。
 * @param {*|Function} signal - 属性值或访问器。
 * @returns {Object} effect 计算节点。
 */
export function bindAttr(
  el: Element,
  name: string,
  signal: MaybeAccessor<any>
): Computation {
  return createEffect(() => {
    const value = access(signal);
    if (value == null || value === false) {
      el.removeAttribute(name);
    } else if (value === true) {
      el.setAttribute(name, '');
    } else {
      el.setAttribute(name, String(value));
    }
  });
}

/**
 * 将元素样式绑定到 signal 或样式对象。
 *
 * name 为对象时会批量设置 style；否则只绑定单个样式属性。
 *
 * @param {HTMLElement|SVGElement} el - 目标元素。
 * @param {string|Object} name - 样式名或样式对象。
 * @param {*|Function} signal - 单个样式值或访问器。
 * @returns {Object} effect 计算节点。
 */
export function bindStyle(
  el: any,
  name: string | MaybeAccessor<Record<string, any>>,
  signal?: MaybeAccessor<any>
): Computation {
  if (typeof name !== 'string') {
    return createEffect(() => setStyle(el, access(name)));
  }

  return createEffect(() => {
    setStyleProperty(el, name, signal);
  });
}

/**
 * 根据 signal 切换元素 class。
 *
 * @param {Element} el - 目标元素。
 * @param {string} name - class 名称。
 * @param {*|Function} signal - 布尔值或访问器。
 * @returns {Object} effect 计算节点。
 */
export function bindClass(
  el: Element,
  name: string,
  signal: MaybeAccessor<any>
): Computation {
  return createEffect(() => {
    el.classList.toggle(name, !!access(signal));
  });
}

/**
 * 根据 signal 控制元素 display。
 *
 * falsy 时设置为 none，truthy 时恢复为传入的 display 值。
 *
 * @param {HTMLElement|SVGElement} el - 目标元素。
 * @param {*|Function} signal - 显隐布尔值或访问器。
 * @param {string} [display=''] - 显示时使用的 display 值。
 * @returns {Object} effect 计算节点。
 */
export function bindShow(
  el: HTMLElement | SVGElement,
  signal: MaybeAccessor<any>,
  display = ''
): Computation {
  return createEffect(() => {
    el.style.display = access(signal) ? display : 'none';
  });
}

/**
 * 在锚点附近按条件挂载或销毁一段 DOM。
 *
 * factory 只在条件变为 truthy 时执行，块级内容会绑定到独立 root 作用域。
 *
 * @param {Node} anchor - 条件块锚点。
 * @param {*|Function} condition - 条件值或访问器。
 * @param {Function} factory - 创建块内容的函数。
 * @returns {Function} 清理函数。
 */
export function bindIf(
  anchor: Node,
  condition: MaybeAccessor<any>,
  factory: () => any
): () => void {
  const parent = anchor.parentNode;
  if (!parent) throw new Error('bindIf requires an attached anchor');
  const marker = (anchor.ownerDocument || document).createComment('if');
  parent.insertBefore(marker, anchor.nextSibling);

  const binding = createScope();
  let branch: ReturnType<typeof createScope> | undefined;
  binding.run(() => onCleanup(() => marker.remove()));

  try {
    binding.run(() => {
      createEffect(() => {
        if (!access(condition)) {
          branch?.dispose();
          branch = undefined;
          return;
        }
        const host = marker.parentNode;
        if (branch || !host) return;
        branch = binding.run(() => createScope());
        let mounted: boolean | undefined;
        try {
          mounted = branch?.run(() => {
            onCleanup(insert(host, factory(), marker));
            return true;
          });
        } finally {
          if (!mounted) {
            branch?.dispose();
            branch = undefined;
          }
        }
      });
    });
  } catch (error) {
    binding.dispose();
    throw error;
  }
  return binding.dispose;
}
