import { defineConfig } from 'vitest/config';

// Wrangler imports .html files as text; do the same in tests so the whole Worker can be loaded.
export default defineConfig({
  // The Workers runtime module (imported by @sleeksky/sky/standalone) doesn't exist in Node.
  resolve: { alias: { 'cloudflare:workers': new URL('./test/stubs/cloudflare-workers.ts', import.meta.url).pathname } },
  test: { server: { deps: { inline: ['@sleeksky/sky'] } } },
  plugins: [
    {
      name: 'html-as-text',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('.html')) return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
});
