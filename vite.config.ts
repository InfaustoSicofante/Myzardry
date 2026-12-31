import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { mapsPlugin } from './tools/vite-maps-plugin';
import { monstersPlugin } from './tools/vite-monsters-plugin';

// Per pubblicare un editor da solo: EDITOR=1 l'editor delle mappe in dist-editor/, EDITOR=mostri quello dei mostri in dist-mostri/.
const editors: Record<string, [string, string]> = { '1': ['dist-editor', 'editor.html'], mostri: ['dist-mostri', 'mostri.html'] };
const editor = editors[process.env.EDITOR ?? ''];

export default defineConfig({
  base: './',
  plugins: [mapsPlugin(), monstersPlugin()],
  publicDir: editor ? false : 'public',
  build: editor
    ? { outDir: editor[0], emptyOutDir: true, rollupOptions: { input: { editor: resolve(__dirname, editor[1]) } } }
    : { outDir: 'dist', chunkSizeWarningLimit: 2000 },
});
