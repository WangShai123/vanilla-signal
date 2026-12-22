import { getOwner, isAccessor, onCleanup } from '@core';
import { insert } from '@dom/insert';
import { applyProp } from '@dom/props';

const SHOW_COMMENT = 128;
let templateId = 0;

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
 * @param {TemplateStringsArray} strings - 模板字符串片段。
 * @param {Array} values - 插值数组。
 * @returns {Node|Node[]} DOM 节点或节点数组。
 */
export function renderTemplate(
  strings: TemplateStringsArray,
  values: readonly unknown[]
): Node | Node[] {
  let html = '';
  const attrTokens = new Map<string, number>();
  const attrNames = new Map<number, string>();
  const slotPrefix = 'signal:' + ++templateId + ':';

  for (let i = 0; i < strings.length; i++) {
    html += strings[i];
    if (i < values.length) {
      const before = strings[i];
      const attrMatch = before.match(
        /([:@A-Za-z_][-:@A-Za-z0-9_.]*)\s*=\s*(['"]?)$/
      );
      if (attrMatch) {
        const token = `__UI_ATTR_${i}__`;
        attrTokens.set(token, i);
        attrNames.set(i, attrMatch[1]);
        html += attrMatch[2] ? token : `"${token}"`;
      } else {
        html += '<!--' + slotPrefix + i + '-->';
      }
    }
  }

  const template = document.createElement('template');
  template.innerHTML = html.trim();
  const content = template.content;

  content.querySelectorAll('*').forEach((node) => {
    Array.from(node.attributes).forEach((attr) => {
      if (!attrTokens.has(attr.value)) return;
      const index = attrTokens.get(attr.value);
      if (index === undefined) return;
      node.removeAttribute(attr.name);
      applyProp(node, attrNames.get(index) || attr.name, values[index]);
    });
  });

  const comments = document.createTreeWalker(content, SHOW_COMMENT);
  const slots: Comment[] = [];
  for (let node = comments.nextNode(); node; node = comments.nextNode()) {
    if ((node as Comment).data.startsWith(slotPrefix))
      slots.push(node as Comment);
  }
  for (const slot of slots) {
    const index = Number(slot.data.slice(slotPrefix.length));
    const value = values[index];
    const cleanup = insert(
      slot.parentNode!,
      value == null || typeof value === 'boolean' ? String(value ?? '') : value,
      slot
    );
    if (!isAccessor(value)) slot.remove();
    if (getOwner()) onCleanup(cleanup);
  }

  return content.childNodes.length === 1
    ? (content.firstChild as Node)
    : Array.from(content.childNodes);
}
