// Vite plugin: keeps src/generated/content.ts fresh and publishes plain-text
// mirrors + per-page HTML + automated discovery files (/llms.txt, /llms-full.txt,
// /<slug>.md, /<slug>.html, /robots.txt, /sitemap.xml) in dev and production.
import type { Plugin } from 'vite';
import type { Manifest } from '../src/content/types';
import { buildContent } from './build-content';
import {
  buildDiscoveryAssets,
  buildNoscriptHtml,
  buildPageHtml,
  buildPageNoscript,
  injectCompactNoscript,
  type DiscoveryAsset,
} from './discovery';

export function contentPlugin(): Plugin {
  let manifest: Manifest | null = null;
  let assets = new Map<string, DiscoveryAsset>();

  const refresh = async (): Promise<Manifest> => {
    manifest = await buildContent();
    assets = new Map(
      buildDiscoveryAssets(manifest).map((asset) => ['/' + asset.fileName, asset]),
    );
    return manifest;
  };

  const ensureLoaded = async (): Promise<Manifest> => manifest ?? refresh();

  return {
    name: 'ghpage:content',

    async buildStart() {
      const m = await refresh();
      this.info(`content: ${m.documents.length} doc(s), ${m.apps.length} app decl(s)`);
    },

    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx) {
        const m = await ensureLoaded();
        if (m.documents.length === 0) return html;
        const reqPath = (ctx?.originalUrl ?? '').split('?')[0].replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
        const slugs = new Set(m.documents.map((d) => d.slug));
        const doc = reqPath && reqPath !== 'index' ? m.documents.find((d) => d.slug === reqPath) : undefined;
        const noscriptBody = doc ? buildPageNoscript(doc, slugs) : buildNoscriptHtml(m);
        return injectCompactNoscript(html, noscriptBody);
      },
    },

    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const m = await ensureLoaded();
        for (const asset of assets.values()) {
          this.emitFile({
            type: 'asset',
            fileName: asset.fileName,
            source: asset.source,
          });
        }
        const indexAsset = bundle['index.html'];
        if (indexAsset && indexAsset.type === 'asset' && typeof indexAsset.source === 'string') {
          const slugs = new Set(m.documents.map((d) => d.slug));
          for (const doc of m.documents) {
            if (doc.slug === 'index') continue;
            this.emitFile({
              type: 'asset',
              fileName: `${doc.slug}.html`,
              source: buildPageHtml(indexAsset.source, doc, slugs),
            });
          }
        }
      },
    },

    configureServer(server) {
      void ensureLoaded();

      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (!urlPath.endsWith('.md') && !urlPath.endsWith('.txt') && urlPath !== '/sitemap.xml') {
          return next();
        }
        await ensureLoaded();
        const asset = assets.get(urlPath);
        if (!asset) return next();
        res.statusCode = 200;
        res.setHeader('Content-Type', asset.contentType);
        res.end(asset.source);
      });

      const onChange = async (file: string) => {
        if (!file.replace(/\\/g, '/').includes('/content/')) return;
        try {
          await refresh();
          server.ws.send({ type: 'full-reload' });
          server.config.logger.info('content rebuilt', { timestamp: true });
        } catch (e) {
          server.config.logger.error(`content rebuild failed: ${String(e)}`, { error: e as Error });
        }
      };
      server.watcher.on('change', onChange);
      server.watcher.on('add', onChange);
    },
  };
}
