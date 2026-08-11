import { describe, expect, it } from 'vitest';

import {
  batch,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  flushSync,
  onCleanup,
} from '../../src/index';

describe('core runtime module', () => {
  it('tracks signals, memos and batched effect updates', () => {
    const [count, setCount] = createSignal(1);
    const doubled = createMemo(() => count() * 2);
    const values: number[] = [];

    createEffect(() => {
      values.push(doubled());
    });

    expect(values).toEqual([2]);

    flushSync(() => {
      batch(() => {
        setCount(2);
        setCount(3);
      });
    });

    expect(values).toEqual([2, 6]);
  });

  it('disposes nested cleanups with createRoot', () => {
    const cleanups: string[] = [];
    const dispose = createRoot((rootDispose) => {
      onCleanup(() => cleanups.push('cleanup'));
      return rootDispose;
    });

    dispose();

    expect(cleanups).toEqual(['cleanup']);
  });
});
