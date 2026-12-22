import { access } from '@core';
import type {
  Accessor,
  ForProps,
  Renderable,
  ShowProps,
} from '@signal-types/public';
import { setFragmentCleanup } from './insert';
import { bindList } from './list';

/**
 * 条件渲染组件。
 *
 * 返回一个访问器，由 insert 或 JSX runtime 在后续渲染中消费。
 *
 * @param {Object} props - Show 参数。
 * @returns {Function} 可渲染访问器。
 */
export function Show<T = any>(props: ShowProps<T>): Accessor<Renderable> {
  return () => {
    const when = access(props.when);
    if (when) {
      return typeof props.children === 'function'
        ? props.children(when as NonNullable<T>)
        : props.children;
    }
    return access(props.fallback);
  };
}

/**
 * 列表渲染组件。
 *
 * 内部通过 bindList 维护 keyed DOM 记录。
 *
 * @param {Object} props - For 参数。
 * @returns {DocumentFragment} 包含列表锚点的片段。
 */
export function For<T = any, K = any>(props: ForProps<T, K>): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const start = document.createComment('for-start');
  const end = document.createComment('for-end');
  fragment.append(start, end);

  const dispose = bindList(
    end,
    () => access(props.each) || [],
    (item, index, itemAccessor) => {
      if (typeof props.children === 'function') {
        return props.children(itemAccessor, index);
      }
      return props.children;
    },
    {
      key: props.key,
      name: props.name,
      debugName: props.debugName,
      fallback: props.fallback,
    }
  );

  setFragmentCleanup(fragment, dispose);
  return fragment;
}
