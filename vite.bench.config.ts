import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Production build of the dev-only battle benchmark page (`bench.html`), so fps is measured without React dev-mode overhead. */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: 'dist-bench', emptyOutDir: true, rollupOptions: { input: 'bench.html' } },
});
