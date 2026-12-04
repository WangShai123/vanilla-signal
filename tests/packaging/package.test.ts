import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

const root = resolve(import.meta.dirname, '../..');

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(resolve(root, path), 'utf8')) as T;
}

async function readText(path: string): Promise<string> {
  return readFile(resolve(root, path), 'utf8');
}

describe('package publishing metadata', () => {
  it('declares side-effect-free conditional exports', async () => {
    const pkg = await readJson<{
      sideEffects?: boolean;
      exports?: Record<string, unknown>;
    }>('package.json');

    expect(pkg.sideEffects).toBe(false);
    expect(pkg.exports?.['.']).toEqual({
      types: './dist/index.d.ts',
      import: './dist/index.js',
      browser: './dist/index.js',
      default: './dist/index.js',
    });
    expect(pkg.exports?.['./jsx-runtime']).toEqual(pkg.exports?.['.']);
    expect(pkg.exports?.['./jsx-dev-runtime']).toEqual(pkg.exports?.['.']);
    expect(pkg.exports?.['./utils']).toBeUndefined();
  });

  it('keeps README CDN URLs on the real package name', async () => {
    const readme = await readText('README.md');
    const zhReadme = await readText('README_zh.md');

    expect(readme).toContain('https://unpkg.com/vanilla-signal/');
    expect(readme).not.toContain('https://unpkg.com/vanillaSignal/');
    expect(zhReadme).toContain('https://unpkg.com/vanilla-signal/');
    expect(zhReadme).not.toContain('https://unpkg.com/vanillaSignal/');
  });

  it('resolves package entry and JSX runtime subpath', async () => {
    const entrySubpath = 'vanilla-signal';
    const jsxRuntimeSubpath = 'vanilla-signal/jsx-runtime';
    const entry = await import(entrySubpath);
    const jsxRuntime = await import(jsxRuntimeSubpath);

    expect(typeof entry.createSignal).toBe('function');
    expect(typeof entry.createDebounced).toBe('function');
    expect(typeof entry.createThrottled).toBe('function');
    expect(typeof jsxRuntime.jsx).toBe('function');
    expect(typeof jsxRuntime.jsxs).toBe('function');
    expect(typeof jsxRuntime.Fragment).toBe('function');
  });
});
