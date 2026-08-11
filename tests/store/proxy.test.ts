import { describe, expect, it } from 'vitest';

import {
  createDeepStore,
  createEffect,
  createReadonly,
  flushSync,
  snapshot,
} from '../../src/index';

describe('store proxy module', () => {
  it('tracks deep property writes without DOM dependencies', () => {
    const state = createDeepStore({
      user: { name: 'Ada' },
      items: ['a'],
    });
    const names: string[] = [];

    createEffect(() => {
      names.push(state.user.name);
    });

    flushSync(() => {
      state.user.name = 'Grace';
    });

    expect(names).toEqual(['Ada', 'Grace']);
    expect(snapshot(state)).toEqual({
      user: { name: 'Grace' },
      items: ['a'],
    });
  });

  it('keeps readonly stores immutable at runtime', () => {
    const state = createReadonly({ count: 1 });

    (state as { count: number }).count = 2;

    expect(state.count).toBe(1);
  });
});
