import type { DevtoolsHook } from '../types/internal';

declare global {
  interface Window {
    __SIGNAL_DEVTOOLS__?: DevtoolsHook;
  }
}

// 开发工具钩子：如果在全局 window 对象上存在 __SIGNAL_DEVTOOLS__，则引用它，否则为 null
const DEVTOOLS: DevtoolsHook | null =
  typeof window !== 'undefined' ? window.__SIGNAL_DEVTOOLS__ || null : null;

/**
 * 向开发工具发送事件通知。
 *
 * @param {string} type - 事件类型名称。
 * @param {object} payload - 事件携带的数据负载。
 * @returns {void}
 */
export function emit(type: string, payload: any): void {
  DEVTOOLS?.emit?.(type, payload);
}
