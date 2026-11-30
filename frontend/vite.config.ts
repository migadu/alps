import { defineConfig, type Plugin } from 'vite';
import path from 'path';

// The `css` package, which the HTML sanitizer uses to parse mail CSS, is a
// Node library. Its source-map support needs fs, path and url and only runs
// with `stringify(ast, { sourcemap: true })`, which the sanitizer never asks
// for. Swap it for an empty module so the source-map libraries stay out of
// the bundle.
const dropCssSourceMaps: Plugin = {
  name: 'drop-css-source-maps',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === './source-map-support' && importer?.includes('/node_modules/css/')) {
      return '\0css-source-map-support';
    }
  },
  load(id) {
    if (id === '\0css-source-map-support') {
      return 'module.exports = function () {};';
    }
  },
};

export default defineConfig({
  plugins: [dropCssSourceMaps],
  resolve: {
    alias: {
      'lit': path.resolve(import.meta.dirname, './node_modules/lit'),
      '@lit': path.resolve(import.meta.dirname, './node_modules/@lit'),
      'openpgp': path.resolve(import.meta.dirname, './node_modules/openpgp')
    }
  },
  server: {
    proxy: {
      '^/(mailboxes|messages|quota|bimi|attachments|session|events|proxy|settings|accounts|password|webauthn|contacts|managesieve|gpg|calendar)': {
        target: 'http://localhost:1323',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // The absolute path includes the checkout and can name nested
          // dependencies. Only the innermost package determines the chunk.
          const normalized = id.replaceAll('\\', '/');
          const modules = '/node_modules/';
          const dependency = normalized.lastIndexOf(modules);
          if (dependency === -1) return;
          const [name] = normalized.slice(dependency + modules.length).split('/', 1);
          if (name === 'openpgp') return 'openpgp';
          if (name === 'temporal-polyfill' || name === 'temporal-utils') return 'calendar-temporal';
          if (name === '@tiptap' || name.startsWith('prosemirror-')) return 'editor';
          // The first paint needs some of vendor, but only the composer needs
          // the emoji table. Its own chunk keeps that download lazy.
          if (name === 'unicode-emoji' || name === 'unicode-emoji-picker') return 'emoji';
          if (name === 'lit' || name === 'lit-element' || name === 'lit-html' ||
              name === '@lit' || name === '@lit-labs') return 'lit';
          return 'vendor';
        }
      }
    }
  }
});
