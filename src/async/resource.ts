import {
  access,
  batch,
  createEffect,
  createSignal,
  onCleanup,
  untrack,
} from '@core';
import { emit, errorSummary } from '@devtools';
import { createDeepStore } from '@store';
import type {
  MaybeAccessor,
  ResourceAccessor,
  ResourceControls,
  ResourceFetcher,
  ResourceOptions,
  ResourceState,
} from '@signal-types/public';

// Separate results let TypeScript infer from the fetcher even when the source is callable.
export function createResource<
  T = unknown,
  S = undefined,
  E = Error,
  Result = T,
>(
  ...args:
    | [
        source: MaybeAccessor<S>,
        fetcher: ResourceFetcher<Result, S>,
        options?: ResourceOptions<Result, S, E>,
      ]
    | [fetcher: ResourceFetcher<T, S>, options?: ResourceOptions<T, S, E>]
): [ResourceAccessor<Result, E>, ResourceControls<Result, S, E>] {
  let source: MaybeAccessor<S> | undefined;
  let fetcher: ResourceFetcher<Result, S>;
  let options: ResourceOptions<T | Result, S, E>;
  if (typeof args[1] === 'function') {
    source = args[0] as MaybeAccessor<S>;
    fetcher = args[1];
    options = args[2] ?? {};
  } else {
    fetcher = args[0] as ResourceFetcher<Result, S>;
    options = args[1] ?? {};
    source = options.source;
  }
  const hasSource = source !== undefined;
  const resourceName = options.debugName || options.name;

  const initialValue = options.initialValue as Result | undefined;
  const state = createDeepStore<ResourceState<Result, E>>({
    data: initialValue,
    latest: initialValue,
    loading: false,
    error: null,
    isStale: false,
  });

  let requestId: number = 0;
  const [pending, setPending] = createSignal<Promise<Result> | null>(null);
  let loadingTimer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let disposed = false;

  const [hasResolved, setResolved] = createSignal(initialValue !== undefined);
  const [failure, setFailure] = createSignal<{ error: E } | null>(null);
  const hasData = () => hasResolved() || state.data !== undefined;

  function clearLoadingTimer(): void {
    if (loadingTimer) {
      clearTimeout(loadingTimer);
      loadingTimer = null;
    }
  }

  function setLoading(value: boolean, delay = 0): void {
    clearLoadingTimer();
    if (!value) {
      state.loading = false;
      return;
    }

    if (delay > 0) {
      state.loading = false;
      loadingTimer = setTimeout(() => {
        loadingTimer = null;
        state.loading = true;
      }, delay);
    } else {
      state.loading = true;
    }
  }

  function abortCurrent(requestId: number): void {
    if (!controller) return;
    const previous = controller;
    controller = null;
    previous.abort();
    emit('resource:abort', { name: resourceName, requestId });
  }

  function getSourceValue(value?: S): S {
    return (value === undefined && hasSource ? access(source) : value) as S;
  }

  function autoLoad(value: S): void {
    untrack(() => void load(value, false).catch(() => undefined));
  }

  /**
   * 加载数据，处理请求状态、竞态条件及错误处理。
   *
   * @param {*} value - 传递给 fetcher 的主要参数值。
   * @param {boolean} [refetching=false] - 标识当前是否为重新获取数据的操作。
   * @returns {Promise} 返回一个 Promise，解析后得到获取的数据。
   */
  function load(value: S, refetching = false): Promise<Result> {
    if (disposed) return Promise.resolve(state.data as Result);

    // 生成唯一请求ID以处理竞态条件，并获取配置的加载延迟时间
    const id = ++requestId;
    const delay = options.loadingDelay || 0;

    //  abort 前一个未完成的请求，并创建新的 AbortController
    abortCurrent(id - 1);
    if (disposed || id !== requestId)
      return pending() ?? Promise.resolve(state.data as Result);
    controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;

    let result: Result | Promise<Result>;
    try {
      result = untrack(() =>
        fetcher(value, {
          value,
          refetching,
          signal: controller?.signal,
        })
      );
    } catch (error) {
      result = Promise.reject(error);
    }

    const request = Promise.resolve(result).then(
      (data: Result) => {
        if (disposed || id !== requestId) return state.data as Result;
        clearLoadingTimer();
        controller = null;
        batch(() => {
          setResolved(true);
          state.data = data;
          state.latest = data;
          state.loading = false;
          state.isStale = false;
          void setPending(null);
        });
        emit('resource:success', {
          name: resourceName,
          requestId: id,
          stale: false,
        });
        return data;
      },
      (reason: unknown) => {
        if (disposed || id !== requestId) return state.data as Result;
        const error = reason as E;
        clearLoadingTimer();
        controller = null;
        batch(() => {
          setFailure({ error });
          state.error = error;
          state.loading = false;
          state.isStale = false;
          void setPending(null);
        });
        emit('resource:error', {
          name: resourceName,
          requestId: id,
          error: errorSummary(error),
        });
        untrack(() => options.onError?.(error));
        throw error;
      }
    );

    if (!disposed && id === requestId) {
      batch(() => {
        setFailure(null);
        state.error = null;
        state.isStale = hasData();
        setLoading(!hasData() || refetching, delay);
        void setPending(request);
      });
      emit('resource:start', {
        name: resourceName,
        requestId: id,
        value,
        refetching,
      });
    }

    return request;
  }

  onCleanup(() => {
    disposed = true;
    requestId++;
    clearLoadingTimer();
    abortCurrent(requestId - 1);
    batch(() => {
      state.loading = false;
      state.isStale = false;
      void setPending(null);
    });
  });

  if (hasSource) {
    createEffect(() => {
      autoLoad(getSourceValue());
    });
  } else {
    autoLoad(getSourceValue());
  }

  /**
   * 读取资源当前数据。
   *
   * suspense 模式下，如果首次数据仍在加载中，会抛出 pending Promise。
   * throwErrors 模式下，如果存在错误，会直接抛出该错误。
   *
   * @returns {*} 当前资源数据。
   */
  function readData(): Result | undefined {
    const request = options.suspense ? pending() : null;
    const data = state.data;
    if (request && !hasResolved() && data === undefined) throw request;
    if (options.throwErrors) {
      const rejected = failure();
      if (rejected) throw rejected.error;
    }
    return data;
  }

  const read: ResourceAccessor<Result, E> = Object.assign(readData, {
    loading: () => state.loading,
    error: () => state.error,
    latest: () => state.latest,
  });

  return [
    read,
    {
      state,
      mutate(value: Result | ((previous: Result | undefined) => Result)) {
        const next =
          typeof value === 'function'
            ? (value as (previous: Result | undefined) => Result)(state.data)
            : value;
        batch(() => {
          setResolved(true);
          state.data = next;
          state.latest = next;
        });
        emit('resource:mutate', { name: resourceName });
      },
      reload(value?: S) {
        return load(getSourceValue(value), true);
      },
      refetch(value?: S) {
        return load(getSourceValue(value), false);
      },
    },
  ];
}
