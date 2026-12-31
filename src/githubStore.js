export const emptyData = {
  games: [], codes: [], tracks: [], news: [], announcements: [], suggestions: [],
  social_links: [], shop_offers: [], zayzo_collections: [],
  appearance_settings: { default_theme: 'ice', default_motion: 'medium' },
  seo_settings: { site_title: 'Zayzo Music — Roblox Games, Audio IDs & Music', site_description: 'Discover Roblox games, audio IDs, Roblox news and a curated music library.', default_social_image: 'og-cover.svg', site_keywords: 'Zayzo Music, Roblox games, Roblox audio IDs, Roblox music, Roblox news', allow_indexing: true },
  request_settings: { enabled: true, contact_label: 'Telegram', contact_url: 'https://t.me/TheZayzo', greeting_fa: '', greeting_en: '' },
};

export const emptyVipData = {
  platform: 'github-pages-static',
  settings: { payment_identifier: '', payment_label: 'شناسه پرداخت', payment_instructions: '' },
  memberships: [],
  reviewed_orders: [],
  generated_at: null,
};

export const OWNER_DRAFT_KEY = 'zayzo-owner-draft-v3';
export const OWNER_VIP_DRAFT_KEY = 'zayzo-owner-vip-draft-v1';
export const USER_STATE_KEY = 'zayzo-user-state-v3';
export const ACTIVITY_LOG_KEY = 'zayzo-owner-activity-v1';
export const CONTENT_VERSIONS_KEY = 'zayzo-content-versions-v1';

export function readStoredJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : fallback;
  } catch { return fallback; }
}

export function readOwnerDraft() {
  const current = readStoredJson(OWNER_DRAFT_KEY, null);
  if (current) return { ...emptyData, ...current };
  const legacy = readStoredJson('zayzo-local-content-v1', null);
  return legacy ? { ...emptyData, ...legacy } : null;
}

export function readOwnerVipDraft() {
  const current = readStoredJson(OWNER_VIP_DRAFT_KEY, null);
  return current ? { ...emptyVipData, ...current, settings: { ...emptyVipData.settings, ...(current.settings || {}) } } : null;
}

export async function loadPublishedContent() {
  const url = 'https://raw.githubusercontent.com/ZayzoD/Zayzo-Music/refs/heads/main/Zayzo-Music-v1.4/zayzo-music/public/data/site.json';

  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not load site content (${response.status}).`);

  const parsed = await response.json();
  const migrated = { ...emptyData, ...(parsed || {}) };
  migrated.request_settings = { ...emptyData.request_settings, ...(parsed?.request_settings || {}) };
  migrated.appearance_settings = { ...emptyData.appearance_settings, ...(parsed?.appearance_settings || {}) };
  migrated.seo_settings = { ...emptyData.seo_settings, ...(parsed?.seo_settings || {}) };
  migrated.zayzo_collections = Array.isArray(parsed?.zayzo_collections) ? parsed.zayzo_collections : [];

  return migrated;
}

export async function loadPublishedVip() {
  const url = `${import.meta.env.BASE_URL || '/'}data/vip.json`;
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 404) return { ...emptyVipData };
  if (!response.ok) throw new Error(`Could not load VIP data (${response.status}).`);
  const parsed = await response.json();
  return { ...emptyVipData, ...(parsed || {}), settings: { ...emptyVipData.settings, ...(parsed?.settings || {}) } };
}

export function downloadJson(value, filename = 'site.json') {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function resolveSiteAsset(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:|\/\/)/i.test(raw)) return raw;
  const clean = raw.replace(/^\.\//, '').replace(/^\/+/, '');
  return `${import.meta.env.BASE_URL || '/'}${clean}`;
}

export function getGitHubRepository() {
  const injected = typeof __ZAYZO_GITHUB_REPO__ !== 'undefined' ? __ZAYZO_GITHUB_REPO__ : '';
  const fromLocal = localStorage.getItem('zayzo-github-repo') || '';
  const value = (fromLocal || injected || '').trim();
  return /^[\w.-]+\/[\w.-]+$/.test(value) ? value : '';
}

export function githubIssueUrl(type, title, body = '') {
  const repo = getGitHubRepository();
  if (!repo) return '';
  const url = new URL(`https://github.com/${repo}/issues/new`);
  url.searchParams.set('title', title.slice(0, 180));
  url.searchParams.set('body', body.slice(0, 6000));
  return url.toString();
}

export function openGitHubIssue(type, title, body = '', targetWindow = null) {
  const url = githubIssueUrl(type, title, body);
  if (!url) return false;
  if (targetWindow && !targetWindow.closed) targetWindow.location.assign(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

export async function loadGitHubSuggestions(repository) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(repository || ''))) throw new Error('Set a valid public repository first.');
  const response = await fetch(`https://api.github.com/repos/${repository}/issues?state=all&per_page=100&sort=created&direction=desc`, {
    headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store'
  });
  if (!response.ok) throw new Error(response.status === 403 ? 'The public issue feed is temporarily rate-limited.' : `Suggestions could not be loaded (${response.status}).`);
  const issues = await response.json();
  return issues.filter((issue) => !issue.pull_request && (/^\[Zayzo suggestion\]/i.test(String(issue.title || '')) || /^Suggestion type:/im.test(String(issue.body || ''))));
}

export async function loadGitHubVipOrders(repository) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(repository || ''))) throw new Error('Set a valid public GitHub repository first.');
  const response = await fetch(`https://api.github.com/repos/${repository}/issues?state=open&per_page=100&sort=created&direction=desc`, {
    headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store'
  });
  if (!response.ok) throw new Error(response.status === 403 ? 'GitHub API rate limit reached. Try again later.' : `GitHub Issues could not be loaded (${response.status}).`);
  const issues = await response.json();
  return issues.filter((issue) => !issue.pull_request && /ZAYZO VIP ORDER/i.test(`${issue.title || ''}\n${issue.body || ''}`));
}

export async function hashAccountId(accountId) {
  const value = String(accountId || '');
  if (!value) return '';
  if (globalThis.crypto?.subtle && globalThis.isSecureContext) {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return value;
}

export function safePublicData(data) {
  const output = { ...emptyData, ...(data || {}) };
  output.generated_at = new Date().toISOString();
  output.platform = 'github-pages-static';
  // Membership records and payment administration live in vip.json, never site.json.
  delete output.purchase_requests;
  delete output.memberships;
  delete output.audit_log;
  output.suggestions = (output.suggestions || []).filter((item) => item.status === 'approved');
  output.zayzo_collections = (output.zayzo_collections || []).map((item) => ({ ...item, items: Array.isArray(item.items) ? item.items : [] }));
  const appearance = output.appearance_settings || {};
  output.appearance_settings = {
    default_theme: ['glass','dark','ice','obsidian','amethyst','aurora','ember','paper'].includes(appearance.default_theme) ? appearance.default_theme : 'ice',
    default_motion: ['low','medium','high'].includes(appearance.default_motion) ? appearance.default_motion : 'medium',
  };
  const request = output.request_settings || {};
  output.request_settings = {
    enabled: request.enabled !== false,
    contact_label: String(request.contact_label || 'Telegram').slice(0, 60),
    contact_url: String(request.contact_url || '').slice(0, 500),
    greeting_fa: String(request.greeting_fa || '').slice(0, 240),
    greeting_en: String(request.greeting_en || '').slice(0, 240),
  };
  const seo = output.seo_settings || {};
  output.seo_settings = {
    site_title: String(seo.site_title || emptyData.seo_settings.site_title).replace(/[\r\n]+/g, ' ').slice(0, 100),
    site_description: String(seo.site_description || emptyData.seo_settings.site_description).replace(/[\r\n]+/g, ' ').slice(0, 200),
    default_social_image: String(seo.default_social_image || 'og-cover.svg').slice(0, 500),
    site_keywords: String(seo.site_keywords || emptyData.seo_settings.site_keywords).replace(/[\r\n]+/g, ', ').slice(0, 240),
    allow_indexing: seo.allow_indexing !== false,
  };
  return output;
}

export function safePublicVipData(data) {
  const output = { ...emptyVipData, ...(data || {}) };
  const identifier = String(output.settings?.payment_identifier || '').trim();
  output.settings = {
    payment_identifier: identifier,
    payment_label: String(output.settings?.payment_label || 'شناسه پرداخت').slice(0, 80),
    payment_instructions: String(output.settings?.payment_instructions || '').slice(0, 600),
  };
  output.memberships = (output.memberships || []).map((membership) => ({
    id: String(membership.id || ''),
    account_hash: String(membership.account_hash || ''),
    status: membership.status === 'active' ? 'active' : 'expired',
    starts_at: membership.starts_at || null,
    expires_at: membership.expires_at || null,
    offer_title: String(membership.offer_title || 'VIP').slice(0, 100),
    username: String(membership.username || '').slice(0, 24),
  })).filter((membership) => /^[a-f0-9]{64}$/i.test(membership.account_hash));
  output.reviewed_orders = (output.reviewed_orders || []).map((order) => ({
    issue_id: Number(order.issue_id), status: order.status === 'approved' ? 'approved' : 'rejected',
    reviewed_at: order.reviewed_at || null,
  })).filter((order) => Number.isFinite(order.issue_id));
  output.generated_at = new Date().toISOString();
  output.platform = 'github-pages-static';
  return output;
}

export function imageFileToDataUrl(file, { maxDimension = 1440, quality = 0.78, maxBytes = 480_000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) { reject(new Error('Please choose an image file.')); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('The image could not be decoded.'));
      image.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) { reject(new Error('Image processing is unavailable in this browser.')); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let output = canvas.toDataURL('image/webp', quality);
        if (Math.ceil(output.length * 0.75) > maxBytes) output = canvas.toDataURL('image/jpeg', Math.max(0.55, quality - 0.12));
        if (Math.ceil(output.length * 0.75) > maxBytes) { reject(new Error('Image is still too large after compression. Choose a smaller image.')); return; }
        resolve(output);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
