import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` -> dist/ (prod, без dev-хука)
// `vite build --mode test` -> dist-test/ (с window.__game для бота)
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [viteSingleFile()],
  define: {
    __DEV_HOOK__: JSON.stringify(command === 'serve' || mode === 'test'),
  },
  build: {
    outDir: mode === 'test' ? 'dist-test' : 'dist',
    target: 'es2020',
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
}));
