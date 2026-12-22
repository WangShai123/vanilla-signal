// Vite serves the live source. Static servers use the built package.
// const { For, Lazy, Loading, Show, createSignal, onCleanup, render, t } =
//   import.meta.env?.DEV
//     ? await import('../src/index.ts')
//     : await import('../dist/index.js');

import {
  For,
  Lazy,
  Loading,
  Show,
  createSignal,
  onCleanup,
  render,
  t,
} from '../dist/index.js';

function sessionExample() {
  const people = [
    { name: '林舟', role: '团队编辑者' },
    { name: '周宁', role: '项目观察者' },
  ];
  const [account, setAccount] = createSignal(0);
  const [signedIn, setSignedIn] = createSignal(true);
  const currentUser = () => signedIn() && people[account()];

  return t`
    <div class="bar">
      <button type="button" class="primary" onClick=${() => setSignedIn((value) => !value)}>
        ${() => (signedIn() ? '退出登录' : '登录')}
      </button>
      ${() =>
        !signedIn()
          ? ''
          : t`
        <button type="button" disabled=${() => !signedIn()} onClick=${() => setAccount((index) => 1 - index)}>切换账号</button>
      `}
      <output class="readout">${() => (signedIn() ? '已登录' : '访客')}</output>
    </div>
    <div class="stage" aria-live="polite">
      ${Show({
        when: currentUser,
        fallback: () => t`
          <div class="result">
            <div>
              <h3>请登录查看工作区</h3>
              <p class="muted">当前显示访客视图。</p>
            </div>
          </div>
        `,
        children: (user) => t`
          <div class="result">
            <span class="avatar" aria-hidden="true">${user.name[0]}</span>
            <div>
              <h3>欢迎回来，${user.name}</h3>
              <p class="muted">${user.role}</p>
            </div>
          </div>
        `,
      })}
    </div>
  `;
}

function deliveryExample() {
  const [items, setItems] = createSignal([
    { id: 1, label: '组件检查', note: '检查交互' },
    { id: 2, label: '样式验收', note: '核对小屏布局' },
    { id: 3, label: '发布说明', note: '补充使用示例' },
  ]);
  let nextId = 4;

  function addItem() {
    const id = nextId++;
    setItems((previous) => [
      ...previous,
      { id, label: `任务 ${id}`, note: '' },
    ]);
  }

  return t`
    <div class="bar">
      <button type="button" class="primary" onClick=${addItem}>新增条目</button>
      <button type="button" disabled=${() => items().length < 2} onClick=${() => setItems((previous) => [...previous].reverse())}>倒序</button>
      <button type="button" disabled=${() => items().length === 0} onClick=${() => setItems([])}>清空列表</button>
      <button type="button" onClick=${resetDelivery}>重置</button>
      <output class="readout">${() => `${items().length} 项`}</output>
    </div>
    <div class="stage">
      <ul class="list">
        ${For({
          each: items,
          key: (item) => item.id,
          fallback: () =>
            t`<li class="result muted">清单为空，点击“新增条目”继续。</li>`,
          children: (readItem, index) => {
            const item = readItem();
            return t`
              <li class="row">
                <label for=${`note-${item.id}`}>
                  <span class="position" aria-hidden="true">${() => index() + 1}</span>
                  ${item.label}
                </label>
                <input id=${`note-${item.id}`} value=${item.note} placeholder="备注" />
                <button
                  type="button"
                  class="remove-task"
                  aria-label=${`移除${item.label}`}
                  onClick=${() => setItems((previous) => previous.filter((entry) => entry.id !== item.id))}
                >×</button>
              </li>
            `;
          },
        })}
      </ul>
    </div>
  `;
}

function viewportExample() {
  const [enabled, setEnabled] = createSignal(true);
  const [mounted, setMounted] = createSignal(false);
  const scrollport = t`
    <div class="stage scrollport" role="region" aria-label="懒渲染滚动区域" tabindex="0">
      <div class="before-lazy muted">向下滚动查看卡片</div>
      <div class="lazy-slot"></div>
      <div class="after-lazy" aria-hidden="true"></div>
    </div>
  `;
  const slot = scrollport.querySelector('.lazy-slot');

  function mountCard() {
    return render(
      Lazy({
        root: scrollport,
        when: enabled,
        children: () => {
          setMounted(true);
          const [count, setCount] = createSignal(0);
          return t`
            <div class="lazy-result">
              <div>
                <h3>分析卡片已挂载</h3>
                <p class="muted">当前计数 ${count}</p>
              </div>
              <button type="button" onClick=${() => setCount((value) => value + 1)}>增加计数</button>
            </div>
          `;
        },
      }),
      slot
    );
  }

  let disposeCard = mountCard();
  onCleanup(() => disposeCard());

  function scrollToCard() {
    const offset =
      slot.getBoundingClientRect().top - scrollport.getBoundingClientRect().top;
    scrollport.scrollTop += offset - 12;
  }

  function resetMount() {
    scrollport.scrollTop = 0;
    setMounted(false);
    disposeCard = mountCard();
  }

  return t`
    <div class="bar">
      <button type="button" onClick=${scrollToCard}>滚动到卡片</button>
      <button type="button" onClick=${resetMount}>重置挂载</button>
      <label class="gate">
        <input type="checkbox" checked=${enabled} onChange=${(event) => setEnabled(event.currentTarget.checked)} />
        允许挂载
      </label>
      <output class="readout">${() => {
        if (mounted()) return '已挂载';
        return enabled() ? '待进入视口' : '挂载已暂停';
      }}</output>
    </div>
    ${scrollport}
  `;
}

function reportExample() {
  const [request, setRequest] = createSignal({
    title: '月度交付报告',
    delay: 650,
  });
  let raceTimer;

  function start(next) {
    clearTimeout(raceTimer);
    setRequest(next);
  }

  function succeed() {
    start({ title: '月度交付报告', delay: 650 });
  }

  function race() {
    start({ title: '慢请求结果', delay: 1400 });
    raceTimer = setTimeout(() => {
      setRequest({ title: '快请求结果', delay: 320 });
    }, 140);
  }

  onCleanup(() => clearTimeout(raceTimer));

  return t`
    <div class="bar">
      <button type="button" class="primary" onClick=${succeed}>模拟成功</button>
      <button type="button" onClick=${() => start({ title: '月度交付报告', delay: 520, failed: true })}>模拟失败</button>
      <button type="button" onClick=${race}>测试竞态</button>
    </div>
    <div class="stage" aria-live="polite">
      ${Loading({
        fallback: () => t`
          <div class="skeleton" aria-busy="true">
            <p class="muted">正在获取报告…</p>
            <span aria-hidden="true"></span>
            <span aria-hidden="true"></span>
          </div>
        `,
        children: async () => {
          const { title, delay, failed } = request();
          await new Promise((resolve) => setTimeout(resolve, delay));
          if (failed) throw new Error('模拟请求失败');

          return () => t`
            <div class="result">
              <div>
                <h3>${title}</h3>
                <p class="muted">请求已完成</p>
              </div>
            </div>
          `;
        },
        errored: (error) => t`
          <div class="result error">
            <div>
              <h3>报告加载失败</h3>
              <p class="muted">${error.message}</p>
              <button type="button" onClick=${succeed}>重试请求</button>
            </div>
          </div>
        `,
      })}
    </div>
  `;
}

function resetDelivery() {
  render(deliveryExample, document.getElementById('for-example'));
}

function reset() {
  render(sessionExample, document.getElementById('show-example'));
  resetDelivery();
  render(viewportExample, document.getElementById('lazy-example'));
  render(reportExample, document.getElementById('loading-example'));
}

document.getElementById('reset').addEventListener('click', reset);
reset();
