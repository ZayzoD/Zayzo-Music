import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const publicRoot = resolve(appRoot, 'public');
const site = JSON.parse(await readFile(resolve(publicRoot, 'data/site.json'), 'utf8'));
const refs = [];
const add = (collection, record, field) => {
  const value = record?.[field];
  if (typeof value !== 'string' || !value.trim() || /^(?:https?:|data:|blob:|\/\/)/i.test(value)) return;
  const clean = value.trim().replace(/^\.\//, '').replace(/^\/+/, '');
  if (clean.split(/[\\/]/).includes('..')) { refs.push({ collection, title: record.title || record.game_name || record.code || record.id, field, value, invalid: true }); return; }
  refs.push({ collection, title: record.title || record.game_name || record.code || record.id, field, value: clean });
};
for (const [collection, records, fields] of [
  ['tracks', site.tracks || [], ['audio_url', 'cover_url', 'seo_image']],
  ['games', site.games || [], ['image_url', 'seo_image']],
  ['codes', site.codes || [], ['image_url', 'seo_image']],
  ['news', site.news || [], ['image_url', 'seo_image']],
  ['collections', site.zayzo_collections || [], ['cover_url', 'seo_image']],
  ['announcements', site.announcements || [], ['image_url']],
  ['shop_offers', site.shop_offers || [], ['image_url']],
  ['social_links', site.social_links || [], ['image_url']],
]) for (const record of records) for (const field of fields) add(collection, record, field);
add('seo_settings', { id: 'global', title: 'Default social image', default_social_image: site.seo_settings?.default_social_image }, 'default_social_image');
const missing = [];
for (const ref of refs) {
  if (ref.invalid) { missing.push({ ...ref, reason: 'unsafe relative path' }); continue; }
  try { await access(resolve(publicRoot, ref.value)); }
  catch { missing.push({ ...ref, reason: 'file not found under public/' }); }
}
console.log(`Checked ${refs.length} local asset reference(s).`);
if (missing.length) {
  console.error(`Missing/invalid assets: ${missing.length}`);
  for (const item of missing) console.error(`- ${item.collection} · ${item.title} · ${item.field}: ${item.value} (${item.reason})`);
  process.exitCode = 1;
} else console.log('All local asset references exist.');
