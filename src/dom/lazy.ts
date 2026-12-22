import { access, createMemo, createRoot, createSignal, onCleanup } from '@core';
import type { Accessor, LazyProps, Renderable } from '@signal-types/public';
import { insert, setFragmentCleanup } from './insert';

/** Mounts children once their position intersects the viewport and when is true. */
export function Lazy(props: LazyProps): Accessor<Renderable> {
  return () => {
    const fragment = document.createDocumentFragment();
    const anchor = document.createComment('lazy');
    const placeholder = document.createElement('span');
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.style.cssText =
      'display:block;width:1px;height:1px;pointer-events:none';
    fragment.append(anchor);

    const dispose = createRoot((dispose) => {
      const Observer =
        document.defaultView?.IntersectionObserver ??
        globalThis.IntersectionObserver;
      const [visible, setVisible] = createSignal(!Observer);
      const ready = createMemo<boolean>(
        (mounted) => mounted || (visible() && access(props.when ?? true))
      );
      let observer: IntersectionObserver | undefined;
      const stopObserving = () => {
        observer?.disconnect();
        observer = undefined;
      };
      onCleanup(() => {
        stopObserving();
        anchor.remove();
      });
      onCleanup(
        insert(
          fragment,
          () => {
            if (!ready()) return placeholder;
            stopObserving();
            return props.children();
          },
          anchor
        )
      );

      if (Observer) {
        const { root, rootMargin, threshold = 0 } = props;
        observer = new Observer(
          (entries) => {
            if (!observer) return;
            const entry = entries.at(-1);
            if (entry)
              setVisible(
                entry.isIntersecting && entry.intersectionRatio >= threshold
              );
          },
          { root, rootMargin, threshold }
        );
        observer.observe(placeholder);
      }
      return dispose;
    });

    setFragmentCleanup(fragment, dispose);
    return fragment;
  };
}
