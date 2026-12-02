import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` -> dist/ (prod, без dev-хука)
// `vite build --mode test` -> dist-test/ (с window.__game для бота; уровень — ?level=proto)
// `vite build --mode proto` -> dist-proto/ (игра: карта мира, мастерская, арсенал; без dev-хука)
// __GAME__ — полная игра. В рекламном демо (`vite build`) он false: арсенал, его рисунки и эффекты,
// карта и мастерская вырезаются из сборки, чтобы плейабл оставался лёгким.
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'level-title',
      transformIndexHtml: (html: string) =>
        mode === 'proto' ? html.replace('<title>Бережём природу</title>', '<title>Бережём природу — прототип</title>') : html,
    },
  ],
  define: {
    __DEV_HOOK__: JSON.stringify(command === 'serve' || mode === 'test'),
    __DEFAULT_LEVEL__: JSON.stringify(mode === 'proto' ? 'proto' : 'demo'),
    __GAME__: JSON.stringify(command === 'serve' || mode !== 'production'),
  },
  build: {
    outDir: mode === 'test' ? 'dist-test' : mode === 'proto' ? 'dist-proto' : 'dist',
    target: 'es2020',
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
}));
