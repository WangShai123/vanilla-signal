import { access, createEffect, isAccessor, onCleanup } from '../core/runtime';

// 需要使用 SVG 命名空间创建的标签集合。
export const SVG_TAGS = new Set<string>([
  'svg',
  'animate',
  'animateMotion',
  'animateTransform',
  'desc',
  'g',
  'path',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'rect',
  'defs',
  'clipPath',
  'filter',
  'feBlend',
  'feColorMatrix',
  'feComponentTransfer',
  'feComposite',
  'feConvolveMatrix',
  'feDiffuseLighting',
  'feDisplacementMap',
  'feDropShadow',
  'feFlood',
  'feFuncA',
  'feFuncB',
  'feFuncG',
  'feFuncR',
  'feGaussianBlur',
  'feImage',
  'feMerge',
  'feMergeNode',
  'feMorphology',
  'feOffset',
  'feSpecularLighting',
  'feTile',
  'feTurbulence',
  'foreignObject',
  'linearGradient',
  'marker',
  'mask',
  'metadata',
  'radialGradient',
  'pattern',
  'stop',
  'style',
  'text',
  'title',
  'tspan',
  'use',
  'symbol',
  'view',
]);

const STYLE_KEYS = new WeakMap<Element, Set<string>>();
const CLASS_LIST_KEYS = new WeakMap<Element, Set<string>>();

/**
 * 将 JSX 风格事件属性名转换为 DOM 事件名。
 *
 * @param {string} prop - 属性名，例如 onClick。
 * @returns {string|null} DOM 事件名，非事件属性返回 null。
 */
function eventName(prop: string): string | null {
  if (!/^on[A-Z]/.test(prop) && !/^on[a-z]/.test(prop)) return null;
  return prop.slice(2).toLowerCase();
}

/**
 * 设置元素 style。
 *
 * 支持 null 清空、字符串 cssText 和对象形式的逐项样式绑定。
 *
 * @param {HTMLElement|SVGElement} el - 目标元素。
 * @param {string|Object|null} value - 样式值。
 * @returns {void}
 */
export function setStyle(el: any, value: any): void {
  if (value == null) {
    el.removeAttribute('style');
    STYLE_KEYS.delete(el);
    return;
  }

  if (typeof value === 'string') {
    el.style.cssText = value;
    STYLE_KEYS.delete(el);
    return;
  }

  const previous = STYLE_KEYS.get(el) || new Set<string>();
  const next = new Set<string>();
  const styleMap = value || {};

  Object.keys(styleMap).forEach((name) => {
    next.add(name);
    previous.delete(name);
    const styleValue = access(styleMap[name]);
    el.style[name] = styleValue == null ? '' : String(styleValue);
  });

  previous.forEach((name) => {
    el.style[name] = '';
  });

  STYLE_KEYS.set(el, next);
}

export function setStyleProperty(el: any, name: string, value: any): void {
  const keys = STYLE_KEYS.get(el);
  keys?.delete(name);
  const styleValue = access(value);
  el.style[name] = styleValue == null ? '' : String(styleValue);
}

export function setClassList(
  el: Element,
  value: Record<string, any> | null | undefined
): void {
  const previous = CLASS_LIST_KEYS.get(el) || new Set<string>();
  const next = new Set<string>();
  const classMap = value || {};

  Object.keys(classMap).forEach((name) => {
    next.add(name);
    previous.delete(name);
    el.classList.toggle(name, !!access(classMap[name]));
  });

  previous.forEach((name) => {
    el.classList.remove(name);
  });

  CLASS_LIST_KEYS.set(el, next);
}

/**
 * 设置 JSX ref。
 *
 * 函数 ref 会被调用，对象 ref 会写入 current。
 *
 * @param {Function|Object} ref - ref 参数。
 * @param {Element} el - DOM 元素。
 * @returns {void}
 */
function setRef(ref: any, el: Element): void {
  if (!ref) return;
  if (typeof ref === 'function') ref(el);
  else if (typeof ref === 'object') ref.current = el;
}

/**
 * 设置 JSX/DOM 属性。
 *
 * 该函数统一处理 children/key/ref/class/classList/style、布尔属性、DOM property 和 attribute 回退。
 *
 * @param {Element} el - 目标元素。
 * @param {string} name - 属性名。
 * @param {*} value - 属性值。
 * @returns {void}
 */
function setProperty(el: any, name: string, value: any): void {
  if (name === 'children' || name === 'key') return;

  if (name === 'ref') {
    setRef(value, el);
    return;
  }

  if (name === 'class' || name === 'className') {
    const next = value == null ? '' : String(value);
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
      el.setAttribute('class', next);
    } else {
      el.className = next;
    }
    return;
  }

  if (name === 'classList') {
    setClassList(el, value);
    return;
  }

  if (name === 'style') {
    setStyle(el, value);
    return;
  }

  const attrName = name === 'htmlFor' ? 'for' : name;

  if (value == null || value === false) {
    el.removeAttribute(attrName);
    if (name in el && typeof el[name] !== 'function') {
      try {
        el[name] = value == null ? '' : false;
      } catch {
        // Ignore readonly DOM properties.
      }
    }
    return;
  }

  if (value === true) {
    el.setAttribute(attrName, '');
    if (name in el) {
      try {
        el[name] = true;
      } catch {
        // Ignore readonly DOM properties.
      }
    }
    return;
  }

  if (name in el && attrName !== 'list' && attrName !== 'type') {
    try {
      el[name] = value;
      return;
    } catch {
      // Fall through to setAttribute for readonly DOM properties.
    }
  }

  el.setAttribute(attrName, String(value));
}

/**
 * 应用单个 JSX 属性。
 *
 * 事件属性会注册监听器；函数值属性会创建 effect 自动更新。
 *
 * @param {Element} el - 目标元素。
 * @param {string} name - 属性名。
 * @param {*} value - 属性值。
 * @returns {void}
 */
export function applyProp(el: Element, name: string, value: any): void {
  const event = eventName(name);
  if (event && typeof value === 'function') {
    el.addEventListener(event, value);
    onCleanup(() => el.removeEventListener(event, value));
    return;
  }

  if (
    isAccessor(value) &&
    name !== 'ref' &&
    name !== 'children' &&
    name !== 'key'
  ) {
    createEffect(() => setProperty(el, name, value()));
  } else {
    setProperty(el, name, value);
  }
}
