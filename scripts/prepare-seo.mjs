import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DEFAULT_SITE_URL } from '../site.config.mjs';

const dist = join(process.cwd(), 'dist');
const contentPath = join(process.cwd(), 'public', 'data', 'site.json');
const htmlPath = join(dist, 'index.html');
const rawSiteUrl = String(process.env.VITE_SITE_URL || '').trim() || DEFAULT_SITE_URL;
let siteUrl = '';
if (rawSiteUrl) {
  try {
    const parsed = new URL(rawSiteUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error();
    siteUrl = parsed.toString().replace(/\/+$/, '');
  } catch {
    throw new Error('[SEO] VITE_SITE_URL must be a valid HTTPS URL without query parameters or a hash.');
  }
}
const repositoryName = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';
const siteUrlObject = new URL(siteUrl);
const sitePath = siteUrlObject.pathname.replace(/\/+$/, '');
const isGitHubPagesHost = siteUrlObject.hostname.endsWith('github.io');
const basePath = isGitHubPagesHost
  ? (sitePath ? `${sitePath}/` : (repositoryName.endsWith('.github.io') || !repositoryName ? '/' : `/${repositoryName}/`))
  : '/';
const html = await readFile(htmlPath, 'utf8');
const content = JSON.parse(await readFile(contentPath, 'utf8'));
const seoSettings = { site_title: 'Zayzo Music — Roblox Games, Audio IDs & Music', site_description: 'Discover Roblox games, audio IDs, Roblox news and a curated music library.', default_social_image: 'og-cover.svg', site_keywords: '', allow_indexing: true, ...(content.seo_settings || {}) };

const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeText = (value, fallback = '') => String(value ?? fallback).trim();
const isoDate = (value) => { const time = Date.parse(value || ''); return Number.isFinite(time) ? new Date(time).toISOString() : ''; };
const paragraphs = (value) => safeText(value).split(/\r?\n/).filter(Boolean).map((line) => `<p>${esc(line)}</p>`).join('');
const slugify = (value = '') => {
  const text = String(value).toLowerCase().trim();
  const slug = text.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (slug) return slug;
  let hash = 2166136261;
  for (const char of text) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619); }
  return `item-${(hash >>> 0).toString(36)}`;
};
const trackSlug = (track) => `${slugify(track?.title || 'track')}-${String(track?.id || 'preview').replace(/-/g, '').slice(-6)}`;
const codeSlug = (item) => `${slugify(item?.game_name || item?.reward || 'roblox-audio')}-${String(item?.code || 'audio').replace(/[^a-z0-9]/gi, '').slice(-10)}-${String(item?.id || '').replace(/[^a-z0-9]/gi, '').slice(-5)}`;
const gameSlug = (game) => game.slug || slugify(game.title);
const newsSlug = (article) => article.slug || slugify(article.title);
const routeUrl = (route = '') => siteUrl ? `${siteUrl}/${route ? `${route.replace(/^\/+|\/+$/g, '')}/` : ''}` : `${basePath}${route ? `${route.replace(/^\/+|\/+$/g, '')}/` : ''}`;
const imageUrl = (value) => {
  const raw = safeText(value);
  if (/^https:\/\//i.test(raw)) return raw;
  if (!raw || /^(?:data:|blob:|javascript:)/i.test(raw)) return '';
  return siteUrl ? `${siteUrl}/${raw.replace(/^\/+/, '')}` : `${basePath}${raw.replace(/^\/+/, '')}`;
};
const published = (items) => (items || []).filter((item) => item?.published !== false && !item?.vip_required);
const seoFor = (item, defaultTitle, defaultDescription, defaultImage = '') => ({
  title: safeText(item?.seo_title, defaultTitle).slice(0, 100),
  description: safeText(item?.seo_description, defaultDescription).slice(0, 200),
  image: imageUrl(item?.seo_image || defaultImage || seoSettings.default_social_image),
  noindex: item?.seo_noindex === true || seoSettings.allow_indexing === false,
});
const pages = [];

for (const game of published(content.games)) {
  const defaultTitle = `${safeText(game.title, 'Roblox Game')} | Zayzo Music`;
  const defaultDescription = safeText(game.description, 'Discover this Roblox game on Zayzo Music.').slice(0, 155);
  const image = imageUrl(game.image_url);
  const seo = seoFor(game, defaultTitle, defaultDescription, game.image_url);
  const { title, description } = seo;
  const body = `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${esc(routeUrl(''))}">Zayzo Music</a> / <a href="${esc(routeUrl('games'))}">Roblox Games</a></nav><article><h1>${esc(game.title || 'Roblox Game')}</h1>${game.genre ? `<p class="seo-kicker">${esc(game.genre)}</p>` : ''}${image ? `<img class="seo-cover" src="${esc(image)}" alt="${esc(game.title || 'Roblox game')}" />` : ''}${paragraphs(game.description || 'Discover this Roblox game on Zayzo Music.')}${game.game_url && /^https:\/\//i.test(game.game_url) ? `<p><a href="${esc(game.game_url)}" rel="nofollow noopener">Open on Roblox</a></p>` : ''}</article></main>`;
  pages.push({ route: `games/${gameSlug(game)}`, title, description, type: 'game', image: seo.image, noindex: seo.noindex, body, lastmod: isoDate(game.updated_at || game.created_at), structured: { '@context': 'https://schema.org', '@type': 'VideoGame', name: safeText(game.title), description, gamePlatform: 'Roblox', url: routeUrl(`games/${gameSlug(game)}`) } });
}

for (const item of published(content.codes).filter((x) => x.kind === 'audio' || x.category === 'audio')) {
  const route = `audio/${codeSlug(item)}`;
  const defaultTitle = `${safeText(item.game_name, 'Roblox Audio')} · ${safeText(item.code)} | Zayzo Music`;
  const defaultDescription = `${safeText(item.reward, 'Roblox audio ID')} · Roblox audio code ${safeText(item.code)}. Copy and use this audio ID in Roblox. Zayzo Music.`.slice(0, 155);
  const seo = seoFor(item, defaultTitle, defaultDescription);
  const { title, description } = seo;
  const body = `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${esc(routeUrl(''))}">Zayzo Music</a> / <a href="${esc(routeUrl('audio'))}">Roblox Audio IDs</a></nav><article><p class="seo-kicker">ROBLOX AUDIO ID</p><h1>${esc(item.game_name || 'Roblox Audio')}</h1><p>${esc(item.reward || 'Roblox audio ID')}</p><div class="seo-audio-id"><strong>${esc(item.code)}</strong></div>${paragraphs(item.description || 'Use this audio ID in a Roblox audio field.')}${item.verified_at ? `<p class="seo-meta">Zayzo verified · ${esc(String(item.verified_at).slice(0, 10))}</p>` : ''}${item.created_at ? `<p class="seo-meta">Added · ${esc(String(item.created_at).slice(0, 10))}</p>` : ''}</article></main>`;
  pages.push({ route, title, description, type: 'audio', image: seo.image, noindex: seo.noindex, body, lastmod: isoDate(item.updated_at || item.created_at), structured: null });
}

for (const article of published(content.news)) {
  const route = `news/${newsSlug(article)}`;
  const defaultTitle = `${safeText(article.title, 'Roblox News')} | Zayzo Music`;
  const defaultDescription = safeText(article.excerpt || article.body, 'Roblox news and updates on Zayzo Music.').slice(0, 155);
  const image = imageUrl(article.image_url);
  const seo = seoFor(article, defaultTitle, defaultDescription, article.image_url);
  const { title, description } = seo;
  const date = article.published_at || article.created_at || '';
  const body = `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${esc(routeUrl(''))}">Zayzo Music</a> / <a href="${esc(routeUrl('news'))}">News</a></nav><article>${article.topic ? `<p class="seo-kicker">${esc(article.topic)}</p>` : ''}<h1>${esc(article.title || 'Roblox News')}</h1>${date ? `<p class="seo-meta">${esc(String(date).slice(0, 10))}</p>` : ''}${image ? `<img class="seo-cover" src="${esc(image)}" alt="${esc(article.title || 'News image')}" />` : ''}${article.excerpt ? `<p class="seo-lead">${esc(article.excerpt)}</p>` : ''}${paragraphs(article.body || article.excerpt || '')}</article></main>`;
  const structured = { '@context': 'https://schema.org', '@type': 'Article', headline: safeText(article.title), description, datePublished: isoDate(date) || undefined, image: image || undefined, author: { '@type': 'Organization', name: 'Zayzo Music' }, publisher: { '@type': 'Organization', name: 'Zayzo Music' }, mainEntityOfPage: routeUrl(route) };
  pages.push({ route, title, description, type: 'article', image: seo.image || image, noindex: seo.noindex, body, lastmod: isoDate(article.updated_at || date), structured });
}

for (const track of published(content.tracks)) {
  const route = `music/${trackSlug(track)}`;
  const defaultTitle = `${safeText(track.title, 'Roblox Music')} | Zayzo Music`;
  const defaultDescription = safeText(track.description, `${safeText(track.artist, 'Music')} on Zayzo Music.`).slice(0, 155);
  const image = imageUrl(track.cover_url);
  const seo = seoFor(track, defaultTitle, defaultDescription, track.cover_url);
  const { title, description } = seo;
  const body = `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${esc(routeUrl(''))}">Zayzo Music</a> / <a href="${esc(routeUrl('music'))}">Music</a></nav><article><p class="seo-kicker">ZAYZO MUSIC LIBRARY</p><h1>${esc(track.title || 'Roblox Music')}</h1><p class="seo-lead">${esc(track.artist || 'Zayzo Music')}</p>${image ? `<img class="seo-cover" src="${esc(image)}" alt="${esc(track.title || 'Track cover')}" />` : ''}${track.genre ? `<p class="seo-meta">${esc(track.genre)}</p>` : ''}${paragraphs(track.description || 'A selection from the Zayzo Music library.')}</article></main>`;
  const structured = { '@context': 'https://schema.org', '@type': 'MusicRecording', name: safeText(track.title), byArtist: { '@type': 'MusicGroup', name: safeText(track.artist, 'Zayzo Music') }, description, image: image || undefined, url: routeUrl(route), inLanguage: ['en', 'fa'] };
  pages.push({ route, title, description, type: 'music', image: seo.image || image, noindex: seo.noindex, body, lastmod: isoDate(track.updated_at || track.created_at), structured });
}

const gamesById = new Map((content.games || []).map((item) => [String(item.id), item]));
const codesById = new Map((content.codes || []).map((item) => [String(item.id), item]));
const tracksById = new Map((content.tracks || []).map((item) => [String(item.id), item]));
for (const collection of published(content.zayzo_collections)) {
  const route = `collections/${collection.slug || slugify(collection.title)}`;
  const defaultTitle = `${safeText(collection.title, 'Music Collection')} | Zayzo Music`;
  const defaultDescription = safeText(collection.description, `Explore ${safeText(collection.title, 'this curated collection')} on Zayzo Music.`).slice(0, 155);
  const image = imageUrl(collection.cover_url);
  const seo = seoFor(collection, defaultTitle, defaultDescription, collection.cover_url);
  const { title, description } = seo;
  const entries = (Array.isArray(collection.items) ? collection.items : []).map((entry) => {
    const item = entry.type === 'games' ? gamesById.get(String(entry.id)) : entry.type === 'codes' ? codesById.get(String(entry.id)) : entry.type === 'tracks' ? tracksById.get(String(entry.id)) : null;
    if (!item || item.published === false || item.vip_required) return null;
    const itemRoute = entry.type === 'games' ? `games/${gameSlug(item)}` : entry.type === 'codes' ? `audio/${codeSlug(item)}` : `music/${trackSlug(item)}`;
    return { title: item.title || item.game_name || item.code || 'Zayzo item', route: itemRoute, kind: entry.type };
  }).filter(Boolean);
  const list = entries.length ? `<ul>${entries.map((entry) => `<li><a href="${esc(routeUrl(entry.route))}">${esc(entry.title)}</a> <span>${esc(entry.kind === 'tracks' ? 'Music' : entry.kind === 'games' ? 'Game' : 'Roblox Audio')}</span></li>`).join('')}</ul>` : '<p>Explore this curated selection from Zayzo Music.</p>';
  const body = `<main class="seo-prerender"><nav aria-label="Breadcrumb"><a href="${esc(routeUrl(''))}">Zayzo Music</a> / <a href="${esc(routeUrl('collections'))}">Collections</a></nav><article><p class="seo-kicker">ZAYZO COLLECTIONS</p><h1>${esc(collection.title || 'Music Collection')}</h1>${image ? `<img class="seo-cover" src="${esc(image)}" alt="${esc(collection.title || 'Collection cover')}" />` : ''}${paragraphs(collection.description || '')}<h2>In this collection</h2>${list}</article></main>`;
  const structured = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: safeText(collection.title), description, mainEntity: { '@type': 'ItemList', numberOfItems: entries.length, itemListElement: entries.map((entry, index) => ({ '@type': 'ListItem', position: index + 1, name: entry.title, url: routeUrl(entry.route) })) } };
  pages.push({ route, title, description, type: 'collection', image: seo.image || image, noindex: seo.noindex, body, lastmod: isoDate(collection.updated_at || collection.created_at), structured });
}

const seenRoutes = new Set();
const css = `<style>.seo-prerender{max-width:980px;margin:0 auto;padding:32px 22px 80px;color:#eaf1ff;font:16px/1.75 system-ui,sans-serif}.seo-prerender nav{margin-bottom:28px;color:#9eb0ca;font-size:13px}.seo-prerender a{color:#9edfff;text-decoration:none}.seo-prerender a:hover{text-decoration:underline}.seo-prerender h1{margin:8px 0 14px;font-size:clamp(28px,5vw,48px);line-height:1.15}.seo-prerender h2{margin-top:32px}.seo-prerender p{max-width:760px;color:#b9c6d9}.seo-prerender .seo-kicker,.seo-prerender .seo-meta{color:#8bdcf4;font-size:12px;font-weight:700;letter-spacing:.08em}.seo-prerender .seo-lead{font-size:19px;color:#dce8f8}.seo-prerender .seo-cover{display:block;width:min(100%,760px);max-height:420px;object-fit:cover;border-radius:20px;margin:22px 0;border:1px solid rgba(180,210,240,.16)}.seo-audio-id{display:inline-block;margin:12px 0;padding:14px 20px;border:1px solid rgba(139,220,244,.28);border-radius:14px;background:rgba(139,220,244,.08);font:700 22px ui-monospace,monospace}.seo-prerender li{margin:8px 0}.seo-prerender li span{margin-inline-start:8px;color:#91a5bd;font-size:12px}@media(max-width:600px){.seo-prerender{padding:24px 16px 56px}.seo-prerender h1{font-size:32px}}</style>`;
const setMeta = (source, attribute, value, replacement) => {
  const pattern = new RegExp(`<meta\\s+${attribute}="${value}"\\s+content="[^"]*"\\s*\\/?\\s*>`, 'i');
  return pattern.test(source) ? source.replace(pattern, replacement) : source.replace('</head>', `${replacement}\n</head>`);
};
for (const page of pages) {
  if (seenRoutes.has(page.route)) throw new Error(`[SEO] Duplicate generated route: ${page.route}`);
  seenRoutes.add(page.route);
  const target = join(dist, page.route, 'index.html');
  const canonical = routeUrl(page.route);
  let pageHtml = html.replace(/<title>[^<]*<\/title>/i, `<title>${esc(page.title)}</title>`);
  pageHtml = setMeta(pageHtml, 'name', 'description', `<meta name="description" content="${esc(page.description)}" />`);
  pageHtml = setMeta(pageHtml, 'property', 'og:title', `<meta property="og:title" content="${esc(page.title)}" />`);
  pageHtml = setMeta(pageHtml, 'property', 'og:description', `<meta property="og:description" content="${esc(page.description)}" />`);
  pageHtml = setMeta(pageHtml, 'property', 'og:url', `<meta property="og:url" content="${esc(canonical)}" />`);
  pageHtml = pageHtml.replace(/<meta property="og:type" content="[^"]*"\s*\/?\s*>/i, `<meta property="og:type" content="${page.type === 'article' ? 'article' : 'website'}" />`);
  pageHtml = pageHtml.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?\s*>/i, `<meta name="twitter:title" content="${esc(page.title)}" />`);
  pageHtml = pageHtml.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?\s*>/i, `<meta name="twitter:description" content="${esc(page.description)}" />`);
  pageHtml = setMeta(pageHtml, 'property', 'og:image', `<meta property="og:image" content="${esc(page.image || imageUrl(seoSettings.default_social_image))}" />`);
  pageHtml = setMeta(pageHtml, 'name', 'twitter:image', `<meta name="twitter:image" content="${esc(page.image || imageUrl(seoSettings.default_social_image))}" />`);
  pageHtml = setMeta(pageHtml, 'name', 'robots', `<meta name="robots" content="${page.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'}" />`);
  pageHtml = pageHtml.replace(/<link rel="canonical" href="[^"]*"\s*\/?\s*>/i, '');
  const extras = [`<link rel="canonical" href="${esc(canonical)}" />`];
  if (page.structured) extras.push(`<script type="application/ld+json">${JSON.stringify(page.structured).replace(/</g, '\\u003c')}</script>`);
  pageHtml = pageHtml.replace('</head>', `${css}\n${extras.join('\n')}\n</head>`);
  pageHtml = pageHtml.replace(/<div id="root">[\s\S]*?(?=<script type="module")/i, `<div id="root">${page.body}</div>\n`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, pageHtml, 'utf8');
}

let rootHtml = html;
rootHtml = rootHtml.replace(/<title>[^<]*<\/title>/i, `<title>${esc(seoSettings.site_title)}</title>`);
rootHtml = setMeta(rootHtml, 'name', 'description', `<meta name="description" content="${esc(seoSettings.site_description)}" />`);
rootHtml = setMeta(rootHtml, 'name', 'keywords', `<meta name="keywords" content="${esc(seoSettings.site_keywords || 'Zayzo Music, Roblox games, Roblox audio IDs, Roblox music, Roblox news')}" />`);
rootHtml = setMeta(rootHtml, 'property', 'og:title', `<meta property="og:title" content="${esc(seoSettings.site_title)}" />`);
rootHtml = setMeta(rootHtml, 'property', 'og:description', `<meta property="og:description" content="${esc(seoSettings.site_description)}" />`);
rootHtml = setMeta(rootHtml, 'property', 'og:url', `<meta property="og:url" content="${esc(routeUrl(''))}" />`);
rootHtml = setMeta(rootHtml, 'name', 'twitter:title', `<meta name="twitter:title" content="${esc(seoSettings.site_title)}" />`);
rootHtml = setMeta(rootHtml, 'name', 'twitter:description', `<meta name="twitter:description" content="${esc(seoSettings.site_description)}" />`);
rootHtml = setMeta(rootHtml, 'name', 'robots', `<meta name="robots" content="${seoSettings.allow_indexing === false ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'}" />`);
const rootSocialImage = imageUrl(seoSettings.default_social_image);
if (rootSocialImage) {
  rootHtml = setMeta(rootHtml, 'property', 'og:image', `<meta property="og:image" content="${esc(rootSocialImage)}" />`);
  rootHtml = setMeta(rootHtml, 'name', 'twitter:image', `<meta name="twitter:image" content="${esc(rootSocialImage)}" />`);
}
rootHtml = rootHtml.replace(/<link rel="canonical" href="[^"]*"\s*\/?\s*>/i, '');
rootHtml = rootHtml.replace('</head>', `<link rel="canonical" href="${esc(routeUrl(''))}" />\n</head>`);
rootHtml = rootHtml.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/i, (_match, opening, jsonText, closing) => {
  try { const schema = JSON.parse(jsonText); schema.url = routeUrl(''); return `${opening}\n${JSON.stringify(schema).replace(/</g, '\\u003c')}\n${closing}`; } catch { return _match; }
});
await writeFile(htmlPath, rootHtml, 'utf8');

const notFoundPath = join(dist, '404.html');
try {
  const notFound = await readFile(notFoundPath, 'utf8');
  await writeFile(notFoundPath, notFound.replace('__ZAYZO_BASE_PATH__', basePath), 'utf8');
} catch {}
if (seoSettings.allow_indexing !== false) {
  const routes = ['', 'games/', 'audio/', 'music/', 'news/', 'community/', 'trending/', 'collections/'];
  const urls = [...routes.map((route) => ({ url: routeUrl(route), lastmod: '' })), ...pages.filter((page) => !page.noindex).map((page) => ({ url: routeUrl(page.route), lastmod: page.lastmod }))];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((entry) => `  <url><loc>${esc(entry.url)}</loc>${entry.lastmod ? `<lastmod>${esc(entry.lastmod)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  await writeFile(join(dist, 'sitemap.xml'), sitemap, 'utf8');
  await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`, 'utf8');
} else {
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n`, 'utf8');
  await writeFile(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
}
console.log(`[SEO] Generated ${pages.length} static detail pages (${pages.filter((page) => !page.noindex).length} indexable). VIP-only and noindex records were excluded from the sitemap.`);
