import { describe, expectTypeOf, it } from 'vite-plus/test';

import {
  For,
  Loading,
  Show,
  bindList,
  createDebounced,
  createDeepStore,
  createMemo,
  createReadonly,
  createResource,
  createRoot,
  createSignal,
  createThrottled,
  getDevtoolsSnapshot,
  isReadonlyStore,
  isStore,
  raw,
  storeVersion,
  createWatch,
  h,
  snapshot,
  unwrap,
  type Accessor,
  type DebouncedOptions,
  type DebugOptions,
  type ForProps,
  type MemoAccessor,
  type RawOptions,
  type ResourceControls,
  type ResourceState,
  type RootController,
  type SignalDevtoolsEvent,
  type SignalGraphSnapshot,
  type StoreOptions,
  type ThrottledOptions,
  type UnwrapStore,
  t,
} from '../../src/index';

function skipRuntimeTypeAssertions(): boolean {
  return true;
}

interface User {
  id: string;
  name: string;
  profile: {
    city: string;
  };
}

describe('public TypeScript contract', () => {
  it('keeps signal and memo accessors precise', () => {
    if (skipRuntimeTypeAssertions()) return;

    const [count, setCount] = createSignal(0);
    expectTypeOf(count).toEqualTypeOf<Accessor<number>>();
    expectTypeOf(count()).toEqualTypeOf<number>();
    expectTypeOf(setCount((value) => value + 1)).toEqualTypeOf<number>();

    // @ts-expect-error setter must receive number or number updater
    setCount('1');

    const doubled = createMemo((previous: number | undefined) => {
      expectTypeOf(previous).toEqualTypeOf<number | undefined>();
      return count() * 2;
    }, 0);
    expectTypeOf(doubled).toEqualTypeOf<MemoAccessor<number>>();
    doubled.dispose();
  });

  it('types createRoot return paths', () => {
    if (skipRuntimeTypeAssertions()) return;

    const controller = createRoot(() => {
      // no explicit return should expose the default root controller
    });
    expectTypeOf(controller).toEqualTypeOf<RootController>();
    expectTypeOf(controller.run(() => 1)).toEqualTypeOf<number | undefined>();

    const result = createRoot(() => 'ready');
    expectTypeOf(result).toEqualTypeOf<string>();
  });

  it('types createWatch single and tuple sources', () => {
    if (skipRuntimeTypeAssertions()) return;

    const [id] = createSignal('user-1');
    const [page] = createSignal(1);

    createWatch(id, (next, previous) => {
      expectTypeOf(next).toEqualTypeOf<string>();
      expectTypeOf(previous).toEqualTypeOf<string | undefined>();
    });

    createWatch([id, page] as const, (next, previous) => {
      expectTypeOf(next).toEqualTypeOf<readonly [string, number]>();
      expectTypeOf(previous).toEqualTypeOf<
        readonly [string, number] | undefined
      >();
    });
  });

  it('types resource state and controls', () => {
    if (skipRuntimeTypeAssertions()) return;

    const [id] = createSignal('user-1');
    const [user, controls] = createResource<User, string>(
      id,
      async (currentId, context) => {
        expectTypeOf(currentId).toEqualTypeOf<string>();
        expectTypeOf(context.value).toEqualTypeOf<string>();
        expectTypeOf(context.signal).toEqualTypeOf<AbortSignal | undefined>();
        return {
          id: currentId,
          name: 'Ada',
          profile: { city: 'London' },
        };
      },
      { initialValue: undefined }
    );

    expectTypeOf(user()).toEqualTypeOf<User | undefined>();
    expectTypeOf(user.latest()).toEqualTypeOf<User | undefined>();
    expectTypeOf(user.error()).toEqualTypeOf<Error | null>();
    expectTypeOf(controls).toEqualTypeOf<ResourceControls<User, string>>();
    expectTypeOf(controls.state).toEqualTypeOf<ResourceState<User, Error>>();
    expectTypeOf(controls.state.data).toEqualTypeOf<User | undefined>();
    expectTypeOf(controls.state.loading).toEqualTypeOf<boolean>();
    expectTypeOf(controls.state.error).toEqualTypeOf<Error | null>();
    expectTypeOf(controls.reload('user-2')).toEqualTypeOf<Promise<User>>();
    expectTypeOf(controls.refetch('user-3')).toEqualTypeOf<Promise<User>>();

    // @ts-expect-error reload value follows the source type
    void controls.reload(2);

    createResource(false, async (enabled) => {
      expectTypeOf(enabled).toEqualTypeOf<boolean>();
      return enabled;
    });

    const [byId, byIdControls] = createResource(id, (userId) => ({ userId }));
    expectTypeOf(byId()).toEqualTypeOf<{ userId: string } | undefined>();
    expectTypeOf(byIdControls.reload('user-2')).toEqualTypeOf<
      Promise<{ userId: string }>
    >();

    const [fromOptions] = createResource((userId) => ({ userId }), {
      source: id,
    });
    expectTypeOf(fromOptions()).toEqualTypeOf<{ userId: string } | undefined>();

    const [data, noSource] = createResource((value) => {
      expectTypeOf(value).toEqualTypeOf<undefined>();
      return 1;
    });
    expectTypeOf(data()).toEqualTypeOf<number | undefined>();
    expectTypeOf(noSource).toEqualTypeOf<ResourceControls<number, undefined>>();
  });

  it('types store readonly and unwrap helpers', () => {
    if (skipRuntimeTypeAssertions()) return;

    const state = createDeepStore<User>({
      id: 'user-1',
      name: 'Ada',
      profile: { city: 'London' },
    });
    const readonlyState = createReadonly(state);

    expectTypeOf(readonlyState.profile.city).toEqualTypeOf<string>();
    // @ts-expect-error readonly store is deeply readonly
    readonlyState.profile.city = 'Paris';

    expectTypeOf(snapshot(readonlyState)).toEqualTypeOf<UnwrapStore<User>>();
    expectTypeOf(unwrap(readonlyState)).toEqualTypeOf<UnwrapStore<User>>();

    const storeOptions: StoreOptions = { strictReadonly: true };
    const rawOptions: RawOptions = { warn: false };
    expectTypeOf(
      createDeepStore<User>(state, storeOptions)
    ).toEqualTypeOf<User>();
    expectTypeOf(raw(state, rawOptions)).toEqualTypeOf<User>();
    expectTypeOf(isStore(state)).toEqualTypeOf<boolean>();
    expectTypeOf(isReadonlyStore(readonlyState)).toEqualTypeOf<boolean>();
    expectTypeOf(storeVersion(state)).toEqualTypeOf<number>();
  });

  it('types list helpers and control-flow components', () => {
    if (skipRuntimeTypeAssertions()) return;

    const users = createDeepStore<User[]>([
      { id: '1', name: 'Ada', profile: { city: 'London' } },
    ]);
    const anchor = document.createComment('list');
    const props: ForProps<User> = {
      each: users,
      key: (user) => user.id,
      children: (user, index) => {
        expectTypeOf(user).toEqualTypeOf<Accessor<User>>();
        expectTypeOf(index()).toEqualTypeOf<number>();
        return h('span', null, user().name);
      },
    };

    bindList(
      anchor,
      users,
      (user, index, userAccessor) => {
        expectTypeOf(user).toEqualTypeOf<User>();
        expectTypeOf(index()).toEqualTypeOf<number>();
        expectTypeOf(userAccessor()).toEqualTypeOf<User>();
        return h('span', null, user.name);
      },
      { key: (user) => user.id }
    );

    expectTypeOf(For(props)).toEqualTypeOf<DocumentFragment>();
    expectTypeOf(
      Show({
        when: users[0],
        children: (user) => h('strong', null, user.name),
        fallback: 'empty',
      })()
    ).toMatchTypeOf<unknown>();
  });

  it('types template and element creation', () => {
    if (skipRuntimeTypeAssertions()) return;

    const button = h('button', {
      disabled: false,
      onClick: () => undefined,
      classList: () => ({ active: true }),
      style: () => ({ color: 'red' }),
    });
    expectTypeOf(button).toEqualTypeOf<HTMLButtonElement>();

    const svg = t('svg', { viewBox: '0 0 10 10' });
    expectTypeOf(svg).toEqualTypeOf<SVGSVGElement>();

    t(
      'button',
      {
        ref: (node) => {
          expectTypeOf(node).toEqualTypeOf<HTMLButtonElement>();
        },
      },
      'Save'
    );
    // @ts-expect-error t takes children as a third argument
    t('button', { children: 'Save' });

    const component = ({
      count,
      children,
    }: {
      count: number;
      children: (value: number) => string;
    }) => children(count);
    t(component, { count: 1 }, (value) => {
      expectTypeOf(value).toEqualTypeOf<number>();
      return String(value);
    });
    // @ts-expect-error the component requires a children callback
    t(component, { count: 1 });
    t(Loading, null, async () => 'Done');

    const templated = t`<span>typed</span>`;
    expectTypeOf(templated).toEqualTypeOf<Node | Node[]>();
  });

  it('types devtools protocol and debug options', () => {
    if (skipRuntimeTypeAssertions()) return;

    const options: DebugOptions = { debugName: 'counter' };
    createSignal(0, options);
    createRoot(
      () => {
        createWatch(
          () => 1,
          (next) => {
            expectTypeOf(next).toEqualTypeOf<number>();
          },
          { name: 'watcher' }
        );
      },
      { debugName: 'root' }
    );

    const event: SignalDevtoolsEvent<'source:update'> = {
      type: 'source:update',
      timestamp: Date.now(),
      payload: {},
    };

    expectTypeOf(event.type).toEqualTypeOf<'source:update'>();
    expectTypeOf(getDevtoolsSnapshot()).toEqualTypeOf<SignalGraphSnapshot>();
  });

  it('types debounce and throttle utility contracts', () => {
    if (skipRuntimeTypeAssertions()) return;

    const [count] = createSignal(0);
    const debouncedOptions: DebouncedOptions<number> = {
      initialValue: 0,
      equals: false,
    };
    const throttledOptions: ThrottledOptions<number> = {
      initialValue: 0,
      leading: true,
      trailing: true,
    };

    expectTypeOf(createDebounced(count, 100, debouncedOptions)).toEqualTypeOf<
      Accessor<number>
    >();
    expectTypeOf(createThrottled(count, 100, throttledOptions)).toEqualTypeOf<
      Accessor<number>
    >();
  });
});
