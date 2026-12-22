import { access, createEffect, createSignal, onCleanup } from '@core';
import type { Accessor, LoadingProps, Renderable } from '@signal-types/public';

type View =
  | { status: 'pending' }
  | { status: 'ready'; value: Renderable }
  | { status: 'error'; error: unknown };

const pending: View = { status: 'pending' };

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value != null &&
    typeof (value as Partial<PromiseLike<unknown>>).then === 'function'
  );
}

/** Runs an async render accessor and switches between its loading, ready, and error views. */
export function Loading(props: LoadingProps): Accessor<Renderable> {
  return () => {
    const [view, setView] = createSignal<View>(pending);
    const [revision, retry] = createSignal(0);
    let lastSettledSuspension: PromiseLike<unknown> | undefined;

    createEffect(() => {
      revision();
      let active = true;
      onCleanup(() => {
        active = false;
      });
      const fail = (error: unknown) => {
        if (active) setView({ status: 'error', error });
      };

      try {
        const value = props.children();
        if (isThenable(value)) {
          setView(pending);
          void Promise.resolve(value).then((content) => {
            if (active) setView({ status: 'ready', value: content });
          }, fail);
        } else {
          setView({ status: 'ready', value });
        }
      } catch (error) {
        if (!isThenable(error)) {
          fail(error);
          return;
        }

        setView(pending);
        if (error === lastSettledSuspension) return;
        void Promise.resolve(error).then(() => {
          if (!active) return;
          lastSettledSuspension = error;
          retry((version) => version + 1);
        }, fail);
      }
    });

    return () => {
      const current = view();
      switch (current.status) {
        case 'pending':
          return access(props.fallback);
        case 'ready':
          return current.value;
        case 'error':
          if (props.errored === undefined) throw current.error;
          return typeof props.errored === 'function'
            ? props.errored(current.error)
            : props.errored;
      }
    };
  };
}
