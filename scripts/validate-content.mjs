import { readFile } from 'node:fs/promises';

const sitePath = new URL('../public/data/site.json', import.meta.url);
const vipPath = new URL('../public/data/vip.json', import.meta.url);
const site = JSON.parse(await readFile(sitePath, 'utf8'));
const vip = JSON.parse(await readFile(vipPath, 'utf8'));
const requiredSiteArrays = ['games', 'codes', 'tracks', 'news', 'announcements', 'suggestions', 'social_links', 'shop_offers', 'zayzo_collections'];
if (!site.request_settings || typeof site.request_settings !== 'object' || Array.isArray(site.request_settings)) throw new Error('request_settings must be an object.');
if (site.seo_settings !== undefined) {
  const seo = site.seo_settings;
  if (!seo || typeof seo !== 'object' || Array.isArray(seo)) throw new Error('seo_settings must be an object.');
  if (seo.site_title !== undefined && String(seo.site_title).length > 100) throw new Error('seo_settings.site_title is too long.');
  if (seo.site_description !== undefined && String(seo.site_description).length > 200) throw new Error('seo_settings.site_description is too long.');
  if (seo.default_social_image !== undefined && /^(?:javascript:|data:|blob:)/i.test(String(seo.default_social_image))) throw new Error('seo_settings.default_social_image is unsafe.');
  if (seo.site_keywords !== undefined && String(seo.site_keywords).length > 240) throw new Error('seo_settings.site_keywords is too long.');
  if (seo.allow_indexing !== undefined && typeof seo.allow_indexing !== 'boolean') throw new Error('seo_settings.allow_indexing must be a boolean.');
}
for (const collection of ['games','codes','tracks','news','zayzo_collections']) {
  for (const [index, item] of (site[collection] || []).entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${collection}[${index}] must be an object.`);
    if (item.seo_title !== undefined && String(item.seo_title).length > 100) throw new Error(`${collection}[${index}].seo_title is too long.`);
    if (item.seo_description !== undefined && String(item.seo_description).length > 200) throw new Error(`${collection}[${index}].seo_description is too long.`);
    if (item.seo_image !== undefined && String(item.seo_image).length > 500) throw new Error(`${collection}[${index}].seo_image is too long.`);
    if (item.seo_noindex !== undefined && typeof item.seo_noindex !== 'boolean') throw new Error(`${collection}[${index}].seo_noindex must be a boolean.`);
  }
}
if (site.appearance_settings !== undefined) {
  const settings = site.appearance_settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new Error('appearance_settings must be an object.');
  if (settings.default_theme !== undefined && !['glass','dark','ice','obsidian','amethyst','aurora','ember','paper'].includes(settings.default_theme)) throw new Error('appearance_settings.default_theme is invalid.');
  if (settings.default_motion !== undefined && !['low','medium','high'].includes(settings.default_motion)) throw new Error('appearance_settings.default_motion is invalid.');
}

for (const key of requiredSiteArrays) {
  if (!Array.isArray(site[key])) throw new Error(`public/data/site.json: \"${key}\" must be an array.`);
}
for (const key of ['memberships', 'reviewed_orders']) {
  if (!Array.isArray(vip[key])) throw new Error(`public/data/vip.json: \"${key}\" must be an array.`);
}
if (!vip.settings || typeof vip.settings !== 'object' || Array.isArray(vip.settings)) {
  throw new Error('public/data/vip.json: "settings" must be an object.');
}

const forbiddenKey = /(?:token|secret|password|service_role|private_.*|.*_private(?:_.*)?)/i;
const credentialPattern = /(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})/i;
function inspect(value, trail) {
  if (typeof value === 'string') {
    if (credentialPattern.test(value)) throw new Error(`Possible GitHub credential found in public content at ${trail}.`);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, nested] of Object.entries(value)) {
    if (forbiddenKey.test(key)) throw new Error(`Private-looking field is not allowed in public content: ${trail}.${key}`);
    inspect(nested, `${trail}.${key}`);
  }
}
inspect(site, 'site.json');
inspect(vip, 'vip.json');

console.log(`Content validated: ${requiredSiteArrays.map((key) => `${key}=${site[key].length}`).join(', ')}; memberships=${vip.memberships.length}; reviewed_orders=${vip.reviewed_orders.length}`);
