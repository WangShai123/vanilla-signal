import { insert } from '@dom/insert';
import { applyProp, SVG_TAGS } from '@dom/props';
import type { Component, ElementProps, Renderable } from '@signal-types/public';
import { renderTemplate } from './template';

type Factory = string | Component<never>;

type TagElement<Tag> = Tag extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[Tag]
  : Tag extends keyof SVGElementTagNameMap
    ? SVGElementTagNameMap[Tag]
    : HTMLElement;

type FactoryProps<T> =
  T extends Component<infer Props> ? Props : ElementProps<TagElement<T>>;
type FactoryResult<T> = T extends string ? TagElement<T> : Renderable;
type TemplateInput = Factory | TemplateStringsArray;
type TemplateProps<T> = (T extends Component<infer Props>
  ? Omit<Props, 'children'>
  : ElementProps<TagElement<T>>) & { children?: never };
type TemplateChildren<T> =
  T extends Component<infer Props>
    ? 'children' extends keyof Props
      ? Props['children']
      : Renderable
    : Renderable;
type TemplateArgs<T> = T extends TemplateStringsArray
  ? unknown[]
  : undefined extends TemplateChildren<T>
    ? [
        props?: TemplateProps<NoInfer<T>> | null,
        children?: TemplateChildren<NoInfer<T>>,
      ]
    : [
        props: TemplateProps<NoInfer<T>> | null | undefined,
        children: TemplateChildren<NoInfer<T>>,
      ];
type TemplateResult<T> = T extends TemplateStringsArray
  ? Node | Node[]
  : FactoryResult<T>;

function createView(
  type: Factory,
  attributes: Record<string, unknown>,
  content: unknown
): Renderable {
  if (typeof type === 'function') {
    const component = type as Component<Record<string, unknown>>;
    return component({ ...attributes, children: content });
  }

  const element = SVG_TAGS.has(type)
    ? document.createElementNS('http://www.w3.org/2000/svg', type)
    : document.createElement(type);

  for (const name of Object.keys(attributes)) {
    if (name !== 'children') applyProp(element, name, attributes[name]);
  }
  if (content !== undefined) insert(element, content);

  return element;
}

/** Creates a DOM element or calls a component with variadic children. */
export function h<const T extends Factory>(
  type: T,
  props?: FactoryProps<NoInfer<T>> | null,
  ...children: Renderable[]
): FactoryResult<T> {
  const attributes = (props ?? {}) as Record<string, unknown>;
  let content = attributes.children;
  if (children.length === 1) content = children[0];
  if (children.length > 1) content = children;
  return createView(type, attributes, content) as FactoryResult<T>;
}

/** Groups children without adding a DOM element. */
export function Fragment(props: { children?: Renderable } = {}): Renderable {
  return props.children ?? [];
}

/** Renders a tagged template or creates a view with separate props and children. */
export function t<const T extends TemplateInput>(
  input: T,
  ...args: TemplateArgs<T>
): TemplateResult<T> {
  if (typeof input === 'object') {
    return renderTemplate(input, args) as TemplateResult<T>;
  }

  const [props, children] = args as [
    props?: Record<string, unknown> | null,
    children?: unknown,
  ];
  return createView(input, props ?? {}, children) as TemplateResult<T>;
}
