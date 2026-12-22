import { describe, expect, it } from 'vite-plus/test';

import {
  createDeepStore,
  createEffect,
  createReadonly,
  flushSync,
  isReadonlyStore,
  isStore,
  raw,
  snapshot,
  storeVersion,
} from '../../src/index';

describe('store proxy module', () => {
  it('tracks symbol values and additions whose value is undefined', () => {
    const symbol = Symbol('field');
    const store = createDeepStore({ [symbol]: 0 } as {
      [symbol]: number;
      field?: string;
    });
    const values: unknown[] = [];
    const effect = createEffect(() =>
      values.push([store[symbol], 'field' in store, Object.keys(store)])
    );
    flushSync(() => {
      store[symbol] = 1;
    });
    flushSync(() => {
      store.field = undefined;
    });
    expect(values).toEqual([
      [0, false, []],
      [1, false, []],
      [1, true, ['field']],
    ]);
    effect.dispose();
  });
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

  it('throws readonly mutations in strict mode', () => {
    const state = createReadonly(
      { count: 1, items: ['a'] },
      { strictReadonly: true }
    );

    expect(() => {
      (state as { count: number }).count = 2;
    }).toThrow(TypeError);
    expect(() => {
      (state as unknown as { items: string[] }).items.push('b');
    }).toThrow(TypeError);
    expect(state.count).toBe(1);
    expect(state.items).toEqual(['a']);
  });

  it('exposes formal store, readonly, raw and version helpers', () => {
    const source = { count: 1 };
    const state = createDeepStore(source);

    expect(isStore(state)).toBe(true);
    expect(isStore(source)).toBe(false);
    expect(isReadonlyStore(state)).toBe(false);
    expect(raw(state, { warn: false })).toBe(source);

    const versions: number[] = [];
    createEffect(() => {
      versions.push(storeVersion(state));
    });

    flushSync(() => {
      state.count = 2;
    });

    expect(versions).toEqual([0, 1]);
  });

  it('snapshots enumerable symbol keys and keeps non-enumerable keys private', () => {
    const token = Symbol('token');
    const source = {
      name: 'Ada',
      [token]: 'secret',
    };
    Object.defineProperty(source, 'hidden', {
      value: 'private',
      enumerable: false,
    });

    const state = createDeepStore(source);
    const data = snapshot(state) as typeof source & { hidden?: string };

    expect(data.name).toBe('Ada');
    expect(data[token]).toBe('secret');
    expect(data.hidden).toBeUndefined();
  });

  it('does not proxy non-plain objects', () => {
    class User {
      name = 'Ada';
    }

    const state = createDeepStore({
      date: new Date('2026-08-11T00:00:00Z'),
      map: new Map([['a', 1]]),
      user: new User(),
    });

    expect(isStore(state.date)).toBe(false);
    expect(isStore(state.map)).toBe(false);
    expect(isStore(state.user)).toBe(false);
    expect(snapshot(state).user).toBeInstanceOf(User);
  });
});
