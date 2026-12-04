import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import {
  createDebounced,
  createSignal,
  createThrottled,
  flushSync,
} from '../../src/index';

describe('utils module', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a debounced accessor from a signal source', () => {
    vi.useFakeTimers();

    const [source, setSource] = createSignal('a');
    const value = createDebounced(source, 100);

    expect(value()).toBe('a');

    flushSync(() => setSource('b'));
    expect(value()).toBe('a');

    vi.advanceTimersByTime(99);
    expect(value()).toBe('a');

    vi.advanceTimersByTime(1);
    expect(value()).toBe('b');
  });

  it('creates a throttled accessor with trailing updates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);

    const [source, setSource] = createSignal(0);
    const value = createThrottled(source, 100);

    expect(value()).toBe(0);

    flushSync(() => setSource(1));
    flushSync(() => setSource(2));

    expect(value()).toBe(0);

    vi.advanceTimersByTime(100);

    expect(value()).toBe(2);
  });
});
