import { defineConfig } from 'vite-plus';
import type { OxfmtConfig } from 'vite-plus/fmt';
import fmtConfig from './.oxfmtrc.json' with { type: 'json' };

export default defineConfig({
  resolve: { tsconfigPaths: true },
  pack: {
    entry: 'src/index.ts',
    outDir: 'dist',
    format: ['esm', 'umd'],
    globalName: 'vanillaSignal',
    target: 'es2022',
    platform: 'browser',
    minify: true,
    clean: true,
    outputOptions: {
      comments: { annotation: false },
    },
    outExtensions({ format }) {
      return {
        js: format === 'es' ? '.js' : '.js',
      };
    },
    dts: { generator: 'tsrs' },
    exports: false,
    sourcemap: false,
  },

  lint: {
    ignorePatterns: ['dist/**'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      'no-console': ['error', { allow: ['error', 'warn'] }],
    },
  },

  fmt: fmtConfig as OxfmtConfig,
});
