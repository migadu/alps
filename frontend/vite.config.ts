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

// Give the shell the asset graph from its own document's build, so a tab
// never needs to ask a newer server which files belong to its routes.
function routePrefetchAssets(): Plugin {
  const repository = path.resolve(import.meta.dirname, '..');
  let base = '/';
  return {
    name: 'route-prefetch-assets',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle, chunk, path: htmlPath }) {
        if (!bundle || !chunk) return;

        function collectAssets(fileName: string, files: Set<string>) {
          const file = bundle?.[fileName];
          if (!file || files.has(fileName)) return;
          files.add(fileName);
          if (file.type !== 'chunk') return;
          for (const css of file.viteMetadata?.importedCss ?? []) files.add(css);
          for (const dependency of file.imports) collectAssets(dependency, files);
        }

        const eager = new Set<string>();
        collectAssets(chunk.fileName, eager);
        const assetBase = base === './' || base === '' ? undefined : base;
        const url = (name: string) => (
          assetBase === undefined ? path.posix.relative(path.posix.dirname(htmlPath), `/${name}`) : assetBase + name
        );
        // `entry` is the page's own module, which the shell runs once every
        // file in `assets` (the entry among them) is in the HTTP cache.
        const routes: Record<string, { entry: string; assets: string[] }> = {};
        for (const file of Object.values(bundle)) {
          if (file.type !== 'chunk' || !file.isDynamicEntry || !file.facadeModuleId) continue;
          const source = path.relative(repository, file.facadeModuleId).replaceAll('\\', '/');
          const route = /^plugins\/([^/]+)\/frontend\/([^/]+-page)\.ts$/.exec(source);
          if (!route) continue;

          const files = new Set(eager);
          collectAssets(file.fileName, files);
          routes[`${route[1]}/${route[2]}`] = {
            entry: url(file.fileName),
            assets: [...files].filter(name => !eager.has(name)).sort().map(url),
          };
        }

        const orderedRoutes = Object.fromEntries(Object.keys(routes).sort().map(key => [key, routes[key]]));
        return [{
          tag: 'script',
          attrs: { type: 'application/json', id: 'alps-route-assets' },
          children: JSON.stringify(orderedRoutes).replaceAll('<', '\\u003c'),
          injectTo: 'body',
        }];
      },
    },
  };
}

export default defineConfig({
  plugins: [dropCssSourceMaps, routePrefetchAssets()],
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
