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
    expect(pkg.exports?.['./jsx-runtime']).toBeUndefined();
    expect(pkg.exports?.['./jsx-dev-runtime']).toBeUndefined();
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

  it('resolves the package entry with the template API', async () => {
    const entrySubpath = 'vanilla-signal';
    const entry = await import(entrySubpath);

    expect(typeof entry.createSignal).toBe('function');
    expect(typeof entry.createDebounced).toBe('function');
    expect(typeof entry.createThrottled).toBe('function');
    expect(typeof entry.t).toBe('function');
    expect(typeof entry.h).toBe('function');
    expect(typeof entry.Fragment).toBe('function');
    expect(typeof entry.Lazy).toBe('function');
    expect(typeof entry.Loading).toBe('function');
    for (const name of [
      'jsx',
      'jsxs',
      'jsxDEV',
      'createElement',
      'createComputed',
      'onDispose',
      'devtoolsSnapshot',
    ]) {
      expect(entry).not.toHaveProperty(name);
    }
  });
});
