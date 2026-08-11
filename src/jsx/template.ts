import { createEffect, isAccessor, onCleanup } from '../core/runtime';
import { insert, isNode, normalizeNodes } from '../dom/insert';
import { applyProp } from '../dom/props';

/**
 * 判断值是否为标签模板字符串数组。
 *
 * @param {*} value - 待判断值。
 * @returns {boolean} 如果值是 TemplateStringsArray 则返回 true。
 */
export function isTemplateStrings(
  value: unknown
): value is TemplateStringsArray {
  return (
    Array.isArray(value) &&
    Array.isArray((value as Partial<TemplateStringsArray>).raw)
  );
}

/**
 * 将模板插值转换为 DOM 节点。
 *
 * 函数插值会创建动态占位节点并随访问器更新。
 *
 * @param {*} value - 模板插值。
 * @returns {Node|Node[]} DOM 节点或节点数组。
 */
function parseTemplateValue(value: any): Node | Node[] {
  if (isAccessor(value)) {
    const fragment = document.createDocumentFragment();
    const marker = document.createComment('jui-dynamic');
    fragment.append(marker);
    let cleanup: (() => void) | null = null;

    createEffect(() => {
      cleanup?.();
      cleanup = insert(marker.parentNode as Node, value(), marker);
    });

    onCleanup(() => cleanup?.());
    return fragment;
  }

  if (isNode(value)) return value;
  if (Array.isArray(value)) {
    const fragment = document.createDocumentFragment();
    normalizeNodes(value).forEach((node) => fragment.append(node));
    return fragment;
  }

  return document.createTextNode(value == null ? '' : String(value));
}

/**
 * 将 HTML 字符串解析为 DOM 节点。
 *
 * @param {string} markup - HTML 字符串。
 * @returns {Node|Node[]} 单个节点或节点数组。
 */
export function html(markup: string): Node | Node[] {
  const template = document.createElement('template');
  template.innerHTML = String(markup || '').trim();
  return template.content.childNodes.length === 1
    ? (template.content.firstChild as Node)
    : Array.from(template.content.childNodes);
}

/**
 * 将 tagged template 的字符串片段和插值转换为 DOM 节点。
 *
 * 属性位置的插值会通过 applyProp 绑定，节点位置的插值会替换临时 slot。
 *
 * @param {TemplateStringsArray|string[]} strings - 模板字符串片段。
 * @param {Array} values - 插值数组。
 * @returns {Node|Node[]} DOM 节点或节点数组。
 */
export function templateToNodes(
  strings: TemplateStringsArray | string[],
  values: any[]
): Node | Node[] {
  let html = '';
  const attrTokens = new Map<string, number>();
  const attrNames = new Map<number, string>();

  for (let i = 0; i < strings.length; i++) {
    html += strings[i];
    if (i < values.length) {
      const before = strings[i];
      const attrMatch = before.match(
        /([:@A-Za-z_][-:@A-Za-z0-9_.]*)\s*=\s*(['"]?)$/
      );
      if (attrMatch) {
        const token = `__JUI_ATTR_${i}__`;
        attrTokens.set(token, i);
        attrNames.set(i, attrMatch[1]);
        html += attrMatch[2] ? token : `"${token}"`;
      } else {
        html += `<jui-slot data-jui-slot="${i}"></jui-slot>`;
      }
    }
  }

  const template = document.createElement('template');
  template.innerHTML = html.trim();
  const content = template.content;

  content.querySelectorAll('jui-slot').forEach((slot) => {
    const index = Number(slot.getAttribute('data-jui-slot'));
    const parsed = parseTemplateValue(values[index]);
    slot.replaceWith(...(Array.isArray(parsed) ? parsed : [parsed]));
  });

  content.querySelectorAll('*').forEach((node) => {
    Array.from(node.attributes).forEach((attr) => {
      if (!attrTokens.has(attr.value)) return;
      const index = attrTokens.get(attr.value);
      if (index === undefined) return;
      node.removeAttribute(attr.name);
      applyProp(node, attrNames.get(index) || attr.name, values[index]);
    });
  });

  return content.childNodes.length === 1
    ? (content.firstChild as Node)
    : Array.from(content.childNodes);
}
