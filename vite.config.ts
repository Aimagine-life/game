import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` -> dist/ (prod, без dev-хука)
// `vite build --mode test` -> dist-test/ (с window.__game для бота; уровень — ?level=proto)
// `vite build --mode proto` -> dist-proto/ (прототип с угрозой, без dev-хука)
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'level-title',
      transformIndexHtml: (html: string) =>
        mode === 'proto' ? html.replace('<title>Лесопрорыв</title>', '<title>Прототип Лесопрорыва</title>') : html,
    },
  ],
  define: {
    __DEV_HOOK__: JSON.stringify(command === 'serve' || mode === 'test'),
    __DEFAULT_LEVEL__: JSON.stringify(mode === 'proto' ? 'proto' : 'demo'),
  },
  build: {
    outDir: mode === 'test' ? 'dist-test' : mode === 'proto' ? 'dist-proto' : 'dist',
    target: 'es2020',
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
}));
