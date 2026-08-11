import { access, createEffect } from '../core/runtime';
import { emit, errorSummary } from '../devtools/hook';
import { createDeepStore } from '../store/proxy';
import type {
  MaybeAccessor,
  ResourceAccessor,
  ResourceControls,
  ResourceFetcher,
  ResourceOptions,
  ResourceState,
} from '../types/public';

export function createResource<T, E = Error>(
  fetcher: ResourceFetcher<T, undefined>,
  options?: ResourceOptions<T, undefined, E>
): [ResourceAccessor<T, E>, ResourceControls<T, undefined, E>];
export function createResource<T, S, E = Error>(
  source: MaybeAccessor<S>,
  fetcher: ResourceFetcher<T, S>,
  options?: ResourceOptions<T, S, E>
): [ResourceAccessor<T, E>, ResourceControls<T, S, E>];
export function createResource<T = any>(
  source: any,
  fetcher?: any,
  options?: any
): [ResourceAccessor<T, any>, ResourceControls<T, any, any>] {
  if (typeof fetcher !== 'function') {
    options = fetcher || {};
    fetcher = source;
    source = options.source;
  } else {
    options = options || {};
  }
  const resourceName = options.debugName || options.name;

  const state = createDeepStore<ResourceState<T, any>>({
    data: options.initialValue,
    latest: options.initialValue,
    loading: false,
    error: null,
    isStale: false,
  });

  let requestId: number = 0;
  let pending: Promise<any> | null = null;
  let loadingTimer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;

  const hasData = () => state.data !== undefined;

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
      loadingTimer = setTimeout(() => {
        state.loading = true;
      }, delay);
    } else {
      state.loading = true;
    }
  }

  /**
   * 加载数据，处理请求状态、竞态条件及错误处理。
   *
   * @param {*} value - 传递给 fetcher 的主要参数值。
   * @param {boolean} [refetching=false] - 标识当前是否为重新获取数据的操作。
   * @returns {Promise} 返回一个 Promise，解析后得到获取的数据。
   */
  function load(value: any, refetching = false): Promise<T> {
    // 生成唯一请求ID以处理竞态条件，并获取配置的加载延迟时间
    const id = ++requestId;
    const delay = options.loadingDelay || 0;

    //  abort 前一个未完成的请求，并创建新的 AbortController
    if (controller) {
      controller.abort();
      emit('resource:abort', { name: resourceName, requestId: id - 1 });
    }
    controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;

    // 重置错误状态，更新数据陈旧状态，并根据情况设置加载状态
    state.error = null;
    state.isStale = hasData();
    setLoading(!hasData() || refetching, delay);
    emit('resource:start', {
      name: resourceName,
      requestId: id,
      value,
      refetching,
    });

    // 执行数据获取逻辑，处理成功响应与异常情况
    pending = Promise.resolve(
      fetcher(value, {
        value,
        refetching,
        signal: controller?.signal,
      })
    )
      .then((data: T) => {
        // 忽略过时请求的响应，更新最新数据并重置加载状态
        if (id !== requestId) return state.data;
        clearLoadingTimer();
        state.data = data;
        state.latest = data;
        state.loading = false;
        state.isStale = false;
        emit('resource:success', {
          name: resourceName,
          requestId: id,
          stale: false,
        });
        return data;
      })
      .catch((error: any) => {
        // 处理请求中止或失败的情况，仅对当前有效请求更新错误状态
        if (id !== requestId && error?.name === 'AbortError') return state.data;
        if (id === requestId) {
          clearLoadingTimer();
          state.error = error;
          state.loading = false;
          state.isStale = false;
        }
        emit('resource:error', {
          name: resourceName,
          requestId: id,
          error: errorSummary(error),
        });
        throw error;
      });

    return pending;
  }

  if (source) {
    createEffect(() => {
      // load(access(source), false);
      // void 显式忽略 Promise，表明不需要等待或处理返回值
      void load(access(source), false);
    });
  } else {
    // load(undefined, false);
    // void 显式忽略初始加载的 Promise
    void load(undefined, false);
  }

  /**
   * 读取资源当前数据。
   *
   * suspense 模式下，如果首次数据仍在加载中，会抛出 pending Promise。
   * throwErrors 模式下，如果存在错误，会直接抛出该错误。
   *
   * @returns {*} 当前资源数据。
   */
  function read(): T | undefined {
    if (
      options.suspense &&
      state.loading &&
      state.data === undefined &&
      pending
    ) {
      throw pending;
    }
    if (options.throwErrors && state.error) throw state.error;
    return state.data;
  }

  (read as ResourceAccessor<T>).loading = () => state.loading;
  (read as ResourceAccessor<T>).error = () => state.error;
  (read as ResourceAccessor<T>).latest = () => state.latest;

  return [
    read as ResourceAccessor<T>,
    {
      state,
      mutate(value: T | ((previous: T | undefined) => T)) {
        state.data =
          typeof value === 'function'
            ? (value as (previous: T | undefined) => T)(state.data)
            : value;
        state.latest = state.data;
        emit('resource:mutate', { name: resourceName });
      },
      reload(value?: any) {
        return load(
          value === undefined && source ? access(source) : value,
          true
        );
      },
      refetch(value?: any) {
        return load(
          value === undefined && source ? access(source) : value,
          false
        );
      },
    },
  ];
}
