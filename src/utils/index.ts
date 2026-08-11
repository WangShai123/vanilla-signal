import {
  access,
  createEffect,
  createSignal,
  getOwner,
  onCleanup,
} from '../core/runtime';
import type { Accessor, MaybeAccessor, SignalOptions } from '../types/public';

export interface DebouncedOptions<T = unknown> extends SignalOptions<T> {
  initialValue?: T;
}

export interface ThrottledOptions<T = unknown> extends SignalOptions<T> {
  initialValue?: T;
  leading?: boolean;
  trailing?: boolean;
}

function resolveInitialValue<T>(
  source: MaybeAccessor<T>,
  options: DebouncedOptions<T> | ThrottledOptions<T>
): T {
  return 'initialValue' in options
    ? (options.initialValue as T)
    : access(source);
}

function now(): number {
  return Date.now();
}

export function createDebounced<T>(
  source: MaybeAccessor<T>,
  delay = 0,
  options: DebouncedOptions<T> = {}
): Accessor<T> {
  const [value, setValue] = createSignal(resolveInitialValue(source, options), {
    equals: options.equals,
    name: options.name,
    debugName: options.debugName,
  });

  createEffect(() => {
    const next = access(source);
    const timer = setTimeout(
      () => {
        setValue(next);
      },
      Math.max(0, delay)
    );

    onCleanup(() => clearTimeout(timer));
  });

  return value;
}

export function createThrottled<T>(
  source: MaybeAccessor<T>,
  delay = 0,
  options: ThrottledOptions<T> = {}
): Accessor<T> {
  const leading = options.leading !== false;
  const trailing = options.trailing !== false;
  const [value, setValue] = createSignal(resolveInitialValue(source, options), {
    equals: options.equals,
    name: options.name,
    debugName: options.debugName,
  });
  let lastRun = leading ? 0 : now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let trailingValue: T;

  if (getOwner()) {
    onCleanup(() => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
    });
  }

  createEffect(() => {
    const next = access(source);
    const elapsed = now() - lastRun;
    const wait = Math.max(0, delay - elapsed);

    if (wait <= 0) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      lastRun = now();
      setValue(next);
      return;
    }

    if (!trailing) return;
    trailingValue = next;
    if (timer) return;

    timer = setTimeout(() => {
      timer = null;
      lastRun = now();
      setValue(trailingValue);
    }, wait);
  });

  return value;
}
