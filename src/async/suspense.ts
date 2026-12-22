import { access, createMemo, createSignal, getOwner, onCleanup } from '@core';
import type { Accessor, MaybeAccessor } from '@signal-types/public';

/**
 * 创建简单的 suspense memo。
 *
 * 当 fn 抛出 Promise 时返回 fallback，并在 Promise settle 后触发重新计算。
 *
 * @param {Function} fn - 可能抛出 Promise 的读取函数。
 * @param {*|Function} fallback - pending 时返回的兜底值或访问器。
 * @returns {Function} memo 读取函数。
 */
export function createSuspense<T = any>(
  fn: () => T,
  fallback: MaybeAccessor<T>
): Accessor<T> {
  const [version, setVersion] = createSignal(0, { equals: false });
  let pending: Promise<any> | null = null;
  if (getOwner())
    onCleanup(() => {
      pending = null;
    });

  return createMemo(() => {
    version();

    try {
      const value = fn();
      pending = null;
      return value;
    } catch (error) {
      if (error instanceof Promise) {
        const promise = error as Promise<any>;
        if (pending !== promise) {
          pending = promise;
          const retry = () => {
            if (pending === promise) setVersion((value) => value + 1);
          };
          void promise.then(retry, retry);
        }
        return access(fallback);
      }
      throw error;
    }
  });
}
