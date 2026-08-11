import { insert } from '../dom/insert';
import { applyProp, SVG_TAGS } from '../dom/props';
import type { Component, ElementProps, Renderable } from '../types/public';
import { isTemplateStrings, templateToNodes } from './template';

/**
 * 规范化 JSX children。
 *
 * 显式子参数优先于 props.children，单个子节点保持原值，多个子节点保留数组。
 *
 * @param {Object} props - JSX props。
 * @param {Array} children - rest children。
 * @returns {*} 规范化后的 children。
 */
function normalizeChildren(props: any, children: any[]): any {
  if (children.length > 0) {
    return children.length === 1 ? children[0] : children;
  }
  return props?.children;
}

/**
 * JSX/ hyperscript 工厂函数。
 *
 * type 为函数时按组件调用；type 为字符串时创建 DOM/SVG 元素并应用 props 与 children。
 *
 * @param {string|Function} type - 标签名或组件函数。
 * @param {Object} props - 属性对象。
 * @param {...*} children - 子节点。
 * @returns {*} 组件结果或 DOM 元素。
 */
export function h<P extends object>(
  type: Component<P>,
  props?: P | null,
  ...children: Renderable[]
): Renderable;
export function h<K extends keyof HTMLElementTagNameMap>(
  type: K,
  props?: ElementProps<HTMLElementTagNameMap[K]> | null,
  ...children: Renderable[]
): HTMLElementTagNameMap[K];
export function h<K extends keyof SVGElementTagNameMap>(
  type: K,
  props?: ElementProps<SVGElementTagNameMap[K]> | null,
  ...children: Renderable[]
): SVGElementTagNameMap[K];
export function h(
  type: string | ((props: any) => any),
  props?: any,
  ...children: any[]
): any {
  props = props || {};
  const normalizedChildren = normalizeChildren(props, children);

  if (typeof type === 'function') {
    return (type as (props: any) => any)({
      ...props,
      children: normalizedChildren,
    });
  }

  const el = SVG_TAGS.has(type as string)
    ? document.createElementNS('http://www.w3.org/2000/svg', type)
    : document.createElement(type as string);

  Object.keys(props).forEach((name) => {
    if (name !== 'children') applyProp(el, name, props[name]);
  });

  if (normalizedChildren !== undefined) {
    insert(el, normalizedChildren);
  }

  return el;
}

/**
 * JSX classic runtime 使用的 createElement 别名。
 */
export const createElement = h;

/**
 * JSX Fragment 组件。
 *
 * @param {Object} [props={}] - Fragment props。
 * @returns {*} children 或空数组。
 */
export function Fragment(props: { children?: any } = {}): any {
  return props.children || [];
}

/**
 * JSX automatic runtime 入口。
 *
 * 同时支持被作为 tagged template 使用。
 *
 * @param {string|Function|TemplateStringsArray} type - 标签、组件或模板字符串。
 * @param {Object} props - 属性对象。
 * @param {*} key - JSX key。
 * @returns {*} 渲染结果。
 */
export function jsx(
  type: TemplateStringsArray,
  ...values: any[]
): Node | Node[];
export function jsx<P extends object>(
  type: Component<P>,
  props?: P | null,
  key?: any
): Renderable;
export function jsx<K extends keyof HTMLElementTagNameMap>(
  type: K,
  props?: ElementProps<HTMLElementTagNameMap[K]> | null,
  key?: any
): HTMLElementTagNameMap[K];
export function jsx<K extends keyof SVGElementTagNameMap>(
  type: K,
  props?: ElementProps<SVGElementTagNameMap[K]> | null,
  key?: any
): SVGElementTagNameMap[K];
export function jsx(type: any, props?: any, key?: any): any {
  if (isTemplateStrings(type)) {
    return templateToNodes(type, Array.prototype.slice.call(arguments, 1));
  }

  const nextProps = key === undefined ? props : { ...props, key };
  return h(type, nextProps);
}

/**
 * JSX automatic runtime 的多 children 入口。
 */
export const jsxs = jsx;
/**
 * JSX development runtime 入口。
 */
export const jsxDEV = jsx;
