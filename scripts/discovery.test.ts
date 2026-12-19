import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Manifest } from '../src/content/types';
import {
  buildDiscoveryAssets,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildNoscriptHtml,
  buildPageHtml,
  buildRobotsTxt,
  buildSitemapXml,
  rewriteInternalLinks,
} from './discovery';

const sample: Manifest = {
  apps: [],
  documents: [
    { slug: 'papers', title: 'Papers', body: '# Papers\n\n- Paper A\n', path: 'papers.md', kind: 'page', apps: [] },
    { slug: 'index', title: 'Home', body: '# Home\n\nSee [Bio](#bio), [Papers](#papers), [Other](#unknown).\n', path: 'index.md', kind: 'page', apps: [] },
    { slug: 'bio', title: 'Bio', body: '# Bio\n\nHello.\n', path: 'bio.md', kind: 'page', apps: [] },
  ],
};

test('rewriteInternalLinks rewrites known document hashes to .md paths only', () => {
  const out = rewriteInternalLinks(
    'See [Bio](#bio), [Missing](#nope), [Ext](https://example.com#bio).',
    new Set(['bio', 'papers']),
  );
  assert.equal(out, 'See [Bio](/bio.md), [Missing](#nope), [Ext](https://example.com#bio).');
});

test('buildDiscoveryAssets emits markdown mirrors and discovery files in reading order', () => {
  const assets = buildDiscoveryAssets(sample);
  const names = assets.map((a) => a.fileName);
  assert.deepEqual(names, ['index.md', 'bio.md', 'papers.md', 'llms.txt', 'llms-full.txt', 'robots.txt', 'sitemap.xml']);

  const indexMd = assets.find((a) => a.fileName === 'index.md')!.source;
  assert.match(indexMd, /\[Bio\]\(\/bio\.md\)/);
  assert.match(indexMd, /\[Other\]\(#unknown\)/);

  const llms = buildLlmsTxt(sample);
  assert.match(llms, /https:\/\/jiangyy\.github\.io\/papers\.md/);
  assert.match(llms, /https:\/\/jiangyy\.github\.io\/llms-full\.txt/);

  const full = buildLlmsFullTxt(sample);
  assert.ok(full.indexOf('# Home') < full.indexOf('# Bio'));
  assert.ok(full.indexOf('# Bio') < full.indexOf('# Papers'));

  assert.match(buildRobotsTxt(), /Sitemap: https:\/\/jiangyy\.github\.io\/sitemap\.xml/);
  const sitemap = buildSitemapXml(sample);
  assert.match(sitemap, /<loc>https:\/\/jiangyy\.github\.io\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/jiangyy\.github\.io\/papers\.md<\/loc>/);
});

test('buildNoscriptHtml embeds pure markdown for the index page without HTML clutter', () => {
  const html = buildNoscriptHtml(sample);
  assert.match(html, /^[\n]# Home/);
  assert.match(html, /\[Papers\]\(\/papers\.md\)/);
  assert.doesNotMatch(html, /# Papers/);
  assert.doesNotMatch(html, /<(?:pre|nav|ul|li|a)\b/);
});

test('buildPageHtml derives standalone per-page HTML with that page content', () => {
  const indexHtml =
    '<html><head><link rel="canonical" href="https://jiangyy.github.io/" />' +
    '<link rel="alternate" type="text/markdown" href="/index.md" /><title>~jyy</title></head>' +
    '<body><noscript>\n# Home\n</noscript></body></html>';
  const out = buildPageHtml(indexHtml, sample.documents[0], new Set(['index', 'bio', 'papers']));
  assert.match(out, /<title>~jyy: papers<\/title>/);
  assert.match(out, /href="https:\/\/jiangyy\.github\.io\/papers"/);
  assert.match(out, /href="\/papers\.md"/);
  assert.match(out, /<noscript>\n# Papers\n\n- Paper A\n<\/noscript>/);
});

test('contentPlugin transformIndexHtml returns compact HTML + markdown before buildStart', async () => {
  const { contentPlugin } = await import('./content-plugin');
  const plugin = contentPlugin();
  const hook = plugin.transformIndexHtml as {
    handler: (html: string, ctx?: { originalUrl?: string }) => Promise<string>;
  };
  const out = await hook.handler('<!doctype html>\n<html>\n<head><title>~jyy</title></head>\n<body><div id="app"></div></body>\n</html>');
  const lines = out.trimEnd().split('\n');
  assert.match(lines[0], /^<!doctype html>.*<noscript>$/);
  assert.match(lines[1], /^# 蒋炎岩/);
  assert.equal(lines.at(-1), '</noscript></body></html>');
});
