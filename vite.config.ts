import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { mapsPlugin } from './tools/vite-maps-plugin';

// EDITOR=1 costruisce solo l'editor delle mappe in dist-editor/ (per pubblicarlo da solo).
const editorOnly = process.env.EDITOR === '1';

export default defineConfig({
  base: './',
  plugins: [mapsPlugin()],
  publicDir: editorOnly ? false : 'public',
  build: editorOnly
    ? { outDir: 'dist-editor', emptyOutDir: true, rollupOptions: { input: { editor: resolve(__dirname, 'editor.html') } } }
    : { outDir: 'dist', chunkSizeWarningLimit: 2000 },
});
