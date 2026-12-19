// Generates curl-friendly plain-text mirrors and automated content discovery
// files from the compiled content manifest:
//   - /<slug>.md     (verbatim macro-expanded Markdown for every page)
//   - /llms.txt      (concise AI/crawler index following the llms.txt convention)
//   - /llms-full.txt (all pages concatenated for single-request context)
//   - /robots.txt    (crawler policy + sitemap pointer)
//   - /sitemap.xml   (XML sitemap of / and all Markdown pages)
//   - <noscript>     (readable home text + direct plain-text links for curl/no-JS)
import type { Document, Manifest } from '../src/content/types';

export const SITE_ORIGIN = 'https://jiangyy.github.io';

const PREFERRED_ORDER = ['index', 'bio', 'papers', 'team', 'alumni', 'help'];

/** Stable reading order: index first, then key pages, then alphabetical. */
export function orderedDocs(docs: Document[]): Document[] {
  return [...docs].sort((a, b) => {
    const ia = PREFERRED_ORDER.indexOf(a.slug);
    const ib = PREFERRED_ORDER.indexOf(b.slug);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.slug.localeCompare(b.slug);
  });
}

/** Rewrite internal hash links like `[Bio](#bio)` to fetchable `/bio.md` paths. */
export function rewriteInternalLinks(body: string, slugs: Set<string>): string {
  return body.replace(/\]\(#([a-zA-Z0-9/_-]+)\)/g, (match, slug: string) =>
    slugs.has(slug) ? `](/${slug}.md)` : match,
  );
}

/** Escape only `<` and `&` so raw text stays readable in `curl` output. */
function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildLlmsTxt(manifest: Manifest, origin = SITE_ORIGIN): string {
  const docs = orderedDocs(manifest.documents);
  const pageLines = docs.map(
    (d) => `- [${d.slug}](${origin}/${d.slug}.md): ${d.title}`,
  );
  return [
    '# 蒋炎岩 (Yanyan Jiang)',
    '',
    '> Associate Professor at School of Computer Science, Nanjing University; Tech Lead at Cosmic Dawn AI. Research on agent-native construction of software, AgentOS, and test-time scaling.',
    '',
    'This homepage is an interactive web terminal. Every page is also published as plain-text Markdown for `curl`, search engines, and AI agents:',
    '',
    '## Pages',
    '',
    ...pageLines,
    '',
    '## Full Context',
    '',
    `- [llms-full.txt](${origin}/llms-full.txt): All pages combined in a single Markdown document.`,
    '',
  ].join('\n');
}

export function buildLlmsFullTxt(manifest: Manifest): string {
  const docs = orderedDocs(manifest.documents);
  const slugs = new Set(docs.map((d) => d.slug));
  return (
    docs
      .map((d) => rewriteInternalLinks(d.body, slugs).trimEnd())
      .join('\n\n---\n\n') + '\n'
  );
}

export function buildRobotsTxt(origin = SITE_ORIGIN): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

export function buildSitemapXml(manifest: Manifest, origin = SITE_ORIGIN): string {
  const docs = orderedDocs(manifest.documents);
  const urls = [
    `${origin}/`,
    ...docs.filter((d) => d.slug !== 'index').map((d) => `${origin}/${d.slug}`),
    `${origin}/llms.txt`,
    `${origin}/llms-full.txt`,
    ...docs.map((d) => `${origin}/${d.slug}.md`),
  ];
  const entries = urls.map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

/** Pure Markdown `<noscript>` body for a single document page (e.g. `/papers`). */
export function buildPageNoscript(doc: Document, slugs: Set<string>): string {
  return `\n${escapeHtmlText(rewriteInternalLinks(doc.body, slugs).trimEnd())}\n`;
}

/** Build the `<noscript>` body for `/`: pure Markdown of the index page with
 *  internal `#slug` links rewritten to fetchable `/<slug>.md` paths. */
export function buildNoscriptHtml(manifest: Manifest): string {
  const docs = orderedDocs(manifest.documents);
  const slugs = new Set(docs.map((d) => d.slug));
  const home = docs.find((d) => d.slug === 'index') ?? docs[0];
  if (!home) return '';
  return buildPageNoscript(home, slugs);
}

/** Collapse HTML boilerplate into one line and inject pure Markdown `<noscript>`
 *  so `curl` shows nearly zero HTML distraction around the actual page content. */
export function injectCompactNoscript(html: string, noscriptBody: string): string {
  const compact = html
    .replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
    .replace(/>\s+</g, '><')
    .trim();
  return compact.replace(/<\/body>/, `<noscript>${noscriptBody}</noscript></body>`) + '\n';
}

/** Derive a standalone `<slug>.html` page from the built `index.html` template
 *  so `curl https://jiangyy.github.io/<slug>` returns 200 OK with that page's
 *  actual Markdown content (and browsers launch the terminal on `<slug>`). */
export function buildPageHtml(
  indexHtml: string,
  doc: Document,
  slugs: Set<string>,
  origin = SITE_ORIGIN,
): string {
  const pageNoscript = buildPageNoscript(doc, slugs);
  return indexHtml
    .replace(/<title>[^<]*<\/title>/, `<title>~jyy: ${escapeHtmlText(doc.slug)}</title>`)
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/?>/,
      `<link rel="canonical" href="${origin}/${doc.slug}" />`,
    )
    .replace(
      /<link rel="alternate" type="text\/markdown" href="[^"]*"\s*\/?>/,
      `<link rel="alternate" type="text/markdown" href="/${doc.slug}.md" />`,
    )
    .replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript>${pageNoscript}</noscript>`);
}

export interface DiscoveryAsset {
  fileName: string;
  contentType: string;
  source: string;
}

/** All static plain-text & discovery files to emit into dist/ and serve in dev. */
export function buildDiscoveryAssets(manifest: Manifest, origin = SITE_ORIGIN): DiscoveryAsset[] {
  const docs = orderedDocs(manifest.documents);
  const slugs = new Set(docs.map((d) => d.slug));
  return [
    ...docs.map((d) => ({
      fileName: `${d.slug}.md`,
      contentType: 'text/markdown; charset=utf-8',
      source: rewriteInternalLinks(d.body, slugs),
    })),
    {
      fileName: 'llms.txt',
      contentType: 'text/plain; charset=utf-8',
      source: buildLlmsTxt(manifest, origin),
    },
    {
      fileName: 'llms-full.txt',
      contentType: 'text/plain; charset=utf-8',
      source: buildLlmsFullTxt(manifest),
    },
    {
      fileName: 'robots.txt',
      contentType: 'text/plain; charset=utf-8',
      source: buildRobotsTxt(origin),
    },
    {
      fileName: 'sitemap.xml',
      contentType: 'application/xml; charset=utf-8',
      source: buildSitemapXml(manifest, origin),
    },
  ];
}
