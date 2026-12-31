import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, LockKeyhole, ArrowDownToLine, ArrowLeft, ArrowRight, AudioLines, Bell, Check, ChevronDown,
  ChevronRight, CircleHelp, Clipboard, Code2, Compass, Crown, ExternalLink, Eye, Gamepad2, Globe2,
  Heart, Headphones, ImagePlus, LayoutDashboard, LogIn, LogOut, Menu, MessageSquarePlus,
  Music2, Newspaper, Pause, Play, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, Star, Trash2, Upload,
  User, UserRound, Users, X, Zap, History as HistoryIcon, TrendingUp, Layers, Github, BellRing, Flag, BookmarkPlus, Palette, RefreshCw, Copy, CalendarClock, Shield, ListFilter, UserCog, Volume2, VolumeX, WandSparkles, ArrowUpDown, SendHorizontal, ListMusic, FileClock, SearchCheck, Wrench
} from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Flip from 'gsap/Flip';
import Lenis from 'lenis';
import { emptyData, emptyVipData, OWNER_DRAFT_KEY, OWNER_VIP_DRAFT_KEY, USER_STATE_KEY, ACTIVITY_LOG_KEY, CONTENT_VERSIONS_KEY, readStoredJson, readOwnerDraft, readOwnerVipDraft, loadPublishedContent, loadPublishedVip, loadGitHubVipOrders, loadGitHubSuggestions, hashAccountId, downloadJson, getGitHubRepository, openGitHubIssue, imageFileToDataUrl, safePublicData, safePublicVipData, resolveSiteAsset } from './githubStore';
import { messages } from './i18n';
import { mountZayzoVisualEngine } from './visualEngine.js';

gsap.registerPlugin(ScrollTrigger, Flip);

const tabs = [
  ['home', 'navHome', Compass], ['games', 'navGames', Gamepad2],
  ['robloxMusic', 'navRobloxMusic', AudioLines], ['music', 'navMusic', Music2], ['news', 'navNews', Newspaper],
  ['suggestions', 'navSuggestions', Users], ['shop', 'navShop', Star], ['favorites', 'navFavorites', Heart],
  ['trending', 'navTrending', TrendingUp], ['history', 'navHistory', HistoryIcon], ['collections', 'navCollections', Layers]
];
const types = [
  ['games', 'typeGame'], ['codes', 'typeAudio'], ['tracks', 'typeTrack'], ['announcements', 'typeAnnouncement']
];
const localOwnerPath = String(__ZAYZO_LOCAL_OWNER_PATH__ || '').replace(/^\/+|\/+$/g, '');

function makeSlug(value = '') {
  const text = String(value).toLowerCase().trim();
  const slug = text.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (slug) return slug;
  let hash = 2166136261;
  for (const char of text) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619); }
  return `item-${(hash >>> 0).toString(36)}`;
}
function trackSlug(track) { return `${makeSlug(track?.title || 'track')}-${String(track?.id || 'preview').replace(/-/g, '').slice(-6)}`; }
function codeSlug(item) { return `${makeSlug(item?.game_name || item?.reward || 'roblox-audio')}-${String(item?.code || 'audio').replace(/[^a-z0-9]/gi, '').slice(-10)}-${String(item?.id || '').replace(/[^a-z0-9]/gi, '').slice(-5)}`; }

function routeFromLocation() {
  const base = import.meta.env.BASE_URL || '/';
  const queryPath = new URLSearchParams(location.search).get('p');
  let path = queryPath || location.pathname;
  if (!queryPath && base !== '/' && path.startsWith(base)) path = path.slice(base.length);
  else path = path.replace(/^\/+/, '');
  const parts = path.split('/').filter(Boolean);
  const routes = { games:'games', codes:'robloxMusic', audio:'robloxMusic', music:'music', news:'news', community:'suggestions', shop:'shop', favorites:'favorites', trending:'trending', history:'history', collections:'collections' };
  if (import.meta.env.DEV && localOwnerPath && parts[0] === localOwnerPath) routes[localOwnerPath] = 'owner';
  return { page: routes[parts[0]] || 'home', slug: parts[1] || null, route: parts.join('/') };
}
function routePath(page, slug = null) {
  const names = { home:'', games:'games', codes:'audio', robloxMusic:'audio', music:'music', news:'news', suggestions:'community', shop:'shop', favorites:'favorites', trending:'trending', history:'history', collections:'collections' };
  const base = import.meta.env.BASE_URL || '/';
  const name = page === 'owner' && import.meta.env.DEV ? localOwnerPath : (names[page] ?? '');
  const preview = '';
  const language = new URLSearchParams(location.search).get('lang') === 'fa' ? (preview ? '&lang=fa' : '?lang=fa') : '';
  return `${base}${name ? `${name}/` : ''}${slug ? `${slug}/` : ''}${preview}${language}`;
}

function getMotionRank(level) {
  return ({ low: 0, medium: 1, high: 2, 'very-high': 3, ultra: 4 })[level] ?? 1;
}

function App() {
  const savedUserState = readStoredJson(USER_STATE_KEY, {});
  const [lang, setLang] = useState(() => new URLSearchParams(location.search).get('lang') === 'fa' ? 'fa' : (localStorage.getItem('zayzo-lang') || 'en'));
  const savedTheme = localStorage.getItem('zayzo-theme');
  const hasValidSavedTheme = ['glass', 'dark', 'ice', 'obsidian', 'amethyst', 'aurora', 'ember', 'paper'].includes(savedTheme);
  const [theme, setTheme] = useState(() => hasValidSavedTheme ? savedTheme : 'ice');
  const [motion, setMotion] = useState(() => {
    const saved = localStorage.getItem('zayzo-motion');
    return ({ extreme: 'ultra', 'veryhigh': 'very-high' })[saved] || saved || (window.matchMedia('(max-width: 760px)').matches ? 'low' : 'medium');
  });
  const motionRank = getMotionRank(motion);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const hadSavedTheme = useRef(hasValidSavedTheme);
  const hadSavedMotion = useRef(Boolean(localStorage.getItem('zayzo-motion')));
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [page, setPage] = useState(() => routeFromLocation().page);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playQueue, setPlayQueue] = useState([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [contentVersions, setContentVersions] = useState(() => readStoredJson(CONTENT_VERSIONS_KEY, {}));
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [data, setData] = useState(emptyData);
  const [vipData, setVipData] = useState(emptyVipData);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [activityLog, setActivityLog] = useState(() => readStoredJson(ACTIVITY_LOG_KEY, []));
  const [ownerSearch, setOwnerSearch] = useState('');
  const [profileHash, setProfileHash] = useState('');
  const [userProfile, setUserProfile] = useState(() => { const saved = readStoredJson('zayzo-local-profile-v1', null); return saved ? { ...saved, id: saved.id || crypto.randomUUID() } : null; });
  const session = userProfile ? { user: { id: userProfile.id, user_metadata: { username: userProfile.username } } } : null;
  const profile = userProfile;
  const [localOwnerUnlocked, setLocalOwnerUnlocked] = useState(false);
  const [favorites, setFavorites] = useState(() => Array.isArray(savedUserState.favorites) ? savedUserState.favorites : []);
  const [history, setHistory] = useState(() => Array.isArray(savedUserState.history) ? savedUserState.history : []);
  const [viewCounts, setViewCounts] = useState(() => savedUserState.viewCounts && typeof savedUserState.viewCounts === 'object' ? savedUserState.viewCounts : {});
  const [collections, setCollections] = useState(() => Array.isArray(savedUserState.collections) ? savedUserState.collections : []);
  const [notificationsSeenAt, setNotificationsSeenAt] = useState(() => savedUserState.notificationsSeenAt || '');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authUsername, setAuthUsername] = useState('');
  const [toast, setToast] = useState('');
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [selectedGame, setSelectedGame] = useState(null);
  const [ownerSection, setOwnerSection] = useState('dashboard');
  const [editing, setEditing] = useState(null);
  const [editorType, setEditorType] = useState('games');
  const [suggestionTitle, setSuggestionTitle] = useState('');
  const [suggestionBody, setSuggestionBody] = useState('');
  const [suggestionType, setSuggestionType] = useState('idea');
  const [vipContactOrder, setVipContactOrder] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const rootRef = useRef(null);
  const lenisRef = useRef(null);
  const mainContentTweenRef = useRef(null);
  const t = messages[lang] || messages.en;
  const rtl = lang === 'fa';
  const routeInfo = routeFromLocation();
  const localOwnerRouteActive = import.meta.env.DEV && Boolean(localOwnerPath) && routeInfo.route === localOwnerPath;
  const localOwnerPreview = localOwnerRouteActive && localOwnerUnlocked;
  // Owner Studio is development-only. Production builds do not route to or render the management UI.
  const ownerPanelOpen = import.meta.env.DEV && localOwnerPreview;
  const ownerMode = localOwnerPreview;
  const currentMembership = profileHash ? (vipData.memberships || []).find((membership) => membership.account_hash === profileHash && membership.status === 'active' && (!membership.starts_at || new Date(membership.starts_at).getTime() <= Date.now()) && (!membership.expires_at || new Date(membership.expires_at).getTime() > Date.now())) : null;
  const isVip = Boolean(currentMembership);
  const githubRepo = getGitHubRepository();

  const addAudit = useCallback((action, details = {}) => {
    const entry = { id: crypto.randomUUID(), action, details: String(details.summary || '').slice(0, 220), actor: String(details.actor || userProfile?.username || 'visitor').slice(0, 40), at: new Date().toISOString(), scope: 'this-browser' };
    setActivityLog((current) => [entry, ...current].slice(0, 1000));
  }, [userProfile?.username]);

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(''), 2800);
  }, []);

  const refresh = useCallback(async () => {
    const localDraft = ownerPanelOpen ? readOwnerDraft() : null;
    const localVipDraft = ownerPanelOpen ? readOwnerVipDraft() : null;
    const [contentResult, vipResult] = await Promise.allSettled([loadPublishedContent(), loadPublishedVip()]);
    const fresh = contentResult.status === 'fulfilled' ? contentResult.value : null;
    const freshVip = vipResult.status === 'fulfilled' ? vipResult.value : null;
    const normalizedLocalVip = localVipDraft
      ? { ...emptyVipData, ...localVipDraft, settings: { ...emptyVipData.settings, ...(localVipDraft.settings || {}) } }
      : null;

    if (localDraft) setData({ ...emptyData, ...localDraft });
    else if (fresh) setData(fresh);
    else setData(emptyData);

    if (normalizedLocalVip) setVipData(normalizedLocalVip);
    else if (freshVip) setVipData(freshVip);
    else setVipData(emptyVipData);

    setContentLoaded(true);
    const failures = [];
    if (!fresh && !localDraft) failures.push(contentResult.status === 'rejected' ? contentResult.reason : new Error('Published site content is unavailable.'));
    if (!freshVip && !normalizedLocalVip) failures.push(vipResult.status === 'rejected' ? vipResult.reason : new Error('Published VIP data is unavailable.'));
    if (failures.length) {
      failures.forEach((error) => console.error('Content load failed:', error));
      const message = failures.map((error) => error?.message).filter(Boolean).join(' · ') || 'Could not load published content.';
      notify(message);
    }
  }, [notify, ownerPanelOpen]);

  useEffect(() => {
    // Remove the obsolete issue-based publishing queue from older releases.
    try { localStorage.removeItem('zayzo-owner-pending-sync-v1'); } catch {}
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV || routeInfo.route !== 'owner') return;
    window.history.replaceState({}, '', import.meta.env.BASE_URL || '/');
    setPage('home');
  }, [routeInfo.route]);

  useEffect(() => {
    if (!import.meta.env.DEV || !localOwnerRouteActive) { setLocalOwnerUnlocked(false); return undefined; }
    let active = true;
    const checkLocalOwnerSession = async () => {
      try {
        const response = await fetch('/__zayzo_owner_status', { credentials: 'same-origin', cache: 'no-store' });
        const result = response.ok ? await response.json() : null;
        if (active) setLocalOwnerUnlocked(Boolean(result?.authorized));
      } catch { if (active) setLocalOwnerUnlocked(false); }
    };
    checkLocalOwnerSession();
    const interval = window.setInterval(checkLocalOwnerSession, 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [localOwnerRouteActive]);

  const recordHistory = useCallback((type, item) => {
    if (!item?.id) return;
    const key = `${type}:${item.id}`;
    setHistory((current) => [{ key, type, id: item.id, title: item.title || item.game_name || item.code || 'Untitled', at: new Date().toISOString() }, ...current.filter((entry) => entry.key !== key)].slice(0, 100));
    setViewCounts((current) => ({ ...current, [key]: Number(current[key] || 0) + 1 }));
    addAudit('content_view', { summary: `${type}: ${item.title || item.game_name || item.code || item.id}` });
  }, [addAudit]);

  const reportContent = useCallback((type, item) => {
    const title = `${type === 'code' ? 'Code' : type === 'track' ? 'Track' : 'Content'} report: ${item.title || item.game_name || item.code || item.id}`;
    const body = `Please review this item.

Type: ${type}
Item ID: ${item.id}
Title: ${item.title || item.game_name || item.code || ''}

What is wrong?
`;
    if (openGitHubIssue('bug', title, body)) notify(lang === 'fa' ? 'گزارش آماده ارسال شد.' : 'Your report is ready to submit.');
    else notify(lang === 'fa' ? 'ارسال گزارش در حال حاضر در دسترس نیست.' : 'Reporting is temporarily unavailable.');
  }, [lang, notify]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.motion = motion;
    localStorage.setItem('zayzo-lang', lang);
    localStorage.setItem('zayzo-theme', theme);
    localStorage.setItem('zayzo-motion', motion);
    document.body.classList.toggle('rtl', rtl);
  }, [lang, rtl, theme, motion]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (ownerPanelOpen) localStorage.setItem(OWNER_DRAFT_KEY, JSON.stringify(data));
  }, [data, ownerPanelOpen]);

  useEffect(() => { if (ownerPanelOpen) localStorage.setItem(OWNER_VIP_DRAFT_KEY, JSON.stringify(vipData)); }, [vipData, ownerPanelOpen]);
  useEffect(() => {
    try { localStorage.setItem(CONTENT_VERSIONS_KEY, JSON.stringify(contentVersions)); }
    catch (error) {
      // Keep the newest history when the browser's storage quota is reached.
      const compact = Object.fromEntries(Object.entries(contentVersions).map(([key, versions]) => [key, (versions || []).slice(0, 3)]));
      try { localStorage.setItem(CONTENT_VERSIONS_KEY, JSON.stringify(compact)); setContentVersions(compact); } catch { console.warn('Content version history could not be persisted:', error); }
    }
  }, [contentVersions]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(media.matches);
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (page !== 'home' || motionRank < 3 || prefersReducedMotion) return undefined;
    const host = rootRef.current?.querySelector('.hero-visual');
    if (!host) return undefined;
    return mountZayzoVisualEngine({
      root: host,
      level: motion,
      audioActive: playerPlaying,
      prefersReducedMotion,
    });
  }, [page, motion, motionRank, playerPlaying, prefersReducedMotion]);

  // Shared pointer field for interactive surfaces; no per-card listeners.
  useEffect(() => {
    const shell = rootRef.current;
    if (!shell || motionRank < 3 || prefersReducedMotion) return undefined;
    const targets = '.reveal-card, .hero-floating-card, .primary-button, .icon-button, .global-player, .section-block, .site-header, .main-nav';
    let activeTarget = null;
    const onMove = (event) => {
      const target = event.target.closest?.(targets);
      if (!target || !shell.contains(target)) {
        if (activeTarget) activeTarget.style.removeProperty('--pointer-glow');
        activeTarget = null;
        return;
      }
      if (activeTarget && activeTarget !== target) activeTarget.style.removeProperty('--pointer-glow');
      activeTarget = target;
      const rect = target.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100));
      const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100));
      target.style.setProperty('--pointer-glow', `${x}% ${y}%`);
    };
    const onLeave = () => {
      if (activeTarget) activeTarget.style.removeProperty('--pointer-glow');
      activeTarget = null;
    };
    shell.addEventListener('pointermove', onMove, { passive: true });
    shell.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      shell.removeEventListener('pointermove', onMove);
      shell.removeEventListener('pointerleave', onLeave);
      onLeave();
    };
  }, [motionRank, prefersReducedMotion]);

  useEffect(() => {
    if (!contentLoaded) return;
    const defaults = data.appearance_settings || {};
    if (!hadSavedTheme.current && defaults.default_theme) { setTheme(defaults.default_theme); hadSavedTheme.current = true; }
    if (!hadSavedMotion.current && defaults.default_motion) { setMotion(defaults.default_motion); hadSavedMotion.current = true; }
  }, [contentLoaded, data.appearance_settings]);
  useEffect(() => { localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(activityLog.slice(0, 250))); }, [activityLog]);
  useEffect(() => {
    let cancelled = false;
    if (!userProfile?.id) { setProfileHash(''); return; }
    hashAccountId(userProfile.id).then((value) => { if (!cancelled) setProfileHash(value); }).catch(() => setProfileHash(''));
    return () => { cancelled = true; };
  }, [userProfile?.id]);

  useEffect(() => {
    localStorage.setItem(USER_STATE_KEY, JSON.stringify({ favorites, history, viewCounts, collections, notificationsSeenAt }));
  }, [favorites, history, viewCounts, collections, notificationsSeenAt]);

  useEffect(() => {
    if (userProfile?.username) {
      const existing = readStoredJson('zayzo-known-usernames-v1', []);
      const names = Array.isArray(existing) ? existing : [];
      const normalized = String(userProfile.username).normalize('NFC').toLowerCase();
      if (!names.includes(normalized)) localStorage.setItem('zayzo-known-usernames-v1', JSON.stringify([...names, normalized]));
    }
    if (userProfile) localStorage.setItem('zayzo-local-profile-v1', JSON.stringify(userProfile));
    else localStorage.removeItem('zayzo-local-profile-v1');
  }, [userProfile]);

  useEffect(() => {
    const shortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        (page === 'owner' ? rootRef.current?.querySelector('.owner-search input') : rootRef.current?.querySelector('.header-search input'))?.focus();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  useEffect(() => {
    const handleLocation = () => {
      const next = routeFromLocation();
      setPage(next.page);
      setSearch('');
      setSelectedGame(null);
    };
    window.addEventListener('popstate', handleLocation);
    return () => window.removeEventListener('popstate', handleLocation);
  }, []);

  useEffect(() => {
    if (!routeInfo.slug) return;
    if (routeInfo.page === 'games' && data.games.length) {
      const match = data.games.find((item) => item.slug === routeInfo.slug);
      if (match && (!match.vip_required || isVip || ownerMode)) setSelectedGame(match);
    }
    if (routeInfo.page === 'music' && data.tracks.length) {
      const match = data.tracks.find((item) => trackSlug(item) === routeInfo.slug);
      if (match && (!match.vip_required || isVip || ownerMode)) { setCurrentTrack(match); setPlayerPlaying(false); }
      else if (match?.vip_required && !isVip && !ownerMode) { setCurrentTrack(null); setPage('shop'); window.history.replaceState({}, '', routePath('shop')); }
    }
    if (routeInfo.page === 'robloxMusic' && routeInfo.slug) {
      const match = data.codes.find((item) => codeSlug(item) === routeInfo.slug);
      if (match?.vip_required && !isVip && !ownerMode) { setPage('shop'); window.history.replaceState({}, '', routePath('shop')); }
    }
  }, [routeInfo.page, routeInfo.slug, data.games, data.tracks, data.codes, isVip, ownerMode]);

  useEffect(() => {
    const seoDefaults = data.seo_settings || emptyData.seo_settings;
    const titleByPage = { home: seoDefaults.site_title, games: `${t.gamesTitle} — Zayzo Music`, robloxMusic: `${t.robloxMusicTitle} — Zayzo Music`, music: `${t.musicTitle} — Zayzo Music`, suggestions: `${t.communityTitle} — Zayzo Music`, favorites: `${t.favoritesTitle} — Zayzo Music`, news: `${t.navNews} — Zayzo Music`, owner: `${t.ownerDesk} — Zayzo Music`, trending: `${t.navTrending} — Zayzo Music`, history: `${t.navHistory} — Zayzo Music`, collections: `${t.navCollections} — Zayzo Music`, shop: `${t.shopTitle} — Zayzo Music` };
    const detailGame = routeInfo.page === 'games' && routeInfo.slug ? data.games.find((item) => item.slug === routeInfo.slug) : null;
    const detailTrack = routeInfo.page === 'music' && routeInfo.slug ? data.tracks.find((item) => trackSlug(item) === routeInfo.slug) : null;
    const detailCode = routeInfo.page === 'robloxMusic' && routeInfo.slug ? data.codes.find((item) => codeSlug(item) === routeInfo.slug) : null;
    const detailNews = routeInfo.page === 'news' && routeInfo.slug ? (data.news || []).find((item) => (item.slug || makeSlug(item.title)) === routeInfo.slug) : null;
    const detailCollection = routeInfo.page === 'collections' && routeInfo.slug ? (data.zayzo_collections || []).find((item) => (item.slug || makeSlug(item.title)) === routeInfo.slug) : null;
    const activeSeoItem = detailGame || detailTrack || detailCode || detailNews || detailCollection;
    const detailTitle = activeSeoItem?.seo_title || (detailGame ? `${detailGame.title} Roblox Game | Zayzo Music` : detailTrack ? `${detailTrack.title} — ${detailTrack.artist || 'Music'} | Zayzo Music` : detailCode ? `${detailCode.game_name || 'Roblox Audio'} ID ${detailCode.code} | Zayzo Music` : detailNews ? `${detailNews.title} | Zayzo Music` : detailCollection ? `${detailCollection.title} | Zayzo Music` : null);
    document.title = detailTitle || (page === 'home' ? seoDefaults.site_title : titleByPage[page]) || seoDefaults.site_title || 'Zayzo Music';
    const siteUrl = import.meta.env.VITE_SITE_URL;
    if (siteUrl) {
      let canonical = document.querySelector('link[rel=canonical]');
      if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
      canonical.href = `${siteUrl.replace(/\/$/, '')}/${routeInfo.route ? `${routeInfo.route.replace(/\/$/, '')}/` : ''}`;
      const ogUrl = document.querySelector('meta[property="og:url"]'); if (ogUrl) ogUrl.content = canonical.href;
      const ld = document.querySelector('script[type="application/ld+json"]');
      if (ld) { try { const json = JSON.parse(ld.textContent); json.url = canonical.href; ld.textContent = JSON.stringify(json); } catch {} }
    }
    const fallbackDescription = rtl ? 'Zayzo Music؛ مرجع بازی‌های روبلاکس، آیدی‌های صوتی و کتابخانه موسیقی.' : (seoDefaults.site_description || 'Zayzo Music — discover Roblox games, audio IDs, Roblox news and a curated music library.');
    const customDescription = activeSeoItem?.seo_description || detailGame?.description || detailTrack?.description || detailCode?.description || detailCode?.reward || detailNews?.excerpt || detailNews?.body || detailCollection?.description || (detailCode ? `Roblox audio ID ${detailCode.code}. Copy and use this audio ID.` : null);
    const description = String(customDescription || fallbackDescription).slice(0, 155);
    const desc = document.querySelector('meta[name="description"]'); if (desc) desc.content = description;
    const keywords = document.querySelector('meta[name="keywords"]'); if (keywords) keywords.content = seoDefaults.site_keywords || '';
    const resolveMetaImage = (value) => { const raw = String(value || '').trim(); if (!raw) return ''; if (/^https?:\/\//i.test(raw)) return raw; if (/^(?:data:|blob:|javascript:)/i.test(raw)) return ''; return new URL(resolveSiteAsset(raw), location.href).href; };
    const metaImage = resolveMetaImage(activeSeoItem?.seo_image || detailGame?.image_url || detailTrack?.cover_url || detailNews?.image_url || seoDefaults.default_social_image || 'og-cover.svg') || resolveMetaImage(seoDefaults.default_social_image || 'og-cover.svg');
    const ogImage = document.querySelector('meta[property="og:image"]'); if (ogImage && metaImage) ogImage.content = metaImage;
    const twitterImage = document.querySelector('meta[name="twitter:image"]'); if (twitterImage && metaImage) twitterImage.content = metaImage;
    const ogTitle = document.querySelector('meta[property="og:title"]'); if (ogTitle) ogTitle.content = document.title;
    const ogDescription = document.querySelector('meta[property="og:description"]'); if (ogDescription) ogDescription.content = description;
    const twitterTitle = document.querySelector('meta[name="twitter:title"]'); if (twitterTitle) twitterTitle.content = document.title;
    const twitterDescription = document.querySelector('meta[name="twitter:description"]'); if (twitterDescription) twitterDescription.content = description;
    const robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.content = ['owner', 'favorites', 'history'].includes(page) || activeSeoItem?.seo_noindex || seoDefaults.allow_indexing === false ? 'noindex,nofollow' : 'index,follow,max-image-preview:large';
  }, [page, lang, routeInfo.route, routeInfo.slug, data.games, data.codes, data.tracks, data.news, data.zayzo_collections, data.seo_settings, rtl]);

  useEffect(() => {
    if (motionRank === 0 || prefersReducedMotion) return undefined;
    const lenis = new Lenis({ duration: motionRank >= 2 ? 1.05 : 0.72, smoothWheel: true, syncTouch: false, autoRaf: false });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    let frame = 0;
    const raf = (time) => { lenis.raf(time); frame = window.requestAnimationFrame(raf); };
    frame = window.requestAnimationFrame(raf);
    return () => {
      window.cancelAnimationFrame(frame);
      if (lenisRef.current === lenis) lenisRef.current = null;
      lenis.destroy();
    };
  }, [motion, prefersReducedMotion]);

  useEffect(() => {
    if (motionRank === 0 || prefersReducedMotion) return;
    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray('.reveal-card');
      if (motionRank >= 2) {
        const touchLayout = window.matchMedia('(hover: none)').matches || window.innerWidth < 780;
        cards.forEach((card, index) => {
          // One timeline per card keeps card, artwork and text reveals synchronized.
          // Avoid 3D rotation/clip-path on the card: those effects fought with FLIP and hover transforms.
          const image = card.querySelector('.card-image img, .track-cover-wrap img, .game-image-wrap img');
          const copy = card.querySelectorAll('h3,p,button,.code-value-row');
          const timeline = gsap.timeline({
            defaults: { ease: 'power3.out' },
            scrollTrigger: { trigger: card, start: touchLayout ? 'top 98%' : 'top 96%', once: true }
          });
          timeline.fromTo(card, { y: touchLayout ? 26 : 38, opacity: 0, scale: .985 }, {
            y: 0, opacity: 1, scale: 1, duration: touchLayout ? .62 : .78,
            delay: (index % (touchLayout ? 3 : 4)) * (touchLayout ? .045 : .075), clearProps: 'transform,opacity'
          });
          if (image) timeline.fromTo(image, { scale: 1.14, opacity: .84 }, {
            scale: 1, opacity: 1, duration: .95, clearProps: 'transform,opacity'
          }, touchLayout ? '-=.42' : '-=.55');
          if (copy.length) timeline.fromTo(copy, { y: 10, opacity: 0 }, {
            y: 0, opacity: 1, duration: .42, stagger: .025, clearProps: 'transform,opacity'
          }, '-=.48');
        });
      } else {
        cards.forEach((card) => gsap.fromTo(card, { opacity: 0, y: 14 }, {
          opacity: 1, y: 0, duration: 0.4, ease: 'power2.out',
          scrollTrigger: { trigger: card, start: 'top 96%', once: true }
        }));
      }
      gsap.fromTo('.hero-orb', { scale: 0.86, opacity: 0.45 }, { scale: 1.12, opacity: 0.9, duration: 5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      const heroWords = gsap.utils.toArray('.hero-copy h1 span');
      if (heroWords.length) gsap.fromTo(heroWords, { yPercent: 115, opacity: 0 }, {
        yPercent: 0, opacity: 1, duration: motionRank >= 2 ? .78 : .42,
        stagger: motionRank >= 2 ? .035 : .012, ease: 'power4.out', clearProps: 'transform,opacity'
      });
      const heroVisual = rootRef.current?.querySelector('.hero-visual');
      const heroCopy = rootRef.current?.querySelector('.hero-copy');
      if (motionRank >= 2 && !window.matchMedia('(hover: none)').matches && window.innerWidth >= 780 && heroVisual && heroCopy) {
        gsap.to(heroVisual, { y: 58, ease: 'none', scrollTrigger: { trigger: '.hero-section', start: 'top top', end: 'bottom top', scrub: 1 } });
        gsap.to(heroCopy, { y: -22, ease: 'none', scrollTrigger: { trigger: '.hero-section', start: 'top top', end: 'bottom top', scrub: 1 } });
      }
    }, rootRef);
    return () => ctx.revert();
  }, [page, motion, prefersReducedMotion, data.games.length, data.codes.length, data.tracks.length]);

  useEffect(() => {
    if (!rootRef.current || motionRank === 0 || prefersReducedMotion) return;
    const root = rootRef.current;
    const magnets = Array.from(root.querySelectorAll('.magnetic-button'));
    const handlers = magnets.map((button) => {
      const move = (event) => {
        if (window.matchMedia('(hover: none)').matches) return;
        const rect = button.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * (motionRank >= 2 ? .12 : .06);
        const y = (event.clientY - rect.top - rect.height / 2) * (motionRank >= 2 ? .12 : .06);
        gsap.to(button, { x, y, duration: .28, ease: 'power2.out', overwrite: 'auto' });
      };
      const leave = () => gsap.to(button, { x: 0, y: 0, duration: .55, ease: 'elastic.out(1,.45)', overwrite: 'auto' });
      button.addEventListener('pointermove', move); button.addEventListener('pointerleave', leave);
      return () => { button.removeEventListener('pointermove', move); button.removeEventListener('pointerleave', leave); gsap.killTweensOf(button); gsap.set(button, { clearProps: 'transform' }); };
    });
    return () => handlers.forEach((cleanup) => cleanup());
  }, [page, motion, prefersReducedMotion]);

  useEffect(() => {
    if (motionRank < 3 || prefersReducedMotion || !rootRef.current || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || (navigator.maxTouchPoints || 0) > 0) return undefined;
    const cards = Array.from(rootRef.current.querySelectorAll('.reveal-card'));
    const cleanups = cards.map((card) => {
      let raf = 0, x = 50, y = 50;
      const move = (event) => {
        const rect = card.getBoundingClientRect();
        x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
        y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
        if (!raf) raf = requestAnimationFrame(() => {
          card.style.setProperty('--pointer-x', `${x}%`);
          card.style.setProperty('--pointer-y', `${y}%`);
          raf = 0;
        });
      };
      const leave = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        card.style.setProperty('--pointer-x', '50%');
        card.style.setProperty('--pointer-y', '50%');
      };
      card.addEventListener('pointermove', move, { passive: true });
      card.addEventListener('pointerleave', leave, { passive: true });
      return () => {
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerleave', leave);
        if (raf) cancelAnimationFrame(raf);
        card.style.removeProperty('--pointer-x');
        card.style.removeProperty('--pointer-y');
      };
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [page, motion, motionRank, prefersReducedMotion]);

  useEffect(() => {
    mainContentTweenRef.current?.kill();
    mainContentTweenRef.current = null;
    if (!rootRef.current || motionRank === 0 || prefersReducedMotion) return undefined;
    const target = rootRef.current.querySelector('.main-content');
    if (!target) return undefined;
    mainContentTweenRef.current = gsap.fromTo(target, { opacity: .72, y: 8 }, { opacity: 1, y: 0, duration: motionRank >= 2 ? .48 : .28, ease: motionRank >= 2 ? 'power3.out' : 'power2.out', clearProps: 'transform,opacity', overwrite: 'auto' });
    return () => { mainContentTweenRef.current?.kill(); mainContentTweenRef.current = null; };
  }, [page, motion, prefersReducedMotion]);

  const go = (next, slug = null) => {
    const targetPage = next === 'owner' && !import.meta.env.DEV ? 'home' : next;
    addAudit('page_opened', { summary: slug ? `${targetPage}/${slug}` : targetPage });
    setPage(targetPage); setFilter('all'); setSearch(''); setMobileMenu(false); setSelectedGame(null);
    window.history.pushState({}, '', routePath(targetPage, slug));
    if (lenisRef.current) lenisRef.current.scrollTo(0, { duration: motionRank >= 2 ? .85 : .55, immediate: false });
    else window.scrollTo({ top: 0, behavior: motionRank === 0 || prefersReducedMotion ? 'auto' : 'smooth' });
  };
  const openGame = (game) => {
    if (game?.vip_required && !isVip && !ownerMode) {
      notify(lang === 'fa' ? 'این بازی مخصوص اعضای VIP است.' : 'This game is available to VIP members only.');
      go('shop');
      return;
    }
    recordHistory('games', game);
    setSelectedGame(game); setPage('games');
    window.history.pushState({}, '', routePath('games', game.slug || makeSlug(game.title)));
  };
  const closeGame = () => {
    setSelectedGame(null);
    if (routeInfo.page === 'games' && routeInfo.slug) window.history.pushState({}, '', routePath('games'));
  };

  const openCode = (item) => {
    if (!item) return;
    recordHistory('codes', item);
    setPage('robloxMusic');
    window.history.pushState({}, '', routePath('robloxMusic', codeSlug(item)));
    if (lenisRef.current) lenisRef.current.scrollTo(0, { duration: motionRank >= 2 ? .85 : .55, immediate: false });
    else window.scrollTo({ top: 0, behavior: motionRank === 0 || prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const signOut = async () => {
    addAudit('account_cleared', { summary: 'Local profile cleared from this browser.' });
    setUserProfile(null);
    setAuthOpen(false);
    go('home');
    notify(lang === 'fa' ? 'پروفایل محلی پاک شد.' : 'Local profile cleared.');
  };

  const submitAuth = (event) => {
    event.preventDefault();
    const username = authUsername.trim();
    if (!/^[\p{L}\p{N}_ -]{2,24}$/u.test(username)) {
      notify(lang === 'fa' ? 'نام نمایشی باید بین ۲ تا ۲۴ نویسه باشد.' : 'Display name must be 2–24 characters.');
      return;
    }
    const normalized = username.normalize('NFC').toLowerCase();
    const storedNames = readStoredJson('zayzo-known-usernames-v1', []);
    const knownNames = Array.isArray(storedNames) ? storedNames : [];
    if (knownNames.includes(normalized)) { notify(lang === 'fa' ? 'این شناسه قبلاً در همین مرورگر ثبت شده؛ شناسه دیگری انتخاب کن.' : 'That username is already registered in this browser. Choose another.'); return; }
    const created = { id: crypto.randomUUID(), username, created_at: new Date().toISOString() };
    localStorage.setItem('zayzo-known-usernames-v1', JSON.stringify([...knownNames, normalized]));
    setUserProfile(created);
    addAudit('account_created', { actor: username, summary: 'A local browser profile was created.' });
    setAuthOpen(false);
    setAuthUsername('');
    notify(lang === 'fa' ? 'حساب محلی ساخته و در همین مرورگر ذخیره شد.' : 'Local account created and saved in this browser.');
  };

  const toggleFavorite = (type, id) => {
    const key = `${type}:${id}`;
    const exists = favorites.includes(key);
    setFavorites((current) => exists ? current.filter((value) => value !== key) : [...current, key]);
    addAudit(exists ? 'favorite_removed' : 'favorite_added', { summary: key });
    notify(exists ? (lang === 'fa' ? 'از علاقه‌مندی‌ها حذف شد.' : 'Removed from favorites.') : t.saved);
  };

  const copyText = async (value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      addAudit('clipboard_copy', { summary: 'A public content value was copied.' });
      notify(t.copied);
    } catch { notify('Clipboard permission is unavailable.'); }
  };

  const submitSuggestion = (event) => {
    event.preventDefault();
    if (!suggestionTitle.trim() || !suggestionBody.trim()) return;
    const displayName = userProfile?.username || 'Guest';
    const body = `Suggestion type: ${suggestionType}\nSubmitted as: ${displayName}\n\n${suggestionBody.trim()}\n\n---\nSent from Zayzo Music.`;
    if (openGitHubIssue('suggestion', `[Zayzo suggestion] ${suggestionTitle.trim()}`, body)) {
      addAudit('suggestion_started', { summary: suggestionTitle.trim() });
      setSuggestionTitle(''); setSuggestionBody('');
      notify(lang === 'fa' ? 'فرم ارسال آماده شد؛ مرحله نهایی را کامل کن.' : 'The submission form is ready. Complete the final step.');
    } else {
      notify(lang === 'fa' ? 'امکان آماده‌سازی فرم ارسال وجود ندارد.' : 'Could not prepare the submission form.');
    }
  };

  const writeRecord = async (table, payload) => {
    if (!ownerPanelOpen) throw new Error(lang === 'fa' ? 'پنل مالک در دسترس نیست.' : 'Owner studio is unavailable.');
    const now = new Date().toISOString();
    const currentRecord = (data[table] || []).find((row) => String(row.id) === String(payload.id || ''));
    if (currentRecord) {
      const key = `${table}:${currentRecord.id}`;
      const snapshot = { ...currentRecord };
      for (const mediaKey of ['image_url', 'cover_url', 'seo_image']) if (typeof snapshot[mediaKey] === 'string' && snapshot[mediaKey].startsWith('data:')) delete snapshot[mediaKey];
      setContentVersions((current) => ({ ...current, [key]: [{ id: crypto.randomUUID(), collection: table, itemId: currentRecord.id, title: currentRecord.title || currentRecord.game_name || currentRecord.code || 'Untitled', savedAt: now, snapshot }, ...(current[key] || [])].slice(0, 8) }));
    }
    const record = currentRecord
      ? { ...currentRecord, ...payload, updated_at: now }
      : { ...payload, id: payload.id || crypto.randomUUID(), created_at: payload.created_at || now, updated_at: now };
    setData((current) => {
      const rows = [...(current[table] || [])];
      const index = rows.findIndex((row) => String(row.id) === String(record.id));
      if (index >= 0) rows[index] = record;
      else rows.unshift(record);
      return { ...current, [table]: rows };
    });
    addAudit('content_saved', { summary: `${table}: ${record.title || record.game_name || record.code || record.id || 'new item'}` });
    notify(lang === 'fa' ? 'ذخیره شد؛ برای انتشار، site.json را خروجی بگیر و در GitHub جایگزین کن.' : 'Saved locally. Export site.json and replace the file in GitHub when ready.');
    setEditing(null);
  };

  const removeRecord = async (table, id) => {
    if (!ownerPanelOpen) return;
    if (!window.confirm(t.confirmDelete)) return;
    const deletedRecord = (data[table] || []).find((row) => String(row.id) === String(id));
    if (deletedRecord) {
      const key = `${table}:${deletedRecord.id}`;
      const snapshot = { ...deletedRecord };
      for (const mediaKey of ['image_url', 'cover_url', 'seo_image']) if (typeof snapshot[mediaKey] === 'string' && snapshot[mediaKey].startsWith('data:')) delete snapshot[mediaKey];
      setContentVersions((current) => ({ ...current, [key]: [{ id: crypto.randomUUID(), collection: table, itemId: deletedRecord.id, title: deletedRecord.title || deletedRecord.game_name || deletedRecord.code || 'Untitled', savedAt: new Date().toISOString(), snapshot }, ...(current[key] || [])].slice(0, 8) }));
    }
    setData((current) => ({ ...current, [table]: (current[table] || []).filter((row) => row.id !== id) }));
    addAudit('content_deleted', { summary: `${table}: ${id}` });
    notify(lang === 'fa' ? 'حذف شد؛ برای انتشار، site.json را خروجی بگیر و در GitHub جایگزین کن.' : 'Removed locally. Export site.json and replace the file in GitHub to publish it.');
  };

  const bulkUpdateRecords = (table, ids, patch) => {
    if (!ownerPanelOpen) return;
    const selected = new Set((ids || []).map(String));
    const now = new Date().toISOString();
    const records = (data[table] || []).filter((row) => selected.has(String(row.id)));
    if (!records.length) return;
    setContentVersions((current) => {
      const next = { ...current };
      for (const row of records) {
        const key = `${table}:${row.id}`;
        const snapshot = { ...row };
        for (const mediaKey of ['image_url', 'cover_url', 'seo_image']) if (typeof snapshot[mediaKey] === 'string' && snapshot[mediaKey].startsWith('data:')) delete snapshot[mediaKey];
        next[key] = [{ id: crypto.randomUUID(), collection: table, itemId: row.id, title: row.title || row.game_name || row.code || 'Untitled', savedAt: now, snapshot }, ...(next[key] || [])].slice(0, 8);
      }
      return next;
    });
    const updated = records.map((row) => ({ ...row, ...patch, updated_at: now }));
    setData((current) => ({ ...current, [table]: (current[table] || []).map((row) => selected.has(String(row.id)) ? { ...row, ...patch, updated_at: now } : row) }));
    addAudit('content_bulk_updated', { summary: `${table}: ${updated.length} records` });
    notify(lang === 'fa' ? `${updated.length} مورد در پیش‌نویس محلی به‌روزرسانی شد؛ برای انتشار site.json را خروجی بگیر.` : `${updated.length} records updated locally. Export site.json to publish them.`);
  };

  const restoreContentVersion = (version) => {
    if (!ownerPanelOpen || !version?.collection || !version?.snapshot) return;
    const currentRecord = (data[version.collection] || []).find((row) => String(row.id) === String(version.itemId));
    if (!window.confirm(lang === 'fa' ? `نسخهٔ قبلی «${version.title}» جایگزین محتوای فعلی شود؟` : `Restore the previous version of “${version.title}”?`)) return;
    const restored = { ...version.snapshot, id: version.itemId, updated_at: new Date().toISOString() };
    if (currentRecord) {
      for (const mediaKey of ['image_url', 'cover_url', 'seo_image']) {
        if (!(mediaKey in restored) && typeof currentRecord[mediaKey] === 'string' && currentRecord[mediaKey].startsWith('data:')) restored[mediaKey] = currentRecord[mediaKey];
      }
    }
    writeRecord(version.collection, restored).then(() => notify(lang === 'fa' ? 'نسخه بازیابی شد؛ برای انتشار، site.json را خروجی بگیر.' : 'Version restored to the local draft. Export site.json to publish it.'));
  };

  const writeSetting = async (key, value) => {
    if (!ownerPanelOpen) throw new Error(lang === 'fa' ? 'پنل مالک در دسترس نیست.' : 'Owner studio is unavailable.');
    setData((current) => ({ ...current, [key]: value }));
    addAudit('site_setting_saved', { summary: key });
    notify(lang === 'fa' ? 'تنظیمات در پیش‌نویس محلی ذخیره شد؛ برای انتشار site.json را خروجی بگیر.' : 'Settings saved locally. Export site.json to publish them.');
  };

  const updateSuggestion = (id, status) => {
    if (!ownerPanelOpen) return;
    setData((current) => ({ ...current, suggestions: current.suggestions.map((item) => item.id === id ? { ...item, status } : item) }));
    addAudit('suggestion_reviewed', { summary: `${id}: ${status}` });
  };

  const reviewCommunityIssue = (issue, status) => {
    if (!ownerPanelOpen) return;
    const issueId = String(issue?.id || '');
    if (!issueId) return;
    const rawBody = String(issue.body || '');
    const kind = rawBody.match(/^Suggestion type:\s*(.+)$/im)?.[1]?.trim() || 'idea';
    const username = rawBody.match(/^Submitted as:\s*(.+)$/im)?.[1]?.trim() || issue.user?.login || 'member';
    const body = rawBody
      .replace(/^Suggestion type:\s*.+\r?\nSubmitted as:\s*.+\r?\n\s*/i, '')
      .replace(/\r?\n---\r?\nSent from Zayzo Music\.?\s*$/i, '')
      .trim();
    const title = String(issue.title || '').replace(/^\[Zayzo suggestion\]\s*/i, '').trim() || 'Community suggestion';
    const record = {
      id: `github-${issueId}`,
      title: title.slice(0, 90),
      body: body.slice(0, 1400),
      kind: String(kind).slice(0, 30),
      status: 'approved',
      created_at: issue.created_at || new Date().toISOString(),
      profiles: { username: String(username).slice(0, 24) },
    };
    setData((current) => ({
      ...current,
      suggestions: status === 'approved'
        ? [record, ...(current.suggestions || []).filter((item) => String(item.id) !== record.id)]
        : (current.suggestions || []).filter((item) => String(item.id) !== record.id),
    }));
    addAudit('suggestion_reviewed', { summary: `${issueId}: ${status}` });
    notify(status === 'approved'
      ? (lang === 'fa' ? 'پیشنهاد تأیید شد؛ برای نمایش عمومی، site.json را منتشر کن.' : 'Suggestion approved. Publish site.json to show it publicly.')
      : (lang === 'fa' ? 'پیشنهاد رد شد و به سایت اضافه نشد.' : 'Suggestion rejected and kept off the public site.'));
  };

  const submitPurchase = (offer) => {
    const storedId = userProfile?.id || localStorage.getItem('zayzo-vip-account-id-v1') || '';
    const accountId = storedId || (globalThis.crypto?.randomUUID?.() || `zy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
    if (!userProfile?.id) {
      localStorage.setItem('zayzo-vip-account-id-v1', accountId);
      const guestProfile = { id: accountId, username: 'Guest', created_at: new Date().toISOString() };
      localStorage.setItem('zayzo-local-profile-v1', JSON.stringify(guestProfile));
      setUserProfile(guestProfile);
    }
    const orderId = `ZY-${Date.now().toString(36).toUpperCase()}-${(globalThis.crypto?.randomUUID?.() || Math.random().toString(36)).slice(0, 6).toUpperCase()}`;
    const amount = Math.round(Number(offer.price || 0) * (1 - Number(offer.discount_percent || 0) / 100));
    const order = {
      orderId,
      accountId,
      username: userProfile?.username || 'Guest',
      offerTitle: String(offer.title || 'VIP').slice(0, 100),
      amount,
      currency: offer.currency || (lang === 'fa' ? 'تومان' : ''),
      vipDays: Math.max(1, Math.min(3650, Math.floor(Number(offer.vip_days || 30)))),
      requestedAt: new Date().toISOString(),
    };
    setVipContactOrder(order);
    addAudit('vip_contact_started', { summary: `${orderId} · ${order.offerTitle}` });
  };

  const reviewPurchase = (issue, approved) => {
    if (!ownerPanelOpen) return;
    const issueId = Number(issue?.id);
    if (!Number.isSafeInteger(issueId) || issueId <= 0) { notify(lang === 'fa' ? 'شناسه سفارش GitHub معتبر نیست.' : 'Invalid GitHub issue ID.'); return; }
    if ((vipData.reviewed_orders || []).some((item) => Number(item.issue_id) === issueId)) { notify(lang === 'fa' ? 'این سفارش قبلاً بررسی شده است.' : 'This order has already been reviewed.'); return; }
    const issueBody = String(issue?.body || '');
    const match = issueBody.match(/<!--\s*ZAYZO_VIP_ORDER_JSON\s*([\s\S]*?)\s*-->/i);
    let meta = null;
    try { meta = match ? JSON.parse(match[1]) : null; } catch { meta = null; }
    const orderDays = Number(meta?.vip_days);
    if (!meta || !/^[a-f0-9]{64}$/i.test(String(meta.account_hash || '')) || !/^ZY-[A-Z0-9-]+$/i.test(String(meta.order_id || '')) || !Number.isFinite(orderDays) || orderDays < 1 || orderDays > 3650) {
      notify(lang === 'fa' ? 'اطلاعات سفارش معتبر نیست؛ شناسه و مدت اشتراک را بررسی کن.' : 'Invalid order data. Check the account hash and membership duration.');
      return;
    }
    const reviewedAt = new Date().toISOString();
    setVipData((current) => {
      const reviewed = (current.reviewed_orders || []).filter((item) => item.issue_id !== issueId);
      reviewed.unshift({ issue_id: issueId, status: approved ? 'approved' : 'rejected', reviewed_at: reviewedAt });
      let memberships = [...(current.memberships || [])];
      if (approved) {
        const existingIndex = memberships.findIndex((item) => item.account_hash === meta.account_hash);
        const existing = existingIndex >= 0 ? memberships[existingIndex] : null;
        const now = Date.now();
        const currentExpiry = existing?.expires_at ? new Date(existing.expires_at).getTime() : now;
        const start = Math.max(now, Number.isFinite(currentExpiry) ? currentExpiry : now);
        const days = Math.min(3650, Math.max(1, Math.floor(orderDays || 30)));
        const updated = {
          ...(existing || {}), id: existing?.id || crypto.randomUUID(), account_hash: meta.account_hash,
          username: String(meta.username || 'member').slice(0, 24), offer_title: String(meta.offer_title || 'VIP').slice(0, 100),
          status: 'active', starts_at: existing?.starts_at || new Date(now).toISOString(),
          expires_at: new Date(start + days * 86400000).toISOString(), updated_at: reviewedAt
        };
        if (existingIndex >= 0) memberships[existingIndex] = updated; else memberships.unshift(updated);
      }
      return { ...current, memberships, reviewed_orders: reviewed };
    });
    addAudit(approved ? 'vip_order_approved' : 'vip_order_rejected', { summary: `${meta.order_id} · ${meta.username}` });
    notify(approved ? (lang === 'fa' ? 'اشتراک به پیش‌نویس VIP اضافه شد؛ vip.json را خروجی بگیر و در GitHub Commit کن.' : 'Membership added to the local VIP draft. Export vip.json and commit it to GitHub.') : (lang === 'fa' ? 'درخواست رد شد؛ vip.json را خروجی بگیر تا وضعیت ذخیره شود.' : 'Order rejected in the local draft. Export vip.json to save the decision.'));
  };

  const updateMembership = (id, action, value = null) => {
    if (!ownerPanelOpen) return;
    if (action === 'transfer' && !/^[a-f0-9]{64}$/i.test(String(typeof value === 'string' ? value : value?.account_hash || ''))) { notify(lang === 'fa' ? 'هش اشتراک معتبر نیست.' : 'Invalid membership account hash.'); return; }
    if (action === 'renew' && (!Number.isFinite(Number(value)) || Number(value) < 1 || Number(value) > 3650)) { notify(lang === 'fa' ? 'مدت تمدید معتبر نیست.' : 'Invalid renewal duration.'); return; }
    if (!['expire', 'renew', 'transfer'].includes(action)) return;
    setVipData((current) => ({ ...current, memberships: (current.memberships || []).map((membership) => {
      if (membership.id !== id) return membership;
      if (action === 'expire') return { ...membership, status: 'expired', expires_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      if (action === 'renew') {
        const base = Math.max(Date.now(), membership.expires_at ? new Date(membership.expires_at).getTime() : Date.now());
        return { ...membership, status: 'active', expires_at: new Date(base + Number(value || 30) * 86400000).toISOString(), updated_at: new Date().toISOString() };
      }
      if (action === 'transfer') return { ...membership, account_hash: typeof value === 'string' ? value : value.account_hash, username: typeof value === 'string' ? membership.username : String(value.username || membership.username).slice(0, 24), updated_at: new Date().toISOString() };
      return membership;
    }) }));
    addAudit(`membership_${action}`, { summary: id });
    notify(lang === 'fa' ? 'تغییر در پیش‌نویس VIP ذخیره شد؛ برای انتشار vip.json را Commit کن.' : 'VIP draft updated. Export and commit vip.json to publish.');
  };

  const setOwnerVipDraft = (updater) => {
    if (ownerPanelOpen) setVipData(updater);
  };

  const exportSiteJson = () => {
    if (!ownerPanelOpen) return;
    downloadJson(safePublicData(data), 'site.json');
    addAudit('site_json_exported', { summary: 'site.json' });
    notify(lang === 'fa' ? 'فایل site.json آماده شد.' : 'site.json downloaded.');
  };

  const exportVipJson = () => {
    if (!ownerPanelOpen) return;
    downloadJson(safePublicVipData(vipData), 'vip.json');
    addAudit('vip_json_exported', { summary: 'vip.json' });
    notify(lang === 'fa' ? 'فایل vip.json آماده شد.' : 'vip.json downloaded.');
  };

  const visibleGames = useMemo(() => data.games.filter((game) => {
    const name = `${game.title || ''} ${game.title_fa || ''} ${game.genre || ''} ${game.description || ''}`.toLowerCase();
    return (game.published !== false || ownerMode) && (!search || name.includes(search.toLowerCase())) && (filter === 'all' || game.genre === filter);
  }), [data.games, search, filter, ownerMode]);
  const visibleCodes = useMemo(() => data.codes.filter((code) => {
    if (!(code.kind === 'audio' || code.category === 'audio')) return false;
    const term = `${code.game_name || ''} ${code.code || ''} ${code.reward || ''} ${code.description || ''}`.toLowerCase();
    return (code.published !== false || ownerMode) && (!search || term.includes(search.toLowerCase())) && (filter === 'all' || code.status === filter);
  }), [data.codes, search, filter, ownerMode]);
  const visibleTracks = useMemo(() => data.tracks.filter((track) => {
    const term = `${track.title || ''} ${track.title_fa || ''} ${track.artist || ''} ${track.genre || ''} ${track.description || ''} ${track.lyric_text || ''}`.toLowerCase();
    return (track.published !== false || ownerMode) && (!track.vip_required || isVip || ownerMode) && (!search || term.includes(search.toLowerCase())) && (filter === 'all' || track.genre === filter);
  }), [data.tracks, search, filter, ownerMode]);
  const favoriteGames = data.games.filter((item) => favorites.includes(`games:${item.id}`));
  const favoriteCodes = data.codes.filter((item) => (item.kind === 'audio' || item.category === 'audio') && favorites.includes(`codes:${item.id}`));
  const favoriteTracks = data.tracks.filter((item) => favorites.includes(`tracks:${item.id}`));
  const activeAnnouncement = data.announcements.find((item) => item.active && (item.message_en || item.message_fa));
  const displayedAnnouncement = activeAnnouncement ? (rtl ? activeAnnouncement.message_fa || activeAnnouncement.message_en : activeAnnouncement.message_en || activeAnnouncement.message_fa) : '';
  const globalSearchResults = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length < 2) return [];
    return [
      ...data.games.filter((x) => x.published !== false || ownerMode).filter((x) => `${x.title || ''} ${x.title_fa || ''} ${x.genre || ''} ${x.description || ''}`.toLowerCase().includes(term)).slice(0,3).map((item) => ({ item, type:'games', title:item.title })),
      ...data.codes.filter((x) => (x.kind === 'audio' || x.category === 'audio') && (x.published !== false || ownerMode)).filter((x) => `${x.game_name || ''} ${x.code || ''} ${x.reward || ''} ${x.description || ''}`.toLowerCase().includes(term)).slice(0,3).map((item) => ({ item, type:'codes', title:item.game_name || item.code })),
      ...data.tracks.filter((x) => (x.published !== false || ownerMode) && (!x.vip_required || isVip || ownerMode)).filter((x) => `${x.title || ''} ${x.title_fa || ''} ${x.artist || ''} ${x.genre || ''} ${x.description || ''}`.toLowerCase().includes(term)).slice(0,3).map((item) => ({ item, type:'tracks', title:item.title })),
      ...data.news.filter((x) => x.published !== false || ownerMode).filter((x) => `${x.title || ''} ${x.title_fa || ''} ${x.topic || ''} ${x.excerpt || ''} ${x.excerpt_fa || ''}`.toLowerCase().includes(term)).slice(0,3).map((item) => ({ item, type:'news', title:item.title }))
    ].slice(0,9);
 }, [search, data, ownerMode, isVip]);
  const playTrack = (track) => {
    addAudit('track_play_requested', { summary: track.title || track.id });
    if (track.vip_required && !isVip && !ownerMode) { notify(lang === 'fa' ? 'این آهنگ مخصوص اعضای VIP است.' : 'This track is available to VIP members only.'); go('shop'); return; }
    if (currentTrack?.id === track.id) { setPlayerPlaying((value) => !value); return; }
    if (!track.audio_url) { notify(t.noAudio); return; }
    setPlayQueue((current) => current.filter((item) => item.id !== track.id));
    recordHistory('tracks', track);
    setCurrentTrack(track); setPlayerPlaying(true);
  };
  const addToQueue = (track) => {
    if (!track?.audio_url) { notify(t.noAudio); return; }
    if (track.vip_required && !isVip && !ownerMode) { notify(lang === 'fa' ? 'این آهنگ مخصوص اعضای VIP است.' : 'This track is available to VIP members only.'); return; }
    if (currentTrack?.id === track.id || playQueue.some((item) => item.id === track.id)) { notify(lang === 'fa' ? 'این آهنگ از قبل در حال پخش یا در صف است.' : 'This track is already playing or queued.'); return; }
    setPlayQueue((current) => [...current, track]);
    addAudit('track_queued', { summary: track.title || track.id });
    notify(lang === 'fa' ? 'به صف پخش اضافه شد.' : 'Added to queue.');
  };
  const playQueuedTrack = (track) => {
    if (!track?.audio_url) return;
    setPlayQueue((current) => current.filter((item) => item.id !== track.id));
    setCurrentTrack(track); setPlayerPlaying(true); setQueueOpen(false); recordHistory('tracks', track);
  };
  const advanceQueue = () => {
    const next = playQueue[0];
    if (!next) { setPlayerPlaying(false); return; }
    setPlayQueue((current) => current.slice(1));
    setCurrentTrack(next); setPlayerPlaying(true); recordHistory('tracks', next);
  };
  const removeFromQueue = (id) => setPlayQueue((current) => current.filter((item) => item.id !== id));
  const moveQueuedTrack = (id, offset) => setPlayQueue((current) => {
    const index = current.findIndex((item) => String(item.id) === String(id));
    const nextIndex = index + Number(offset);
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
    const next = [...current];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    return next;
  });
  const chooseSearchResult = (result) => {
    addAudit('site_search_selected', { summary: `${result.type}: ${result.title}` });
    if (result.item.vip_required && !isVip && !ownerMode) { setSearch(''); setSearchFocused(false); go('shop'); return; }
    recordHistory(result.type, result.item);
    setSearch(''); setSearchFocused(false);
    if (result.type === 'games') openGame(result.item);
    else if (result.type === 'codes') go('robloxMusic', codeSlug(result.item));
    else if (result.type === 'news') { setPage('news'); setSelectedGame(null); setMobileMenu(false); setSearch(''); setSearchFocused(false); window.history.pushState({}, '', routePath('news', result.item.slug || makeSlug(result.item.title))); }
    else { go('music'); setCurrentTrack(result.item); setPlayerPlaying(Boolean(result.item.audio_url)); }
  };

  const changeLang = () => { const next = lang === 'en' ? 'fa' : 'en'; addAudit('language_changed', { summary: next }); setLang(next); const url = new URL(location.href); if (next === 'fa') url.searchParams.set('lang','fa'); else url.searchParams.delete('lang'); window.history.replaceState({}, '', url.pathname + url.search); };
  const pageTitle = ({ home: 'Zayzo Music', games: t.gamesTitle, robloxMusic: t.robloxMusicTitle, music: t.musicTitle, suggestions: t.communityTitle, favorites: t.favoritesTitle, owner: t.ownerDesk, trending: t.navTrending, history: t.navHistory, collections: t.navCollections })[page] || 'Zayzo Music';
  const activeCode = routeInfo.page === 'robloxMusic' && routeInfo.slug ? data.codes.find((item) => codeSlug(item) === routeInfo.slug) : null;
  const activeTrack = routeInfo.page === 'music' && routeInfo.slug ? data.tracks.find((item) => trackSlug(item) === routeInfo.slug) : null;
  const historyItems = history.filter((entry) => entry.type !== 'codes' || data.codes.some((item) => item.id === entry.id && (item.kind === 'audio' || item.category === 'audio'))).map((entry) => ({ ...entry, item: entry.type === 'games' ? data.games.find((item) => item.id === entry.id) : entry.type === 'codes' ? data.codes.find((item) => item.id === entry.id) : data.tracks.find((item) => item.id === entry.id) })).filter((entry) => entry.item);
  const trendingItems = [
    ...data.games.filter((item) => item.published !== false && (!item.vip_required || isVip || ownerMode)).map((item) => ({ type: 'games', item, key: `games:${item.id}`, label: item.title || 'Game' })),
    ...data.codes.filter((item) => (item.kind === 'audio' || item.category === 'audio') && item.published !== false && (!item.vip_required || isVip || ownerMode)).map((item) => ({ type: 'codes', item, key: `codes:${item.id}`, label: item.game_name || item.code || 'Audio ID' })),
    ...data.tracks.filter((item) => item.published !== false && (!item.vip_required || isVip || ownerMode)).map((item) => ({ type: 'tracks', item, key: `tracks:${item.id}`, label: item.title || 'Track' }))
  ].sort((a,b) => Number(Boolean(b.item.trending)) - Number(Boolean(a.item.trending)) || Number(Boolean(b.item.featured)) - Number(Boolean(a.item.featured)) || Number(viewCounts[b.key] || 0) - Number(viewCounts[a.key] || 0) || new Date(b.item.created_at || 0) - new Date(a.item.created_at || 0)).slice(0, 12);
  const notificationItems = [
    ...(data.news || []).filter((item) => item.published !== false).map((item) => ({ id: `news:${item.id}`, title: item.title, subtitle: item.topic || 'News', at: item.published_at || item.created_at, type: 'news' })),
    ...(data.announcements || []).filter((item) => item.active).map((item, index) => ({ id: `announcement:${item.id || index}`, title: item.message_en || item.message_fa, subtitle: 'Announcement', at: item.created_at, type: 'announcement' }))
  ].sort((a,b) => new Date(b.at || 0) - new Date(a.at || 0)).slice(0, 8);
  const unreadNotifications = notificationItems.filter((item) => !notificationsSeenAt || (item.at && new Date(item.at).getTime() > new Date(notificationsSeenAt).getTime())).length;

  return (
    <div className={`app-shell theme-${theme} motion-${motion} ${currentTrack?.audio_url ? 'has-global-player' : ''}`} ref={rootRef}>
      <div className="grain" />
      {displayedAnnouncement && !announcementDismissed && <div className="announcement-bar">
        <div className="announcement-inner"><span className="announcement-pulse"><Bell size={13} /></span><span>{displayedAnnouncement}</span><button aria-label={t.close} onClick={() => setAnnouncementDismissed(true)}><X size={15}/></button></div>
      </div>}

      <header className="site-header">
        <div className="header-top">
          <button className="brand" onClick={() => go('home')} aria-label="Zayzo Music home">
            <span className="brand-mark">Z<span>.</span></span><span className="brand-copy"><strong>ZAYZO<span>MUSIC</span></strong><small>DISCOVER YOUR FREQUENCY</small></span>
          </button>
          <div className="header-search-wrap"><div className="header-search"><Search size={17}/><input value={search} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 120)} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && globalSearchResults[0]) chooseSearchResult(globalSearchResults[0]); if (e.key === 'Escape') { setSearch(''); setSearchFocused(false); } }} placeholder={t.search} aria-label={t.search}/><kbd>⌘ K</kbd></div>{searchFocused && search.trim().length > 1 && <div className="search-dropdown">{globalSearchResults.length ? globalSearchResults.map((result) => <button key={`${result.type}-${result.item.id}`} onMouseDown={(e) => e.preventDefault()} onClick={() => chooseSearchResult(result)}><span className="search-result-icon">{result.type === 'games' ? <Gamepad2/> : result.type === 'codes' ? <AudioLines/> : result.type === 'news' ? <Newspaper/> : <Music2/>}</span><span><b>{result.title}</b><small>{result.type === 'games' ? t.navGames : result.type === 'codes' ? t.navRobloxMusic : result.type === 'news' ? t.navNews : t.navMusic}</small></span><ChevronRight size={14}/></button>) : <div className="search-no-results">{t.searchEmpty}</div>}</div>}</div>
          <div className="header-actions">
            <div className="appearance-wrap">
              <button className={`icon-button appearance-toggle ${appearanceOpen ? 'active' : ''}`} onClick={() => setAppearanceOpen((value) => !value)} aria-label={lang === 'fa' ? 'تنظیم ظاهر و انیمیشن' : 'Appearance and motion'} aria-expanded={appearanceOpen} title={lang === 'fa' ? 'ظاهر و انیمیشن' : 'Appearance'}><Palette size={17}/></button>
              {appearanceOpen && <div className="appearance-popover" dir={rtl ? 'rtl' : 'ltr'}>
                <div className="appearance-popover-head"><b>{lang === 'fa' ? 'ظاهر سایت' : 'Appearance'}</b><button className="tiny-icon" onClick={() => setAppearanceOpen(false)} aria-label={t.close}><X size={14}/></button></div>
                <label><span><Palette size={14}/>{t.theme}</span><select value={theme} onChange={(e) => { hadSavedTheme.current = true; setTheme(e.target.value); addAudit('theme_changed', { summary: e.target.value }); setAppearanceOpen(false); }} aria-label={t.theme}>
                  <option value="glass">Glass</option><option value="dark">Dark</option><option value="ice">Ice</option><option value="obsidian">Obsidian</option><option value="amethyst">Amethyst</option><option value="aurora">Aurora</option><option value="ember">Ember</option><option value="paper">Paper</option>
                </select></label>
                <label><span><Activity size={14}/>{(lang === 'fa' ? 'کیفیت گرافیک' : 'Graphics quality')}</span><select value={motion} onChange={(e) => { hadSavedMotion.current = true; setMotion(e.target.value); addAudit('motion_changed', { summary: e.target.value }); setAppearanceOpen(false); }} aria-label={lang === 'fa' ? 'کیفیت گرافیک' : 'Graphics quality'}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="very-high">Very High</option><option value="ultra">Ultra</option></select></label>
              </div>}
            </div>
            <button className="icon-button language-button" onClick={changeLang} title={t.language}><Globe2 size={17}/><span>{lang === 'en' ? 'FA' : 'EN'}</span></button>
            <div className="notification-wrap"><button className="icon-button notification-button" onClick={() => { const next = !notificationsOpen; setNotificationsOpen(next); if (next) { setNotificationsSeenAt(new Date().toISOString()); addAudit('notifications_opened', { summary: `${unreadNotifications} unread` }); } }} aria-label={t.notifications}><BellRing size={17}/>{unreadNotifications > 0 && <i className="notification-dot"/>}</button>{notificationsOpen && <NotificationDrawer items={notificationItems} lang={lang} onClose={() => setNotificationsOpen(false)} onOpenNews={() => { setNotificationsOpen(false); go('news'); }}/>}</div>
            {session?.user ? <div className="user-menu"><button className="user-pill" onClick={() => go('favorites')}><span className="avatar-small">{(profile?.username || 'Z')[0].toUpperCase()}</span><span>{profile?.username || 'Local profile'}</span>{isVip && <small className="profile-tier vip">VIP</small>}<ChevronDown size={14}/></button><button className="icon-button" onClick={() => { addAudit('account_id_copied', { summary: 'Account ID copied for transfer.' }); copyText(userProfile.id); }} title={lang === 'fa' ? 'کپی شناسه حساب برای انتقال اشتراک' : 'Copy account ID for membership transfer'}><Copy size={15}/></button><button className="icon-button" onClick={signOut} title={lang === 'fa' ? 'پاک‌کردن پروفایل محلی' : 'Clear local profile'}><LogOut size={17}/></button></div> : <button className="login-button" onClick={() => setAuthOpen(true)}><UserRound size={16}/><span>{lang === 'fa' ? 'پروفایل محلی' : 'Local profile'}</span></button>}
            <button className="mobile-toggle" onClick={() => setMobileMenu((v) => !v)} aria-label="Toggle navigation"><Menu/></button>
          </div>
        </div>
        <nav className={`main-nav ${mobileMenu ? 'nav-open' : ''}`} aria-label="Main navigation">
          {tabs.map(([id, key, Icon]) => <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => go(id)}><Icon size={15}/><span>{t[key]}</span>{id === 'suggestions' && <i className="nav-dot"/>}</button>)}
          {ownerPanelOpen && <button className={`nav-link owner-nav ${page === 'owner' ? 'active' : ''}`} onClick={() => go('owner')}><Crown size={15}/><span>{t.ownerDesk}</span></button>}
        </nav>
      </header>

      <main className="main-content">
        {page === 'home' && <HomePage t={t} lang={lang} data={data} search={search} go={go} openGame={openGame} toggleFavorite={toggleFavorite} favorites={favorites} copyText={copyText} playTrack={playTrack} addToQueue={addToQueue} currentTrack={currentTrack} playerPlaying={playerPlaying} canAccessVip={ownerMode || isVip} onRequestSong={() => setRequestModalOpen(true)} />}
        {page === 'games' && <CollectionPage t={t} motion={motion} title={t.gamesTitle} subtitle={t.gamesSub} icon={<Gamepad2/>} items={visibleGames} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} filterOptions={['all', ...new Set(data.games.map((x) => x.genre).filter(Boolean))]} empty={t.empty} render={(item) => item.vip_required && !(ownerMode || isVip) ? <VipLockedCard key={item.id} title={item.title} lang={lang} onClick={() => go('shop')}/> : <GameCard key={item.id} game={item} t={t} lang={lang} open={() => openGame(item)} favorite={favorites.includes(`games:${item.id}`)} onFavorite={() => toggleFavorite('games', item.id)}/>} />}
        {page === 'robloxMusic' && (activeCode ? <CodeDetailPage item={activeCode} lang={lang} t={t} favorite={favorites.includes(`codes:${activeCode.id}`)} onFavorite={() => toggleFavorite('codes', activeCode.id)} copyText={copyText} go={go} report={() => reportContent('code', activeCode)}/> : <CollectionPage t={t} motion={motion} title={t.robloxMusicTitle} subtitle={t.robloxMusicSub} icon={<AudioLines/>} items={visibleCodes} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} filterOptions={['all','active','expired']} empty={t.empty} render={(item) => item.vip_required && !(ownerMode || isVip) ? <VipLockedCard key={item.id} title={item.game_name || item.code} lang={lang} onClick={() => go('shop')} minimal/> : <CodeCard key={item.id} item={item} t={t} lang={lang} favorite={favorites.includes(`codes:${item.id}`)} onFavorite={() => toggleFavorite('codes', item.id)} copyText={(value) => { recordHistory('codes', item); copyText(value); }} onReport={() => reportContent('code', item)} onOpen={openCode}/>} />)}
        {page === 'news' && <NewsPage lang={lang} items={data.news || []} initialSlug={routeInfo.slug} canAccessVip={ownerMode || isVip} go={go}/ >}
        {page === 'music' && (activeTrack ? <TrackDetailPage item={activeTrack} lang={lang} t={t} favorite={favorites.includes(`tracks:${activeTrack.id}`)} onFavorite={() => toggleFavorite('tracks', activeTrack.id)} onPlay={playTrack} isCurrent={currentTrack?.id === activeTrack.id} playerPlaying={playerPlaying} canAccessVip={ownerMode || isVip} onQueue={addToQueue} go={go}/> : <><div className="music-request-strip"><div><span className="eyebrow">ZAYZO REQUEST LINE</span><b>{lang === 'fa' ? 'آهنگی که دنبالش می‌گردی اینجا نیست؟' : 'Can’t find the track you want?'}</b></div><button className="outline-button" onClick={() => setRequestModalOpen(true)}><SendHorizontal size={15}/>{lang === 'fa' ? 'درخواست آهنگ' : 'Request a song'}</button></div><CollectionPage t={t} motion={motion} title={t.musicTitle} subtitle={t.musicSub} icon={<Music2/>} items={visibleTracks} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} filterOptions={['all', ...new Set(data.tracks.map((x) => x.genre).filter(Boolean))]} empty={t.empty} render={(item) => <TrackCard key={item.id} item={item} t={t} lang={lang} favorite={favorites.includes(`tracks:${item.id}`)} onFavorite={() => toggleFavorite('tracks', item.id)} onPlay={playTrack} onQueue={addToQueue} onReport={() => reportContent('track', item)} onOpen={() => go('music', trackSlug(item))} isCurrent={currentTrack?.id === item.id} playerPlaying={playerPlaying} canAccessVip={ownerMode || isVip}/>} /></>)}
        {page === 'shop' && <ShopPage t={t} lang={lang} data={data} vipData={vipData} isVip={isVip} membership={currentMembership} submitPurchase={submitPurchase}/>}
        {page === 'suggestions' && <CommunityPage t={t} lang={lang} session={session} data={data} title={suggestionTitle} setTitle={setSuggestionTitle} body={suggestionBody} setBody={setSuggestionBody} kind={suggestionType} setKind={setSuggestionType} submit={submitSuggestion} openAuth={() => setAuthOpen(true)}/ >}
        {page === 'favorites' && <FavoritesPage t={t} lang={lang} games={favoriteGames.filter(x=>!x.vip_required || isVip || ownerMode)} codes={[...favoriteCodes].filter(x=>!x.vip_required || isVip || ownerMode)} tracks={favoriteTracks.filter(x=>!x.vip_required || isVip || ownerMode)} openGame={openGame} toggleFavorite={toggleFavorite} copyText={copyText} playTrack={playTrack} currentTrack={currentTrack} playerPlaying={playerPlaying} canAccessVip={isVip}/ >}
        {page === 'trending' && <TrendingPage t={t} lang={lang} items={trendingItems} viewCounts={viewCounts} openGame={openGame} go={go} playTrack={playTrack} toggleFavorite={toggleFavorite} favorites={favorites} reportContent={reportContent}/>}
        {page === 'history' && <HistoryPage t={t} lang={lang} entries={historyItems} clear={() => { setHistory([]); addAudit('history_cleared', { summary: 'Browsing history cleared.' }); }} openGame={openGame} go={go}/>}
        {page === 'collections' && <CollectionsPage t={t} lang={lang} collections={collections} setCollections={setCollections} data={data} openGame={openGame} go={go} playTrack={playTrack} addAudit={addAudit} initialSlug={routeInfo.slug}/>}
        {import.meta.env.DEV && page === 'owner' && (ownerPanelOpen ? <OwnerStudio t={t} lang={lang} data={data} vipData={vipData} setVipData={setOwnerVipDraft} activityLog={activityLog} versions={contentVersions} bulkUpdate={bulkUpdateRecords} restoreVersion={restoreContentVersion} saveSetting={writeSetting} ownerSearch={ownerSearch} setOwnerSearch={setOwnerSearch} section={ownerSection} setSection={setOwnerSection} editing={editing} setEditing={setEditing} editorType={editorType} setEditorType={setEditorType} save={writeRecord} remove={removeRecord} updateSuggestion={updateSuggestion} reviewCommunityIssue={reviewCommunityIssue} reviewPurchase={reviewPurchase} updateMembership={updateMembership} addAudit={addAudit} refresh={refresh} notify={notify} githubRepo={githubRepo} exportContent={exportSiteJson} exportVip={exportVipJson} setRepository={(value) => { if (!ownerPanelOpen) return; const cleaned = value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/^\/+|\/+$/g, ''); if (!/^[\w.-]+\/[\w.-]+$/.test(cleaned)) { notify(lang === 'fa' ? 'قالب باید username/repository باشد.' : 'Use the format username/repository.'); return; } try { localStorage.setItem('zayzo-github-repo', cleaned); notify(lang === 'fa' ? 'مخزن ذخیره شد.' : 'Repository saved.'); } catch { notify(lang === 'fa' ? 'ذخیره تنظیمات مرورگر ممکن نشد.' : 'Could not save the repository setting in this browser.'); } }}/> : localOwnerRouteActive ? <LocalOwnerAccess onUnlock={async (pin) => { const response = await fetch('/__zayzo_owner_unlock', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) }); const result = await response.json().catch(() => ({})); if (!response.ok || !result.authorized) throw new Error(response.status === 429 ? (lang === 'fa' ? 'تلاش‌های زیاد؛ یک دقیقه بعد دوباره امتحان کن.' : 'Too many attempts. Try again in one minute.') : (lang === 'fa' ? 'کلید محلی اشتباه است یا پنل محلی تنظیم نشده.' : 'Incorrect key or local owner security is not configured.')); setLocalOwnerUnlocked(true); notify(lang === 'fa' ? 'پنل محلی باز شد.' : 'Local owner studio unlocked.'); }} /> : null)}
      </main>

      <SocialGrid t={t} lang={lang} links={data.social_links || []}/>
      <footer className="site-footer">
        <div className="footer-top"><div className="footer-brand"><span className="brand-mark small">Z<span>.</span></span><div><strong>ZAYZO MUSIC</strong><small>{t.footer}</small></div></div>{import.meta.env.DEV && localOwnerPath && <button className="owner-entry" onClick={() => go('owner')}><ShieldCheck size={14}/>{t.ownerPrompt}</button>}</div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} Zayzo Music. All rights reserved.</span><span className="footer-status"><i/> {lang === 'fa' ? 'برای جامعه موسیقی ساخته شده' : 'MADE FOR THE MUSIC COMMUNITY'}</span></div>
      </footer>
      {currentTrack?.audio_url && <GlobalPlayer track={currentTrack} playing={playerPlaying} setPlaying={setPlayerPlaying} lang={lang} queue={playQueue} queueOpen={queueOpen} setQueueOpen={setQueueOpen} onPlayQueued={playQueuedTrack} onRemoveQueued={removeFromQueue} onMoveQueued={moveQueuedTrack} onEnded={advanceQueue} onPlaybackError={() => notify(lang === 'fa' ? 'فایل صوتی پیدا نشد یا قابل پخش نیست؛ مسیر فایل و وجود آن در public/audio را بررسی کن.' : 'Audio file not found or unsupported. Check its path and confirm it exists in public/audio.')} onClose={() => { setPlayerPlaying(false); setCurrentTrack(null); }}/>} 
      {vipContactOrder && <VipContactModal order={vipContactOrder} links={data.social_links || []} lang={lang} onClose={() => setVipContactOrder(null)} notify={notify}/>}

      {authOpen && <AuthModal lang={lang} username={authUsername} setUsername={setAuthUsername} submit={submitAuth} onClose={() => setAuthOpen(false)}/> }
      {requestModalOpen && <RequestSongModal lang={lang} settings={data.request_settings || emptyData.request_settings} onClose={() => setRequestModalOpen(false)} notify={notify}/>}
      {selectedGame && <GameModal game={selectedGame} t={t} lang={lang} onClose={closeGame} />}
      {toast && <div className="toast-message"><span><Check size={15}/></span>{toast}</div>}
    </div>
  );
}

function HomePage({ t, lang, data, search, go, openGame, toggleFavorite, favorites, copyText, playTrack, addToQueue, currentTrack, playerPlaying, canAccessVip, onRequestSong }) {
  const liveGames = data.games.filter((x) => x.published !== false);
  const liveCodes = data.codes.filter((x) => (x.kind === 'audio' || x.category === 'audio') && x.published !== false);
  const liveTracks = data.tracks.filter((x) => x.published !== false && (!x.vip_required || canAccessVip));
  const featuredGames = liveGames.filter((x) => x.featured).slice(0, 4);
  const games = (featuredGames.length ? featuredGames : liveGames).slice(0, 4);
  const latestCodes = liveCodes.slice(0, 3);
  const latestTracks = liveTracks.slice(0, 3);
  const freshNews = (data.news || []).filter((item) => item.published !== false && item.show_on_home !== false && (!item.vip_required || canAccessVip)).sort((a,b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0)).slice(0,2);
  const curatedCollections = (data.zayzo_collections || []).filter((item) => item.published !== false).sort((a,b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || Number(a.sort_order || 0) - Number(b.sort_order || 0)).slice(0,3);
  return <>
    <section className="hero-section">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-icon"><Sparkles size={13}/></span>{t.heroEyebrow}<span className="eyebrow-line"/></div>
        <h1>{t.heroTitle.split('\n').map((line, i) => <React.Fragment key={i}>{i > 0 && <br/>}{line.split(' ').map((word, j) => <span className={j === line.split(' ').length - 1 ? 'gradient-word' : ''} key={`${i}-${j}`}>{word} </span>)}</React.Fragment>)}</h1>
        <p>{t.heroText}</p><div className="hero-actions"><button className="primary-button magnetic-button" onClick={() => go('games')}>{t.explore}<ArrowRight size={17}/></button><button className="text-button" onClick={() => go('music')}><Play size={15}/>{t.navMusic}</button></div>
        <div className="hero-proof"><span><i className="proof-dot"/>CURATED DISCOVERY</span><span><i className="proof-dot blue"/>BUILT FOR PLAYERS</span></div>
      </div>
      <div className="hero-visual">
        <div className="hero-visual-backdrop" aria-hidden="true"><span/><span/><span/></div>
        <div className="hero-floating-card fc-top"><span className="floating-icon"><Gamepad2 size={17}/></span><div><b>{t.gameCount}</b><small>DISCOVER GAMES</small></div><ChevronRight size={15}/></div>
        <div className="hero-sound-core" aria-hidden="true">
          <div className="sound-core-topline"><span>ZY / AUDIO ENGINE</span><i>LIVE SIGNAL</i></div>
          <div className="sound-core-mark"><span className="sound-mark-z">Z</span><span className="sound-mark-wave"><i/><i/><i/><i/><i/><i/><i/><i/><i/></span></div>
          <div className="sound-core-foot"><span>PLAY</span><b>LISTEN BEYOND</b><span>DISCOVER</span></div>
        </div>
        <div className="hero-floating-card fc-bottom"><span className="floating-icon music-float"><AudioLines size={17}/></span><div><b>{t.audioIds}</b><small>ROBLOX AUDIO</small></div><span className="wave-mini"><i/><i/><i/><i/><i/></span></div>
        <div className="hero-star star-a">✳</div><div className="hero-star star-b">✦</div>
      </div>
      <div className="hero-bottomline"><span>01 / DISCOVER</span><span className="hero-bottom-rule"/><span>GAMES · AUDIO IDS · MUSIC</span></div>
    </section>

    <section className="stats-row">
      <Stat icon={<Gamepad2/>} number={liveGames.length} label={t.gameCount}/><Stat icon={<AudioLines/>} number={liveCodes.filter((x) => x.status === 'active').length} label={lang === 'fa' ? 'آیدی‌های فعال' : 'Active audio IDs'}/><Stat icon={<AudioLines/>} number={liveCodes.filter((x) => x.kind === 'audio' || x.category === 'audio').length} label={t.audioIds}/><Stat icon={<Music2/>} number={liveTracks.length} label={t.tracks}/>
    </section>

    <section className="section-block"><SectionHeading eyebrow="HANDPICKED" title={t.featured} action={t.viewAll} onAction={() => go('games')}/>
      {games.length ? <div className="game-grid">{games.map((game) => game.vip_required && !canAccessVip ? <VipLockedCard key={game.id} title={game.title} lang={lang} onClick={() => go('shop')}/> : <GameCard key={game.id} game={game} t={t} lang={lang} open={() => openGame(game)} favorite={favorites.includes(`games:${game.id}`)} onFavorite={() => toggleFavorite('games', game.id)}/>)}</div> : <EmptyState t={t} />}
    </section>

    <section className="discovery-band"><div><span className="eyebrow"><span className="eyebrow-icon"><Zap size={13}/></span>THE LIBRARY</span><h2>{lang === 'fa' ? 'هر چیزی که دنبالش هستی، یک‌جا.' : 'Everything you came for.\nAll in one place.'}</h2><p>{lang === 'fa' ? 'از بازی‌های روبلاکس و آیدی‌های صوتی تا آهنگ‌هایی که ارزش شنیدن دارند.' : 'From Roblox games and audio IDs to tracks worth listening to.'}</p></div><div className="discovery-actions"><button onClick={() => go('robloxMusic')}><AudioLines size={17}/>{t.navRobloxMusic}<ArrowRight size={15}/></button><button onClick={() => go('music')}><Music2 size={17}/>{t.navMusic}<ArrowRight size={15}/></button></div><div className="discovery-glow"/></section>

    {freshNews.length > 0 && <section className="whats-new-section section-block compact-section"><SectionHeading eyebrow="WHAT'S NEW" title={lang === 'fa' ? 'تازه‌های زایزو' : "What’s new"} action={lang === 'fa' ? 'همه خبرها' : 'All updates'} onAction={() => go('news')}/><div className="whats-new-list">{freshNews.map((item) => <button className="whats-new-item reveal-card" key={item.id} onClick={() => go('news')}><span className="whats-new-art">{item.image_url ? <img src={item.image_url} alt="" loading="lazy"/> : <Newspaper size={18}/>}</span><span className="whats-new-copy"><small>{item.topic || (lang === 'fa' ? 'به‌روزرسانی' : 'UPDATE')} · {new Date(item.published_at || item.created_at || Date.now()).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { month:'short', day:'numeric' })}</small><b>{(lang === 'fa' && item.title_fa) || item.title}</b><span>{(lang === 'fa' && item.excerpt_fa) || item.excerpt || ''}</span></span><ArrowRight size={16}/></button>)}</div></section>}

    <section className="section-block compact-section"><SectionHeading eyebrow="FRESH DROPS" title={t.latest} action={t.viewAll} onAction={() => go('robloxMusic')}/>
      {latestCodes.length ? <div className="code-grid">{latestCodes.map((item) => item.vip_required && !canAccessVip ? <VipLockedCard key={item.id} title={item.game_name || item.code} lang={lang} onClick={() => go('shop')} minimal/> : <CodeCard key={item.id} item={item} t={t} lang={lang} favorite={favorites.includes(`codes:${item.id}`)} onFavorite={() => toggleFavorite('codes', item.id)} copyText={copyText}/>)}</div> : <EmptyState t={t}/>}
    </section>
    <section className="section-block compact-section"><SectionHeading eyebrow="NOW PLAYING" title={t.musicTitle} action={t.viewAll} onAction={() => go('music')}/>
      {latestTracks.length ? <div className="track-grid">{latestTracks.map((item) => <TrackCard key={item.id} item={item} t={t} lang={lang} favorite={favorites.includes(`tracks:${item.id}`)} onFavorite={() => toggleFavorite('tracks', item.id)} onPlay={playTrack} onQueue={addToQueue} isCurrent={currentTrack?.id === item.id} playerPlaying={playerPlaying} canAccessVip={canAccessVip}/>)}</div> : <EmptyState t={t}/>}
    </section>
    {curatedCollections.length > 0 && <section className="section-block compact-section"><SectionHeading eyebrow="CURATED BY ZAYZO" title={lang === 'fa' ? 'مجموعه‌های زایزو' : 'Zayzo Collections'} action={lang === 'fa' ? 'همه مجموعه‌ها' : 'All collections'} onAction={() => go('collections')}/><div className="curated-collections-grid home-curated-grid">{curatedCollections.map((item) => <button className="curated-collection-card reveal-card" key={item.id} onClick={() => go('collections', item.slug || makeSlug(item.title))}><div className="curated-collection-cover" style={item.cover_url ? { backgroundImage:`linear-gradient(180deg,transparent,rgba(4,8,18,.82)),url("${item.cover_url}")` } : {}}><span>{(item.items || []).length} {lang === 'fa' ? 'مورد' : 'items'}</span><b>{(lang === 'fa' && item.title_fa) || item.title}</b></div><p>{(lang === 'fa' && item.description_fa) || item.description || ''}</p></button>)}</div></section>}
    <section className="community-cta"><div className="community-cta-icon"><MessageSquarePlus size={24}/></div><div><span className="eyebrow">YOUR VOICE MATTERS</span><h3>{lang === 'fa' ? 'ایده‌ات می‌تونه بخش بعدی سایت باشه.' : 'Your idea could shape what comes next.'}</h3><p>{lang === 'fa' ? 'بازی، موزیک یا قابلیتی که دوست داری را پیشنهاد بده.' : 'Suggest a game, track or feature you would love to see.'}</p></div><div className="community-cta-actions"><button className="outline-button" onClick={() => onRequestSong?.()}><SendHorizontal size={15}/>{lang === 'fa' ? 'درخواست آهنگ' : 'Request a song'}</button><button className="outline-button" onClick={() => go('suggestions')}>{t.navSuggestions}<ArrowRight size={16}/></button></div></section>
  </>;
}

function Stat({ icon, number, label }) { return <div className="stat-item"><span className="stat-icon">{icon}</span><div><strong>{number.toLocaleString()}</strong><small>{label}</small></div></div>; }
function SectionHeading({ eyebrow, title, action, onAction }) { return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{action && <button className="section-action" onClick={onAction}>{action}<ArrowRight size={15}/></button>}</div>; }
function EmptyState({ t }) { return <div className="empty-state"><span className="empty-orb"><Sparkles size={23}/></span><strong>{t.empty}</strong><p>{t.emptyHint}</p></div>; }
function VipLockedCard({ title, lang, onClick, minimal = false }) {
  const fa = lang === 'fa';

  return (
    <button className="vip-locked-card reveal-card" onClick={onClick}>
      <span className="vip-lock-art">
        <LockKeyhole size={27}/>
        <i/>
      </span>

      <span className="vip-lock-copy">
        {minimal ? (
          <small>{fa ? 'فقط برای اعضای VIP' : 'EXCLUSIVE VIP ACCESS'}</small>
        ) : (
          <>
            <b>{title || (fa ? 'محتوای ویژه' : 'Premium content')}</b>
            <small>{fa ? 'فقط برای اعضای VIP' : 'EXCLUSIVE VIP ACCESS'}</small>
          </>
        )}
      </span>

      {!minimal && (
        <span className="vip-lock-action">
          {fa ? 'بازکردن' : 'Unlock'} <Crown size={14}/>
        </span>
      )}
    </button>
  );
}function formatPlayerTime(value) {
  const seconds = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function GlobalPlayer({ track, playing, setPlaying, lang, queue = [], queueOpen, setQueueOpen, onPlayQueued, onRemoveQueued, onMoveQueued, onEnded, onPlaybackError, onClose }) {
  const audioRef = useRef(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  useEffect(() => { setCurrentTime(0); setDuration(0); }, [track?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      const attempt = audio.play();
      if (attempt?.catch) attempt.catch((error) => {
        setPlaying(false);
        if (error?.name !== 'NotAllowedError') onPlaybackError?.();
      });
    } else audio.pause();
  }, [track?.id, playing, setPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume, track?.id]);

  const seek = (value) => {
    const next = Number(value);
    if (!Number.isFinite(next)) return;
    setCurrentTime(next);
    if (audioRef.current) audioRef.current.currentTime = next;
  };
  const toggleMute = () => setVolume((value) => value > 0 ? 0 : 1);

  return <section className="global-player" aria-label={lang === 'fa' ? 'پخش‌کننده موسیقی' : 'Music player'}>
    <div className="global-player-main">
      <div className="global-player-info">
        <div className="global-player-art">{track.cover_url ? <img src={resolveSiteAsset(track.cover_url)} alt=""/> : <Music2 size={18}/>}</div>
        <div className="global-player-copy"><b title={(lang === 'fa' && track.title_fa) || track.title}>{(lang === 'fa' && track.title_fa) || track.title}</b><small>{(lang === 'fa' && track.artist_fa) || track.artist || 'Zayzo Music'}</small></div>
      </div>
      <div className="global-player-actions">
        <button className={`global-player-queue ${queueOpen ? 'active' : ''}`} onClick={() => setQueueOpen?.((value) => !value)} aria-label={lang === 'fa' ? 'صف پخش' : 'Playback queue'} aria-expanded={Boolean(queueOpen)}><ListMusic size={16}/>{queue.length > 0 && <span>{queue.length}</span>}</button>
        <button className="global-player-toggle" onClick={() => setPlaying((value) => !value)} aria-label={playing ? (lang === 'fa' ? 'توقف' : 'Pause') : (lang === 'fa' ? 'پخش' : 'Play')}>
          {playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}
        </button>
        <button className="global-player-volume" onClick={toggleMute} aria-label={volume > 0 ? (lang === 'fa' ? 'بی‌صدا' : 'Mute') : (lang === 'fa' ? 'با صدا' : 'Unmute')}>
          {volume > 0 ? <Volume2 size={16}/> : <VolumeX size={16}/>}
        </button>
        <button className="global-player-close" onClick={onClose} aria-label={lang === 'fa' ? 'بستن پخش‌کننده' : 'Close player'}><X size={16}/></button>
      </div>
    </div>
    <div className="global-player-timeline">
      <span className="player-time">{formatPlayerTime(currentTime)}</span>
      <input className="player-seek" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={(event) => seek(event.target.value)} style={{ '--seek-progress': `${progress}%` }} aria-label={lang === 'fa' ? 'جلو و عقب بردن آهنگ' : 'Seek through track'} aria-valuetext={`${formatPlayerTime(currentTime)} / ${formatPlayerTime(duration)}`} disabled={!duration}/>
      <span className="player-time">{formatPlayerTime(duration)}</span>
    </div>
    <audio ref={audioRef} src={resolveSiteAsset(track.audio_url)} preload="metadata" aria-hidden="true" tabIndex={-1} onLoadedMetadata={(event) => { setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0); setCurrentTime(0); }} onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime || 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setCurrentTime(0); if (onEnded) onEnded(); else setPlaying(false); }} onError={() => { setPlaying(false); onPlaybackError?.(); }}/>
    {queueOpen && <div className="player-queue-panel"><div className="player-queue-head"><b>{lang === 'fa' ? 'صف پخش' : 'Up next'}</b><span>{queue.length} {lang === 'fa' ? 'آهنگ' : 'tracks'}</span><button className="tiny-icon" onClick={() => setQueueOpen(false)} aria-label={lang === 'fa' ? 'بستن صف' : 'Close queue'}><X size={14}/></button></div>{queue.length ? <div className="player-queue-list">{queue.map((item,index)=><div className="player-queue-row" key={item.id}><span>{String(index+1).padStart(2,'0')}</span><div><b>{(lang === 'fa' && item.title_fa) || item.title}</b><small>{(lang === 'fa' && item.artist_fa) || item.artist || 'Zayzo Music'}</small></div><button className="tiny-icon queue-move" disabled={index===0} onClick={() => onMoveQueued?.(item.id,-1)} aria-label={lang === 'fa' ? 'انتقال به بالا' : 'Move up'} title={lang === 'fa' ? 'انتقال به بالا' : 'Move up'}>↑</button><button className="tiny-icon queue-move" disabled={index===queue.length-1} onClick={() => onMoveQueued?.(item.id,1)} aria-label={lang === 'fa' ? 'انتقال به پایین' : 'Move down'} title={lang === 'fa' ? 'انتقال به پایین' : 'Move down'}>↓</button><button className="tiny-icon" onClick={() => onPlayQueued?.(item)} aria-label={lang === 'fa' ? 'پخش' : 'Play'}><Play size={14}/></button><button className="tiny-icon danger" onClick={() => onRemoveQueued?.(item.id)} aria-label={lang === 'fa' ? 'حذف' : 'Remove'}><X size={14}/></button></div>)}</div> : <p className="player-queue-empty">{lang === 'fa' ? 'صف پخش خالی است؛ از کارت آهنگ‌ها چیزی اضافه کن.' : 'The queue is empty. Add tracks from their cards.'}</p>}</div>}
  </section>;
}


function CollectionPage({ t, motion, title, subtitle, icon, items, search, setSearch, filter, setFilter, filterOptions, render }) {
  const sectionRef = useRef(null);
  const flipStateRef = useRef(null);
  const flipTweenRef = useRef(null);
  const changeFilter = (option) => {
    if (option === filter) return;
    flipTweenRef.current?.kill();
    flipStateRef.current = motionRank === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : Flip.getState(sectionRef.current?.querySelectorAll('.reveal-card') || []);
    setFilter(option);
  };
  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state) return undefined;
    flipStateRef.current = null;
    flipTweenRef.current = Flip.from(state, { duration: motionRank >= 2 ? .62 : .34, ease: motionRank >= 2 ? 'power3.out' : 'power2.out', stagger: motionRank >= 2 ? .018 : 0, absolute: false, prune: true, nested: true, scale: false, onComplete: () => { flipTweenRef.current = null; ScrollTrigger.refresh(); } });
    return () => { flipTweenRef.current?.kill(); flipTweenRef.current = null; };
  }, [items, motion]);
  useEffect(() => () => flipTweenRef.current?.kill(), []);
  return <section className="collection-page" ref={sectionRef}><div className="page-heading"><div className="page-icon">{icon}</div><div><span className="eyebrow">ZAYZO LIBRARY</span><h1>{title}</h1><p>{subtitle}</p></div><span className="page-count">{items.length.toString().padStart(2, '0')} ITEMS</span></div>
    <div className="collection-tools"><div className="inline-search"><Search size={17}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.search}/><button onClick={() => setSearch('')} aria-label="Clear search"><X size={14}/></button></div><div className="filter-pills">{filterOptions.map((option) => <button key={option} className={filter === option ? 'selected' : ''} onClick={() => changeFilter(option)}>{option === 'all' ? t.all : option === 'active' ? t.active : option === 'expired' ? t.expired : option}</button>)}</div></div>
    {items.length ? <div className="collection-grid">{items.map(render)}</div> : <EmptyState t={t}/>}
  </section>;
}

function CardImage({ src, alt, type = 'game' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return <div className={`card-image image-${type}`}>
    {src && !broken ? <img src={src} alt={alt || ''} loading="lazy" onError={() => setBroken(true)}/> : <div className="image-placeholder"><span>{type === 'music' ? <Music2/> : type === 'code' ? <Code2/> : <Gamepad2/>}</span><b>Z<span>.</span></b></div>}
    <div className="image-overlay"/>
  </div>;
}
function FavoriteButton({ active, onClick, label }) { return <button className={`favorite-button ${active ? 'is-favorite' : ''}`} onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={label} title={label}><Heart size={17} fill={active ? 'currentColor' : 'none'}/></button>; }
function GameCard({ game, t, lang, open, favorite, onFavorite }) {
  return <article className="game-card reveal-card" onClick={open} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const dx=(e.clientX-r.left)/r.width-.5; const dy=(e.clientY-r.top)/r.height-.5; e.currentTarget.style.setProperty('--mx', `${e.clientX-r.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY-r.top}px`); e.currentTarget.style.setProperty('--tilt-x', `${dx*5}deg`); e.currentTarget.style.setProperty('--tilt-y', `${-dy*5}deg`); }} onMouseLeave={(e) => { e.currentTarget.style.setProperty('--tilt-x','0deg'); e.currentTarget.style.setProperty('--tilt-y','0deg'); }}>
    <div className="game-image-wrap"><CardImage src={game.image_url} alt={game.title}/><div className="game-image-top">{game.featured && <span className="featured-tag"><Star size={11} fill="currentColor"/> FEATURED</span>}<FavoriteButton active={favorite} onClick={onFavorite} label={favorite ? t.unfavorite : t.favorite}/></div><span className="game-image-bottom">{game.genre || 'ROBLOX GAME'}</span></div>
    <div className="game-card-copy"><div className="card-title-line"><h3>{(lang === 'fa' && game.title_fa) || game.title}</h3><span className="card-arrow"><ArrowUpRightIcon/></span></div><p>{(lang === 'fa' && game.description_fa) || game.description || t.emptyHint}</p><div className="game-card-footer"><span><Gamepad2 size={13}/>{game.genre || 'Game'}</span><span>{t.details}<ChevronRight size={13}/></span></div></div>
  </article>;
}
function ArrowUpRightIcon() { return <ExternalLink size={15}/>; }
function CodeCard({ item, t, lang, favorite, onFavorite, copyText, onReport, onOpen }) {
  const isExpired = item.status === 'expired';
  return <article className="code-card reveal-card"><div className="code-card-top"><span className={`status-tag ${isExpired ? 'expired' : 'active'}`}><i/>{isExpired ? t.expired : t.active}</span>{item.verified_at && <span className="verified-tag"><ShieldCheck size={11}/>{lang === 'fa' ? 'تأیید زایزو' : 'Verified'}</span>}<FavoriteButton active={favorite} onClick={onFavorite} label={favorite ? t.unfavorite : t.favorite}/></div><button className="code-game-name code-open-link" onClick={() => onOpen?.(item)}>{item.game_name || 'ROBLOX'} <ArrowUpRightIcon/></button><div className="code-value-row"><code>{item.code}</code><button className="copy-button" disabled={!item.code} onClick={() => copyText(item.code)}><Clipboard size={15}/>{t.copy}</button></div><p className="code-reward"><span>{t.reward}</span>{item.reward || '—'}</p><div className="code-card-bottom"><span>{item.category || item.kind || 'CODE'}</span>{onOpen && <button className="code-detail-link" onClick={() => onOpen(item)}>{t.details} <ArrowRight size={12}/></button>}{item.created_at && <time>{new Date(item.created_at).toLocaleDateString()}</time>}{onReport && <button className="tiny-report" onClick={onReport} title={t.report}><Flag size={13}/></button>}</div></article>;
}
function TrackCard({ item, t, lang, favorite, onFavorite, onPlay, onQueue, isCurrent, playerPlaying, canAccessVip = false, onReport, onOpen }) {
  if (item.vip_required && !canAccessVip) return <VipLockedCard lang={lang} onClick={() => onPlay(item)} minimal/>;  return <article className="track-card reveal-card"><div className="track-cover-wrap"><CardImage src={item.cover_url} alt={item.title} type="music"/><FavoriteButton active={favorite} onClick={onFavorite} label={favorite ? t.unfavorite : t.favorite}/><div className="track-play-button">{item.audio_url ? <button onClick={() => onPlay(item)} aria-label={isCurrent && playerPlaying ? 'Pause' : t.play}>{isCurrent && playerPlaying ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button> : <span><Music2 size={19}/></span>}</div></div><div className="track-copy"><div className="track-title-row"><div><h3>{(lang === 'fa' && item.title_fa) || item.title}</h3><p>{(lang === 'fa' && item.artist_fa) || item.artist || 'Unknown artist'}</p></div><span className="track-kind">{item.genre || 'TRACK'}</span></div>{item.description && <p className="track-description">{(lang === 'fa' && item.description_fa) || item.description}</p>}{item.lyric_text && <details className="lyrics-details"><summary>{t.lyrics}</summary><p>{item.lyric_text}</p></details>}{onQueue && item.audio_url && <button className="track-queue-link" onClick={() => onQueue(item)}><ListMusic size={14}/>{lang === 'fa' ? 'افزودن به صف' : 'Add to queue'}</button>}{onOpen && <button className="track-detail-link" onClick={onOpen}>{lang === 'fa' ? 'جزئیات آهنگ' : 'Track details'} <ArrowRight size={13}/></button>}{onReport && <button className="tiny-report track-report" onClick={onReport}><Flag size={13}/>{t.report}</button>}{item.download_enabled && item.audio_url && <button className="download-link download-button" onClick={async () => {
      try {
      const downloadUrl = resolveSiteAsset(item.audio_url);
      const response = await fetch(downloadUrl); if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob(); const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = objectUrl;
      const ext = new URL(downloadUrl, location.href).pathname.split('.').pop() || 'mp3';
      anchor.download = `${(item.title || 'zayzo-track').replace(/[^a-z0-9-_]+/gi,'-')}.${ext}`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
    } catch (error) { console.error(error); }
  }}><ArrowDownToLine size={14}/>{t.download}</button>}</div></article>;
}

function CodeDetailPage({ item, lang, t, favorite, onFavorite, copyText, go, report }) {
  const fa = lang === 'fa';
  return <section className="detail-page code-detail-page"><button className="back-link" onClick={() => go('robloxMusic')}><ArrowLeft size={15}/>{fa ? 'همه آیدی‌های صوتی' : 'All audio IDs'}</button><div className="detail-hero"><div className="detail-art code-detail-art"><AudioLines size={46}/><span>ROBLOX AUDIO</span></div><div className="detail-copy"><span className="eyebrow">ZAYZO AUDIO LIBRARY</span><h1>{item.game_name || 'Roblox Audio'}</h1><p>{item.reward || (fa ? 'کد صوتی روبلاکس' : 'Roblox audio ID')}</p><div className="detail-meta"><span className={`status-tag ${item.status === 'expired' ? 'expired' : 'active'}`}><i/>{item.status === 'expired' ? t.expired : t.active}</span><span>{item.kind || item.category || 'Audio'}</span>{item.verified_at && <span className="verified-tag"><ShieldCheck size={11}/>{fa ? 'تأیید زایزو' : 'Verified'}</span>}{item.created_at && <time>{new Date(item.created_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US')}</time>}</div><div className="detail-code-row"><code>{item.code}</code><button className="primary-button" onClick={() => copyText(item.code)}><Clipboard size={16}/>{t.copy}</button><FavoriteButton active={favorite} onClick={onFavorite} label={favorite ? t.unfavorite : t.favorite}/></div>{report && <button className="tiny-report" onClick={report}><Flag size={13}/>{t.report}</button>}</div></div><div className="detail-info-panel"><h2>{fa ? 'جزئیات آیدی' : 'Audio ID details'}</h2><p>{item.description || (fa ? 'این آیدی را در بخش صوتی روبلاکس وارد کن.' : 'Use this ID in a Roblox audio field.')}</p><small>{fa ? 'آخرین بررسی:' : 'Last checked:'} {item.verified_at ? new Date(item.verified_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US') : (fa ? 'تاریخ ثبت' : 'Added to library')}</small></div></section>;
}

function TrackDetailPage({ item, lang, t, favorite, onFavorite, onPlay, onQueue, isCurrent, playerPlaying, canAccessVip, go }) {
  const fa = lang === 'fa';
  return <section className="detail-page track-detail-page"><button className="back-link" onClick={() => go('music')}><ArrowLeft size={15}/>{fa ? 'بازگشت به موسیقی' : 'Back to music'}</button><div className="detail-hero"><div className="detail-art track-detail-art"><CardImage src={item.cover_url} alt={item.title} type="music"/></div><div className="detail-copy"><span className="eyebrow">ZAYZO MUSIC LIBRARY</span><h1>{(fa && item.title_fa) || item.title}</h1><p>{(fa && item.artist_fa) || item.artist || 'Zayzo Music'}</p><div className="detail-meta"><span>{item.genre || 'TRACK'}</span>{item.created_at && <time>{new Date(item.created_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US')}</time>}{item.source === 'spotify' && <span>Spotify preview</span>}</div><div className="detail-actions"><button className="primary-button" disabled={!item.audio_url} onClick={() => onPlay(item)}>{isCurrent && playerPlaying ? <Pause size={16}/> : <Play size={16}/>} {isCurrent && playerPlaying ? (fa ? 'توقف' : 'Pause') : t.play}</button><FavoriteButton active={favorite} onClick={onFavorite} label={favorite ? t.unfavorite : t.favorite}/>{item.audio_url && onQueue && <button className="outline-button" onClick={() => onQueue(item)}><ListMusic size={15}/>{fa ? 'افزودن به صف' : 'Add to queue'}</button>}{item.spotify_url && <a className="outline-button" href={item.spotify_url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Spotify</a>}</div>{item.preview_only && <small className="preview-note">{fa ? 'پیش‌نمایش کوتاه؛ برای شنیدن نسخهٔ کامل به Spotify برو.' : 'Short preview. Open Spotify for the full track.'}</small>}</div></div><div className="detail-info-panel"><h2>{fa ? 'درباره آهنگ' : 'About this track'}</h2><p>{(fa && item.description_fa) || item.description || (fa ? 'یک انتخاب از کتابخانه موسیقی زایزو.' : 'A selection from the Zayzo music library.')}</p></div></section>;
}

function RequestSongModal({ lang, settings, onClose, notify }) {
  const fa = lang === 'fa';
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    const contact = String(settings?.contact_url || '').trim();
    if (!title.trim() || !contact) { notify(fa ? 'نام آهنگ و راه ارتباطی مالک لازم است.' : 'A song title and owner contact are required.'); return; }
    const message = fa ? `سلام! درخواست اضافه‌شدن این آهنگ به Zayzo Music را دارم.\nآهنگ: ${title.trim()}\nخواننده: ${artist.trim() || 'نامشخص'}\nتوضیحات: ${details.trim() || 'ندارد'}` : `Hi! Please consider adding this track to Zayzo Music.\nTrack: ${title.trim()}\nArtist: ${artist.trim() || 'Unknown'}\nDetails: ${details.trim() || 'None'}`;
    let target = contact;
    try {
      const parsed = new URL(contact);
      if (parsed.hostname === 't.me' || parsed.hostname.endsWith('.t.me')) target = contact;
      else if (parsed.hostname === 'wa.me') target = `https://wa.me/${parsed.pathname.replace(/^\/+/, '')}?text=${encodeURIComponent(message)}`;
    } catch {}
    setBusy(true);
    // Open synchronously from the submit gesture so popup blockers do not swallow the contact page.
    window.open(target, '_blank', 'noopener,noreferrer');
    try { if (!target.includes('?text=')) await navigator.clipboard.writeText(message); }
    catch {}
    setBusy(false);
    notify(fa ? (target.includes('?text=') ? 'پیام درخواست آماده شد.' : 'راه ارتباطی مالک باز شد؛ متن درخواست را ارسال کن.') : (target.includes('?text=') ? 'Your request message is ready.' : 'Owner contact opened. Paste your request message there.'));
    onClose();
  };
  if (settings?.enabled === false) return null;
  return <div className="modal-backdrop request-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="request-modal panel-surface" role="dialog" aria-modal="true" aria-labelledby="request-title"><button className="modal-close" onClick={onClose} aria-label={fa ? 'بستن' : 'Close'}><X size={18}/></button><span className="eyebrow">ZAYZO REQUEST LINE</span><h2 id="request-title">{fa ? 'درخواست آهنگ' : 'Request a song'}</h2><p>{fa ? 'اسم آهنگ را بنویس؛ پیام آماده می‌شود و به راه ارتباطی مالک می‌روی.' : 'Tell us which track you are looking for. A message will be prepared for the owner.'}</p><form onSubmit={submit}><label>{fa ? 'نام آهنگ' : 'Track title'}<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder={fa ? 'نام آهنگ...' : 'Song title...'}/></label><label>{fa ? 'خواننده (اختیاری)' : 'Artist (optional)'}<input value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={100}/></label><label>{fa ? 'توضیح کوتاه (اختیاری)' : 'Note (optional)'}<textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} maxLength={500}/></label><button className="primary-button full-button" disabled={busy || !title.trim()}>{busy ? (fa ? 'در حال آماده‌سازی…' : 'Preparing…') : <>{fa ? 'ادامه به ارتباط با مالک' : 'Continue to owner'} <SendHorizontal size={15}/></>}</button></form></div></div>;
}

function FavoritesPage({ t, lang, games, codes, tracks, openGame, toggleFavorite, copyText, playTrack, currentTrack, playerPlaying, canAccessVip }) {
  const any = games.length + codes.length + tracks.length;
  return <section className="collection-page"><div className="page-heading"><div className="page-icon"><Heart/></div><div><span className="eyebrow">YOUR COLLECTION</span><h1>{t.favoritesTitle}</h1><p>{t.favoritesSub}</p></div><span className="page-count">{any.toString().padStart(2, '0')} SAVED</span></div>
    {!any ? <EmptyState t={t}/> : <div className="favorites-groups">
      {games.length > 0 && <div><SectionHeading eyebrow="SAVED GAMES" title={t.navGames}/><div className="game-grid">{games.map((x) => <GameCard key={x.id} game={x} t={t} lang={lang} open={() => openGame(x)} favorite onFavorite={() => toggleFavorite('games',x.id)}/>)}</div></div>}
      {codes.length > 0 && <div><SectionHeading eyebrow="SAVED AUDIO IDS" title={t.navRobloxMusic}/><div className="code-grid">{codes.map((x) => <CodeCard key={x.id} item={x} t={t} lang={lang} favorite onFavorite={() => toggleFavorite('codes',x.id)} copyText={copyText}/>)}</div></div>}
      {tracks.length > 0 && <div><SectionHeading eyebrow="SAVED TRACKS" title={t.navMusic}/><div className="track-grid">{tracks.map((x) => <TrackCard key={x.id} item={x} t={t} lang={lang} favorite onFavorite={() => toggleFavorite('tracks',x.id)} onPlay={playTrack} onQueue={addToQueue} isCurrent={currentTrack?.id === x.id} playerPlaying={playerPlaying} canAccessVip={canAccessVip}/>)}</div></div>}
    </div>}
  </section>;
}

function GameModal({ game, t, lang, onClose }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="detail-modal"><button className="modal-close" onClick={onClose}><X size={19}/></button><CardImage src={game.image_url} alt={game.title}/><div className="detail-modal-copy"><span className="eyebrow">{game.genre || 'ROBLOX GAME'}</span><h2>{(lang === 'fa' && game.title_fa) || game.title}</h2><p>{(lang === 'fa' && game.description_fa) || game.description || t.emptyHint}</p>{game.game_url && <a className="primary-button inline-primary" href={game.game_url} target="_blank" rel="noreferrer">{lang === 'fa' ? 'بازکردن بازی' : 'Open game'}<ExternalLink size={15}/></a>}</div></div></div>;
}

function CommunityPage({ t, lang, session, data, title, setTitle, body, setBody, kind, setKind, submit, openAuth }) {
  return <section className="collection-page community-page"><div className="page-heading"><div className="page-icon"><Users/></div><div><span className="eyebrow">BUILT TOGETHER</span><h1>{t.communityTitle}</h1><p>{t.communitySub}</p></div><span className="page-count">{data.suggestions.length.toString().padStart(2, '0')} IDEAS</span></div>
    <div className="community-layout"><form className="suggestion-form panel-surface" onSubmit={submit}><div className="form-heading"><MessageSquarePlus size={20}/><div><h3>{t.suggestionTitle}</h3><p>{lang === 'fa' ? 'ایده یا ایرادت رو همین‌جا بنویس.' : 'Write your idea or feedback here.'}</p></div></div><label>{t.suggestionType}<select value={kind} onChange={(e) => setKind(e.target.value)}><option value="idea">Feature idea</option><option value="game">Game request</option><option value="music">Music request</option><option value="bug">Bug report</option></select></label><label>{t.suggestionName}<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={90} placeholder={lang === 'fa' ? 'یک عنوان کوتاه و واضح' : 'A clear, short title'}/></label><label>{t.suggestionBody}<textarea value={body} onChange={(e) => setBody(e.target.value)} required rows={5} maxLength={1400} placeholder={t.suggestionBody}/></label><button className="primary-button full-button" type="submit"><Send size={15}/>{t.submit}</button></form>
      <div className="suggestion-feed"><div className="feed-heading"><div><span className="eyebrow">COMMUNITY BOARD</span><h2>{lang === 'fa' ? 'پیشنهادهای تازه' : 'Latest ideas'}</h2></div><span className="feed-count">{data.suggestions.length}</span></div>{data.suggestions.length ? data.suggestions.map((item) => <article className="suggestion-item" key={item.id}><div className="suggestion-avatar">{(item.profiles?.username || 'U')[0].toUpperCase()}</div><div className="suggestion-details"><div className="suggestion-meta"><b>@{item.profiles?.username || 'member'}</b><time>{new Date(item.created_at).toLocaleDateString()}</time></div><h3>{item.title}</h3><p>{item.body}</p><div className="suggestion-foot"><span className="suggestion-kind">{item.kind || 'idea'}</span><span className={`suggestion-status ${item.status || 'pending'}`}>{item.status === 'approved' ? t.approved : item.status === 'rejected' ? t.rejected : t.pending}</span></div></div></article>) : <EmptyState t={t}/>}</div>
    </div>
  </section>;
}


function LocalOwnerAccess({ onUnlock }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    if (busy || !pin) return;
    setBusy(true); setError('');
    try { await onUnlock(pin); setPin(''); }
    catch (failure) { setError(failure.message || 'Could not unlock the local workspace.'); }
    finally { setBusy(false); }
  };
  return <section className="local-owner-access">
    <div className="local-owner-mark"><ShieldCheck size={26}/></div>
    <span className="eyebrow">LOCAL DEVELOPMENT CONSOLE</span>
    <h1>Restricted workspace</h1>
    <p>This private editor is available only on your own development server. Enter the local key you created in the terminal setup.</p>
    <form onSubmit={submit}>
      <label htmlFor="local-owner-pin">Local owner key</label>
      <input id="local-owner-pin" type="password" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} placeholder="Enter your local key" required minLength={12} maxLength={128} disabled={busy}/>
      {error && <small role="alert">{error}</small>}
      <button className="primary-button" type="submit" disabled={busy || pin.length < 12}>{busy ? 'Checking…' : 'Unlock workspace'} <ArrowRight size={16}/></button>
    </form>
    <small>Local preview only · Not a public website account</small>
  </section>;
}

function LockIcon() { return <ShieldCheck size={14}/>; }

function OwnerCollectionManager({ lang, data, save, remove, notify }) {
  const fa = lang === 'fa';
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title:'', title_fa:'', description:'', description_fa:'', cover_url:'', published:true, featured:false, items:[] });
  const [selectedItem, setSelectedItem] = useState('');
  const all = [...(data.games||[]).map(x=>({type:'games',item:x})),...(data.codes||[]).filter(x=>x.kind==='audio'||x.category==='audio').map(x=>({type:'codes',item:x})),...(data.tracks||[]).map(x=>({type:'tracks',item:x}))].filter(x=>x.item.published!==false);
  const reset = () => { setEditing(null); setForm({ title:'', title_fa:'', description:'', description_fa:'', cover_url:'', published:true, featured:false, items:[] }); setSelectedItem(''); };
  const start = (item) => { setEditing(item); setForm({ ...item, items:Array.isArray(item.items)?item.items:[] }); };
  const addItem = () => { if (!selectedItem) return; const [type,id] = selectedItem.split(':'); if (form.items.some(x=>x.type===type&&String(x.id)===id)) return; setForm(x=>({...x,items:[...x.items,{type,id}]})); };
  const submit = async (e) => { e.preventDefault(); if (!form.title.trim()) { notify(fa?'نام مجموعه را وارد کن.':'Add a collection title.'); return; } const payload={...form,id:editing?.id||crypto.randomUUID(),slug:makeSlug(form.slug||form.title),sort_order:Number(form.sort_order||0)}; await save('zayzo_collections',payload); reset(); };
  const titleOf = (entry) => { const found=all.find(x=>x.type===entry.type&&String(x.item.id)===String(entry.id)); return found?.item.title||found?.item.game_name||found?.item.code||entry.id; };
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">EDITORIAL COLLECTIONS</span><h2>{fa?'مجموعه‌های منتخب Zayzo':'Zayzo Collections'}</h2><p>{fa?'مجموعه بساز، آهنگ و آیدی اضافه کن و ترتیب نمایش را کنترل کن.':'Create curated collections, add tracks or audio IDs, and control their display order.'}</p></div><span className="feed-count">{(data.zayzo_collections||[]).length}</span></div><div className="owner-collection-layout"><form className="owner-editor panel-surface" onSubmit={submit}><div className="editor-title"><h3>{editing ? (fa?'ویرایش مجموعه':'Edit collection') : (fa?'مجموعه جدید':'New collection')}</h3>{editing&&<button type="button" className="tiny-icon" onClick={reset}><X size={15}/></button>}</div><Field label={fa?'نام مجموعه':'Collection title'} value={form.title} onChange={v=>setForm(x=>({...x,title:v}))} required/><Field label={fa?'نام فارسی':'Persian title'} value={form.title_fa} onChange={v=>setForm(x=>({...x,title_fa:v}))}/><Field label={fa?'توضیحات':'Description'} value={form.description} onChange={v=>setForm(x=>({...x,description:v}))} area/><Field label={fa?'توضیحات فارسی':'Persian description'} value={form.description_fa} onChange={v=>setForm(x=>({...x,description_fa:v}))} area/><Field label={fa?'لینک تصویر کاور':'Cover image URL'} value={form.cover_url} onChange={v=>setForm(x=>({...x,cover_url:v}))}/><Field label={fa?'ترتیب نمایش (عدد کمتر بالاتر)':'Display order (lower number first)'} value={String(form.sort_order||0)} onChange={v=>setForm(x=>({...x,sort_order:v}))}/><div className="collection-item-picker"><label>{fa?'افزودن محتوا':'Add content'}<select value={selectedItem} onChange={e=>setSelectedItem(e.target.value)}><option value="">{fa?'انتخاب آهنگ یا آیدی':'Choose a track or audio ID'}</option>{all.map(x=><option key={`${x.type}:${x.item.id}`} value={`${x.type}:${x.item.id}`}>{x.item.title||x.item.game_name||x.item.code} · {x.type}</option>)}</select></label><button type="button" className="outline-button" onClick={addItem} disabled={!selectedItem}><Plus size={14}/>{fa?'افزودن':'Add'}</button></div><div className="selected-collection-items">{form.items.map(entry=><div key={`${entry.type}:${entry.id}`}><span>{titleOf(entry)}</span><button type="button" className="tiny-icon danger" onClick={()=>setForm(x=>({...x,items:x.items.filter(y=>!(y.type===entry.type&&String(y.id)===String(entry.id)))}))}><X size={13}/></button></div>)}</div><ToggleField label={fa?'منتخب صفحه اصلی':'Featured'} value={form.featured} onChange={v=>setForm(x=>({...x,featured:v}))}/><ToggleField label={fa?'نمایش در سایت':'Published'} value={form.published!==false} onChange={v=>setForm(x=>({...x,published:v}))}/><button className="primary-button full-button">{fa?'ذخیره مجموعه':'Save collection'}</button></form><div className="owner-record-list collection-admin-list">{[...(data.zayzo_collections||[])].sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)).map(item=><div className="owner-record" key={item.id}><div className="owner-record-thumb">{item.cover_url?<img src={item.cover_url} alt=""/>:<Layers/>}</div><div className="owner-record-copy"><b>{item.title}</b><small>{(item.items||[]).length} {fa?'مورد':'items'} · {item.slug}</small></div><span className={`published-pill ${item.published===false?'unpublished':''}`}>{item.published===false?tDraft(fa):tLive(fa)}</span><button className="tiny-icon" onClick={()=>start(item)}><Settings2 size={15}/></button><button className="tiny-icon danger" onClick={()=>remove('zayzo_collections',item.id)}><Trash2 size={15}/></button></div>)}{!(data.zayzo_collections||[]).length&&<div className="owner-no-records">{fa?'هنوز مجموعه‌ای نساختی.':'No curated collections yet.'}</div>}</div></div></div>;
}
function tDraft(fa){return fa?'پیش‌نویس':'Draft';} function tLive(fa){return fa?'منتشرشده':'Published';}

function OwnerRequestSettings({ lang, settings, saveSetting, notify }) {
  const fa=lang==='fa'; const [form,setForm]=useState({...settings}); useEffect(()=>setForm({...settings}),[settings]);
  const submit=async(e)=>{e.preventDefault();try{await saveSetting('request_settings',form);}catch(error){notify(error.message);}};
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">REQUEST DESTINATION</span><h2>{fa?'تنظیمات درخواست آهنگ':'Song request settings'}</h2><p>{fa?'فرم درخواست در سایت نمایش داده می‌شود و کاربر را به راه ارتباطی انتخابی تو می‌برد.':'The request form stays on your website and sends visitors to your chosen contact.'}</p></div></div><form className="owner-editor panel-surface owner-request-settings" onSubmit={submit}><ToggleField label={fa?'فعال بودن فرم درخواست':'Enable song requests'} value={form.enabled!==false} onChange={v=>setForm(x=>({...x,enabled:v}))}/><Field label={fa?'نام راه ارتباطی':'Contact label'} value={form.contact_label} onChange={v=>setForm(x=>({...x,contact_label:v}))}/><Field label={fa?'لینک تماس':'Contact link'} value={form.contact_url} onChange={v=>setForm(x=>({...x,contact_url:v}))} required/><Field label={fa?'پیام خوش‌آمد فارسی (اختیاری)':'Persian intro (optional)'} value={form.greeting_fa} onChange={v=>setForm(x=>({...x,greeting_fa:v}))}/><Field label={fa?'پیام خوش‌آمد انگلیسی (اختیاری)':'English intro (optional)'} value={form.greeting_en} onChange={v=>setForm(x=>({...x,greeting_en:v}))}/><button className="primary-button">{fa?'ذخیره تنظیمات':'Save settings'}</button></form></div>;
}

function OwnerAppearanceManager({ lang, settings, saveSetting, notify }) {
  const fa = lang === 'fa';
  const [form, setForm] = useState({ default_theme: 'ice', default_motion: 'medium', ...settings });
  useEffect(() => setForm({ default_theme: 'ice', default_motion: 'medium', ...settings }), [settings]);
  const submit = async (event) => { event.preventDefault(); try { await saveSetting('appearance_settings', form); } catch (error) { notify(error.message || 'Could not save appearance settings.'); } };
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">GLOBAL APPEARANCE</span><h2>{fa ? 'تنظیم ظاهر پیش‌فرض' : 'Default appearance'}</h2><p>{fa ? 'این‌ها ظاهر اولیه بازدیدکننده‌های جدید هستند؛ هر کاربر می‌تواند انتخاب خودش را تغییر دهد.' : 'These are the starting preferences for new visitors. Everyone can still choose their own theme and motion level.'}</p></div><Palette size={26}/></div><form className="owner-editor panel-surface owner-appearance-settings" onSubmit={submit}><label className="owner-field">{fa ? 'تم پیش‌فرض' : 'Default theme'}<select value={form.default_theme} onChange={event => setForm(value => ({ ...value, default_theme: event.target.value }))}><option value="glass">Glass</option><option value="dark">Dark</option><option value="ice">Ice</option><option value="obsidian">Obsidian</option><option value="amethyst">Amethyst</option><option value="aurora">Aurora</option><option value="ember">Ember</option><option value="paper">Paper</option></select></label><label className="owner-field">{fa ? 'انیمیشن پیش‌فرض' : 'Default motion'}<select value={form.default_motion} onChange={event => setForm(value => ({ ...value, default_motion: event.target.value }))}><option value="low">{fa ? 'ضعیف' : 'Low'}</option><option value="medium">{fa ? 'متوسط' : 'Medium'}</option><option value="high">{fa ? 'قوی' : 'High'}</option></select></label><button className="primary-button" type="submit">{fa ? 'ذخیره تنظیمات' : 'Save defaults'} <ArrowRight size={15}/></button></form></div>;
}

function OwnerStudio({ t, lang, data, vipData, setVipData, activityLog, saveSetting, ownerSearch, setOwnerSearch, section, setSection, editing, setEditing, editorType, setEditorType, save, remove, bulkUpdate, versions, restoreVersion, updateSuggestion, reviewCommunityIssue, reviewPurchase, updateMembership, refresh, notify, githubRepo, exportContent, exportVip, setRepository, addAudit }) {
  const fa = lang === 'fa';
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [recordSort, setRecordSort] = useState(() => localStorage.getItem('zayzo-owner-record-sort') || 'newest');
  const [selectedRecordIds, setSelectedRecordIds] = useState([]);
  useEffect(() => { localStorage.setItem('zayzo-owner-record-sort', recordSort); }, [recordSort]);
  useEffect(() => { setForm(editing ? { ...editing } : { published: true, featured: false, status: 'active', download_enabled: true, active: true, vip_required: false, kind: 'audio' }); }, [editing, editorType]);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const startNew = (type) => { setEditorType(type); setEditing({ __new: true }); };
  const beginEdit = (type, row) => { setEditorType(type); setEditing(row); };
  const applyBulk = (patch) => { if (!selectedRecordIds.length) return; bulkUpdate(editorType, selectedRecordIds, patch); setSelectedRecordIds([]); };
  useEffect(() => { setSelectedRecordIds([]); }, [editorType, ownerSearch]);
  const saveForm = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      const payload = { ...form }; delete payload.__new;
      if (editorType === 'games') { payload.slug = makeSlug(payload.slug || payload.title || 'game'); if (!payload.title?.trim()) throw new Error('Game title is required.'); }
      if (editorType === 'codes') { if (!payload.code?.trim()) throw new Error('Roblox audio ID is required.'); payload.kind = 'audio'; payload.category = 'audio'; }
      if (editorType === 'tracks' && !payload.title?.trim()) throw new Error('Track title is required.');
      delete payload.private_audio_path; delete payload.private_download_path;
      await save(editorType, payload);
    } catch (error) { notify(error.message); }
    finally { setBusy(false); }
  };
  const upload = async (event, field, folder) => {
    const file = event.target.files?.[0]; if (!file) return;
    if (folder === 'audio') { notify(fa ? 'فایل صوتی را در public/audio مخزن بگذار و مسیر نسبی آن را وارد کن.' : 'Put audio files in public/audio in your repository and enter their relative path.'); return; }
    try { const image = await imageFileToDataUrl(file); set(field, image); notify(fa ? 'تصویر فشرده و به پیش‌نویس محلی اضافه شد.' : 'Compressed image added to the local draft.'); }
    catch (error) { notify(error.message); }
  };
  const sourceRecords = editorType === 'games' ? data.games : editorType === 'codes' ? data.codes.filter((item) => item.kind === 'audio' || item.category === 'audio') : data.tracks;
  const allRecords = sourceRecords.filter((row) => !ownerSearch || `${row.title || ''} ${row.game_name || ''} ${row.code || ''} ${row.artist || ''} ${row.genre || ''} ${row.description || ''} ${row.id || ''}`.toLowerCase().includes(ownerSearch.toLowerCase())).sort((a,b) => {
    if (recordSort === 'title') return String(a.title || a.game_name || a.code || '').localeCompare(String(b.title || b.game_name || b.code || ''));
    const dateA = Date.parse(a.created_at || ''); const dateB = Date.parse(b.created_at || '');
    const missingA = !Number.isFinite(dateA); const missingB = !Number.isFinite(dateB);
    if (missingA !== missingB) return missingA ? 1 : -1;
    if (missingA && missingB) return 0;
    return recordSort === 'oldest' ? dateA - dateB : dateB - dateA;
  });
  const sectionNav = [
    ['dashboard', LayoutDashboard, fa ? 'نمای کلی' : 'Overview'],
    ['content', Sparkles, fa ? 'محتوا' : 'Content'],
    ['collections', Layers, fa ? 'مجموعه‌های منتخب' : 'Collections'],
    ['requests', SendHorizontal, fa ? 'درخواست آهنگ' : 'Song requests'],
    ['appearance', Palette, fa ? 'ظاهر سایت' : 'Appearance'],
    ['news', Newspaper, fa ? 'استودیو اخبار' : 'Newsroom'],
    ['announcements', Bell, fa ? 'اعلان سایت' : 'Announcements'],
    ['shop', Star, fa ? 'پلن‌های فروشگاه' : 'Shop plans'],
    ['orders', Clipboard, fa ? 'سفارش‌ها' : 'Orders'],
    ['vip', Crown, fa ? 'مدیریت VIP' : 'VIP management'],
    ['activity', Activity, fa ? 'گزارش رویدادها' : 'Activity log'],
    ['socials', Globe2, fa ? 'شبکه‌های اجتماعی' : 'Social links'],
    ['suggestions', MessageSquarePlus, fa ? 'پیشنهادها' : 'Community'],
    ['seo', SearchCheck, fa ? 'مدیریت SEO' : 'SEO Manager'],
    ['health', Wrench, fa ? 'سلامت فایل‌ها' : 'Media & Site Health'],
    ['versions', FileClock, fa ? 'تاریخچه نسخه‌ها' : 'Version history'],
    ['publishing', Github, fa ? 'انتشار در GitHub' : 'GitHub publishing']
  ];
  return <section className="owner-studio">
    <div className="owner-heading"><div><span className="eyebrow"><Crown size={12}/> ZAYZO CONTROL CENTER</span><h1>{t.ownerDesk}</h1><p>{fa ? 'مرکز کنترل محتوا، کاربران، سفارش‌ها و انتشار سایت.' : 'Control content, memberships, orders and publishing from one place.'}</p></div><div className="owner-heading-actions"><label className="owner-search"><Search size={16}/><input value={ownerSearch} onChange={(e) => setOwnerSearch(e.target.value)} placeholder={fa ? 'جستجو در پنل مالک...' : 'Search owner panel...'}/><kbd>⌘ K</kbd></label><button className="outline-button" onClick={refresh}><RefreshCw size={15}/> {fa ? 'بارگذاری دوباره' : 'Reload'}</button></div></div>
    <div className="owner-layout"><aside className="owner-sidebar"><div className="owner-profile"><div className="owner-avatar"><Crown size={19}/></div><div><b>{fa ? 'فضای مالک' : 'OWNER WORKSPACE'}</b><small>{fa ? 'مدیریت محلی با GitHub' : 'Local control · GitHub publishing'}</small></div><span className="live-dot"/></div>{sectionNav.map(([id, Icon, label]) => <button key={id} className={`owner-side-link ${section === id ? 'active' : ''}`} onClick={() => { setSection(id); setEditing(null); }}><Icon size={16}/>{label}<ChevronRight size={14}/></button>)}<div className="owner-sidebar-bottom"><Github size={15}/><span>GitHub-only · no external backend</span></div></aside>
      <div className="owner-main">
        {section === 'dashboard' && <><div className="owner-welcome"><div><span className="eyebrow">{fa ? 'نمای کلی' : 'OVERVIEW'}</span><h2>{fa ? 'خوش اومدی، مدیر.' : 'Welcome to the studio.'}</h2><p>{fa ? 'همه بخش‌های سایت را از اینجا کنترل کن.' : 'Manage every part of the site from this workspace.'}</p></div><div className="owner-welcome-mark">Z<span>.</span></div></div><div className="owner-stat-grid"><OwnerMetric icon={<Gamepad2/>} value={data.games.length} label={fa ? 'بازی‌ها' : 'Games'}/><OwnerMetric icon={<AudioLines/>} value={(data.codes || []).filter(x=>x.kind==='audio'||x.category==='audio').length} label={fa ? 'آیدی موزیک' : 'Audio IDs'}/><OwnerMetric icon={<Music2/>} value={data.tracks.length} label={fa ? 'آهنگ‌ها' : 'Tracks'}/><OwnerMetric icon={<Crown/>} value={(vipData.memberships || []).filter(x=>x.status==='active' && (!x.expires_at || new Date(x.expires_at)>new Date())).length} label={fa ? 'اعضای VIP' : 'Active VIP'}/></div><div className="github-callout"><Github/><div><b>{fa ? 'انتشار محتوای سایت' : 'Publish site content'}</b><p>{fa ? 'تغییرها را از بخش انتشار، مستقیم به مخزن سایت بفرست.' : 'Send your changes to the site repository from Publishing.'}</p></div><button className="primary-button" onClick={exportContent}>site.json <ArrowDownToLine size={15}/></button><button className="outline-button" onClick={exportVip}>vip.json <ArrowDownToLine size={15}/></button></div><div className="owner-quick-grid"><button onClick={() => { setSection('content'); startNew('games'); }}><Plus/><b>{fa ? 'افزودن بازی' : 'Add game'}</b><small>{fa ? 'ساخت صفحه معرفی' : 'Create a game page'}</small></button><button onClick={() => { setSection('content'); startNew('codes'); }}><AudioLines/><b>{fa ? 'افزودن آیدی موزیک' : 'Add audio ID'}</b><small>{fa ? 'ثبت شناسه صوتی روبلاکس' : 'Add Roblox audio ID'}</small></button><button onClick={() => { setSection('content'); startNew('tracks'); }}><Music2/><b>{fa ? 'افزودن موزیک' : 'Add a track'}</b><small>{fa ? 'اطلاعات و کاور آهنگ' : 'Track details and artwork'}</small></button><button onClick={() => setSection('orders')}><Clipboard/><b>{fa ? 'بررسی سفارش‌ها' : 'Review orders'}</b><small>{fa ? 'تأیید یا رد درخواست VIP' : 'Approve or reject VIP orders'}</small></button></div><div className="owner-recent"><div className="owner-subheading"><h3>{fa ? 'آخرین تغییرها' : 'Recent content'}</h3><button onClick={() => setSection('content')}>{fa ? 'مدیریت محتوا' : 'Manage content'} <ArrowRight size={14}/></button></div>{[...data.news.map(x=>({...x,_kind:'News'})), ...data.games.map(x=>({...x,_kind:'Game'})), ...(data.codes||[]).filter(x=>x.kind==='audio'||x.category==='audio').map(x=>({...x,_kind:'Audio ID'})), ...data.tracks.map(x=>({...x,_kind:'Track'}))].slice(0,7).map((item) => <div className="owner-recent-row" key={`${item._kind}-${item.id}`}><span className="owner-recent-icon">{item._kind==='News'?<Newspaper/>:item._kind==='Game'?<Gamepad2/>:item._kind==='Audio ID'?<AudioLines/>:<Music2/>}</span><b>{item.title || item.game_name || item.code}</b><small>{item._kind}</small><span className={`published-pill ${item.published === false ? 'unpublished' : ''}`}>{item.published === false ? t.draft : t.publish}</span></div>)}</div></>}
        {section === 'content' && <div className="owner-content-section"><div className="owner-subheading"><div><span className="eyebrow">{fa ? 'مدیریت محتوا' : 'CONTENT MANAGEMENT'}</span><h2>{t.content}</h2></div><button className="primary-button small-primary" onClick={() => startNew(editorType)}><Plus size={15}/>{t.add}</button></div><div className="owner-tabs">{[['games',t.typeGame],['codes',t.typeAudio],['tracks',t.typeTrack]].map(([type,label]) => <button key={type} className={editorType===type?'active':''} onClick={()=>{setEditorType(type);setEditing(null);}}>{label} <span>{type==='codes'?(data.codes||[]).filter(x=>x.kind==='audio'||x.category==='audio').length:data[type].length}</span></button>)}</div><div className="owner-manager-grid"><div className="owner-record-list"><div className="owner-sort-row"><label>{fa ? 'مرتب‌سازی' : 'Sort'}<select value={recordSort} onChange={e=>setRecordSort(e.target.value)}><option value="newest">{fa ? 'جدیدترین انتشار' : 'Newest uploaded'}</option><option value="oldest">{fa ? 'قدیمی‌ترین انتشار' : 'Oldest uploaded'}</option><option value="title">{fa ? 'نام (الفبایی)' : 'Name (A–Z)'}</option></select></label><button type="button" className="text-button" onClick={() => setSelectedRecordIds(allRecords.map(row=>String(row.id)))}>{fa?'انتخاب همه':'Select all'}</button><button type="button" className="text-button" onClick={() => setSelectedRecordIds([])}>{fa?'لغو انتخاب':'Clear'}</button></div>{selectedRecordIds.length>0 && <div className="bulk-editor-bar"><b>{selectedRecordIds.length} {fa?'مورد انتخاب شد':'selected'}</b><button type="button" className="outline-button" onClick={()=>applyBulk({published:true})}>{fa?'انتشار':'Publish'}</button><button type="button" className="outline-button" onClick={()=>applyBulk({published:false})}>{fa?'پیش‌نویس':'Unpublish'}</button><button type="button" className="outline-button" onClick={()=>applyBulk({featured:true})}>{fa?'ویژه':'Feature'}</button><button type="button" className="outline-button" onClick={()=>applyBulk({featured:false})}>{fa?'حذف ویژه':'Unfeature'}</button></div>}{allRecords.length ? allRecords.map(row=><div className={`owner-record ${selectedRecordIds.includes(String(row.id))?'is-selected':''}`} key={row.id}><label className="owner-record-select"><input type="checkbox" checked={selectedRecordIds.includes(String(row.id))} onChange={(e)=>setSelectedRecordIds(current=>e.target.checked?[...current,String(row.id)]:current.filter(id=>id!==String(row.id)))}/></label><div className="owner-record-thumb">{row.image_url||row.cover_url?<img src={row.image_url||row.cover_url} alt=""/>:editorType==='games'?<Gamepad2/>:editorType==='codes'?<AudioLines/>:<Music2/>}</div><div className="owner-record-copy"><b>{row.title||row.game_name||row.code}</b><small>{row.genre||row.reward||row.artist||row.category||''}</small></div><span className={`published-pill ${row.published===false?'unpublished':''}`}>{row.published===false?t.draft:t.publish}</span><button className="tiny-icon" onClick={()=>beginEdit(editorType,row)}><Settings2 size={15}/></button><button className="tiny-icon danger" onClick={()=>remove(editorType,row.id)}><Trash2 size={15}/></button></div>):<div className="owner-no-records">{fa?'نتیجه‌ای برای این جستجو پیدا نشد.':'No matching records.'}</div>}</div><form className="owner-editor panel-surface" onSubmit={saveForm}><div className="editor-title"><div><span className="eyebrow">{editing?.id? (fa?'ویرایش':'EDIT'):(fa?'مورد جدید':'NEW ITEM')}</span><h3>{editing?.id?t.edit:t.addRecord}</h3></div>{editing && <button type="button" className="tiny-icon" onClick={()=>setEditing(null)}><X size={16}/></button>}</div><div className="owner-preview-mini"><span className="eyebrow">{fa?'پیش‌نمایش زنده':'LIVE PREVIEW'}</span><b>{(lang==='fa' && form.title_fa) || form.title || form.game_name || form.code || form.reward || 'Untitled'}</b><small>{form.artist || form.genre || form.reward || (editorType==='tracks'?'Zayzo Music':'')}</small><p>{form.description || form.description_fa || (fa?'توضیحات در این قسمت نمایش داده می‌شود.':'Your public description will appear here.')}</p></div>
          {editorType==='games' && <><Field label={t.gameName} value={form.title} onChange={v=>set('title',v)} required/><Field label="Persian title" value={form.title_fa} onChange={v=>set('title_fa',v)}/><Field label="Slug" value={form.slug} onChange={v=>set('slug',v)}/><Field label={t.genre} value={form.genre} onChange={v=>set('genre',v)}/><Field label={t.description} value={form.description} onChange={v=>set('description',v)} area/><Field label="Persian description" value={form.description_fa} onChange={v=>set('description_fa',v)} area/><Field label={t.image} value={form.image_url?.startsWith('data:')?'':form.image_url} onChange={v=>set('image_url',v)}/><UploadField label={t.uploadImage} onChange={e=>upload(e,'image_url','image')}/><Field label="Roblox game URL" value={form.game_url} onChange={v=>set('game_url',v)}/><ToggleField label={t.featuredToggle} value={form.featured} onChange={v=>set('featured',v)}/><ToggleField label={fa?'نمایش در ترند':'Show in Trending'} value={form.trending} onChange={v=>set('trending',v)}/></>}
          {editorType==='codes' && <><Field label={fa?'نام بازی یا تجربه':'Game / experience name'} value={form.game_name} onChange={v=>set('game_name',v)} required/><Field label={fa?'آیدی موزیک روبلاکس':'Roblox audio ID'} value={form.code} onChange={v=>set('code',v)} required/><Field label={fa?'توضیح یا نام آهنگ':'Track / ID description'} value={form.reward} onChange={v=>set('reward',v)}/><SelectField label={t.status} value={form.status||'active'} onChange={v=>set('status',v)} options={['active','expired']}/><ToggleField label={fa?'تأییدشده توسط زایزو':'Zayzo Verified'} value={Boolean(form.verified_at)} onChange={v=>set('verified_at',v?(form.verified_at || new Date().toISOString()):null)}/><ToggleField label={fa?'ترند':'Trending'} value={form.trending} onChange={v=>set('trending',v)}/><ToggleField label={fa?'منتخب صفحه اصلی':'Featured on home'} value={form.featured} onChange={v=>set('featured',v)}/><ToggleField label={fa?'نمایش در سایت':'Published'} value={form.published !== false} onChange={v=>set('published',v)}/><ToggleField label={fa?'فقط برای کاربران VIP':'VIP members only'} value={form.vip_required} onChange={v=>set('vip_required',v)}/></>}
          {editorType==='tracks' && <><Field label={t.songTitle} value={form.title} onChange={v=>set('title',v)} required/><Field label="Persian title" value={form.title_fa} onChange={v=>set('title_fa',v)}/><Field label={t.artistName} value={form.artist} onChange={v=>set('artist',v)}/><Field label={t.genre} value={form.genre} onChange={v=>set('genre',v)}/><Field label={t.songDescription} value={form.description} onChange={v=>set('description',v)} area/><Field label="Cover image URL" value={form.cover_url?.startsWith('data:')?'':form.cover_url} onChange={v=>set('cover_url',v)}/><UploadField label={t.uploadImage} onChange={e=>upload(e,'cover_url','image')}/><Field label="Audio path (for example audio/song.mp3)" value={form.audio_url} onChange={v=>set('audio_url',v)}/><p className="github-audio-note">{fa?'فایل صوتی را در public/audio مخزن قرار بده. فایل‌های GitHub Pages عمومی هستند.':'Put audio files in public/audio in your repository. GitHub Pages files are public.'}</p><Field label={t.lyrics} value={form.lyric_text} onChange={v=>set('lyric_text',v)} area/><ToggleField label={fa?'ترند':'Trending'} value={form.trending} onChange={v=>set('trending',v)}/><ToggleField label={fa?'منتخب صفحه اصلی':'Featured on home'} value={form.featured} onChange={v=>set('featured',v)}/><ToggleField label={fa?'نمایش در سایت':'Published'} value={form.published !== false} onChange={v=>set('published',v)}/><ToggleField label={t.downloadToggle} value={form.download_enabled} onChange={v=>set('download_enabled',v)}/><ToggleField label={fa?'فقط برای کاربران VIP':'VIP members only'} value={form.vip_required} onChange={v=>set('vip_required',v)}/></>}
          {editorType==='games' && <ToggleField label={fa?'فقط برای کاربران VIP':'VIP members only'} value={form.vip_required} onChange={v=>set('vip_required',v)}/>}
          <div className="editor-divider"/><details className="owner-seo-inline"><summary>{fa?'تنظیمات SEO این صفحه':'Page SEO settings'}</summary><Field label="SEO title" value={form.seo_title} onChange={v=>set('seo_title',v)}/><Field label="SEO description" value={form.seo_description} onChange={v=>set('seo_description',v)} area/><Field label="Social image URL" value={form.seo_image} onChange={v=>set('seo_image',v)}/><ToggleField label={fa?'عدم ایندکس این صفحه':'Noindex this page'} value={form.seo_noindex} onChange={v=>set('seo_noindex',v)}/></details><ToggleField label={t.publish} value={form.published!==false} onChange={v=>set('published',v)}/><div className="editor-actions"><button className="primary-button full-button" type="submit" disabled={busy}>{busy?(fa?'در حال ذخیره…':'Saving…'):t.save}</button><button type="button" className="text-button" onClick={()=>setEditing(null)}>{t.cancel}</button></div><p className="editor-help">{fa?'تغییرات در پیش‌نویس همین مرورگر ذخیره می‌شوند؛ از بخش انتشار خروجی JSON بگیر و در GitHub جایگزین کن.':'Changes stay in this browser draft. Export the JSON files and replace them in GitHub to publish.'}</p></form></div></div>}
        {section === 'news' && <NewsManager lang={lang} data={data} save={save} remove={remove} notify={notify} ownerSearch={ownerSearch}/>}
        {section === 'announcements' && <AnnouncementManager t={t} lang={lang} data={data} save={save} remove={remove} notify={notify} ownerSearch={ownerSearch}/>}
        {section === 'shop' && <OwnerShopManager t={t} lang={lang} data={data} save={save} remove={remove} notify={notify} ownerSearch={ownerSearch}/>}
        {section === 'orders' && <OwnerPurchaseManager lang={lang} repo={githubRepo} vipData={vipData} reviewPurchase={reviewPurchase} ownerSearch={ownerSearch}/>}
        {section === 'vip' && <OwnerVipManager lang={lang} vipData={vipData} setVipData={setVipData} updateMembership={updateMembership} ownerSearch={ownerSearch} notify={notify} addAudit={addAudit}/>}
        {section === 'activity' && <OwnerActivityManager lang={lang} items={activityLog} ownerSearch={ownerSearch}/>}
        {section === 'socials' && <OwnerSocialManager t={t} lang={lang} data={data} save={save} remove={remove} notify={notify} ownerSearch={ownerSearch}/>}
        {section === 'suggestions' && <OwnerSuggestionManager lang={lang} repo={githubRepo} ownerSearch={ownerSearch} reviewIssue={reviewCommunityIssue}/>}
        {section === 'collections' && <OwnerCollectionManager lang={lang} data={data} save={save} remove={remove} notify={notify}/>}
        {section === 'requests' && <OwnerRequestSettings lang={lang} settings={data.request_settings || emptyData.request_settings} saveSetting={saveSetting} notify={notify}/>}
        {section === 'appearance' && <OwnerAppearanceManager lang={lang} settings={data.appearance_settings || emptyData.appearance_settings} saveSetting={saveSetting} notify={notify}/>}
        {section === 'seo' && <OwnerSeoManager lang={lang} data={data} saveSetting={saveSetting} save={save} ownerSearch={ownerSearch}/>}
        {section === 'health' && <OwnerMediaInspector lang={lang} data={data}/>}
        {section === 'versions' && <VersionHistoryManager lang={lang} versions={versions} restore={restoreVersion} ownerSearch={ownerSearch}/>}
        {section === 'publishing' && <GitHubPublishingPanel lang={lang} repo={githubRepo} setRepository={setRepository} exportContent={exportContent} exportVip={exportVip}/>}
      </div></div>
  </section>;
}

function OwnerSeoManager({ lang, data, saveSetting, save, ownerSearch }) {
  const fa = lang === 'fa';
  const defaults = { ...emptyData.seo_settings, ...(data.seo_settings || {}) };
  const [form, setForm] = useState(defaults);
  const [target, setTarget] = useState('tracks');
  const [activeId, setActiveId] = useState('');
  const [recordForm, setRecordForm] = useState({});
  useEffect(() => setForm({ ...emptyData.seo_settings, ...(data.seo_settings || {}) }), [data.seo_settings]);
  const collections = [
    ['games', data.games || []], ['codes', (data.codes || []).filter((item) => item.kind === 'audio' || item.category === 'audio')],
    ['tracks', data.tracks || []], ['news', data.news || []], ['zayzo_collections', data.zayzo_collections || []]
  ];
  const records = collections.find(([key]) => key === target)?.[1] || [];
  const visible = records.filter((item) => !ownerSearch || `${item.title || ''} ${item.game_name || ''} ${item.code || ''} ${item.artist || ''} ${item.seo_title || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  const active = visible.find((item) => String(item.id) === String(activeId)) || visible[0] || null;
  useEffect(() => { setRecordForm(active ? { ...active } : {}); }, [target, active?.id]);
  const withDescription = collections.reduce((sum, [, items]) => sum + items.filter((item) => String(item.seo_description || item.description || item.excerpt || item.reward || '').trim().length >= 40).length, 0);
  const total = collections.reduce((sum, [, items]) => sum + items.length, 0);
  const submitGlobal = async (event) => { event.preventDefault(); await saveSetting('seo_settings', form); };
  const submitRecord = async (event) => {
    event.preventDefault();
    if (!active) return;
    await save(target, { ...active, ...recordForm, seo_title: String(recordForm.seo_title || '').slice(0, 100), seo_description: String(recordForm.seo_description || '').slice(0, 200), seo_image: String(recordForm.seo_image || '').slice(0, 500), seo_noindex: Boolean(recordForm.seo_noindex) });
  };
  return <div className="owner-module owner-seo-manager"><div className="owner-subheading"><div><span className="eyebrow">SEARCH VISIBILITY</span><h2>{fa ? 'مرکز کنترل SEO' : 'SEO Control Center'}</h2><p>{fa ? 'تنظیمات سراسری و اطلاعات جست‌وجوی صفحات را مدیریت کن.' : 'Manage global search metadata and per-page search snippets.'}</p></div><span className="feed-count">{withDescription}/{total} {fa?'توضیحات مناسب':'descriptions'}</span></div>
    <div className="owner-inline-note"><SearchCheck size={16}/><span>{fa ? 'SEO فنی، صفحات قابل‌خزش، داده ساختاریافته و Sitemap از قبل در مرحله Build تولید می‌شوند. این بخش محتوای هر صفحه را کنترل می‌کند؛ رتبه گوگل قابل تضمین نیست.' : 'Technical SEO, crawlable pages, structured data and sitemap are already generated at build time. This panel controls the content metadata; Google rankings cannot be guaranteed.'}</span></div>
    <form className="owner-editor panel-surface owner-seo-global" onSubmit={submitGlobal}><div className="editor-title"><h3>{fa?'پیش‌فرض‌های کل سایت':'Global SEO defaults'}</h3></div><Field label="Site title" value={form.site_title} onChange={(value)=>setForm(current=>({...current,site_title:value}))}/><Field label="Site description" value={form.site_description} onChange={(value)=>setForm(current=>({...current,site_description:value}))} area/><Field label="Keywords (comma separated)" value={form.site_keywords} onChange={(value)=>setForm(current=>({...current,site_keywords:value}))}/><Field label="Default social image URL" value={form.default_social_image} onChange={(value)=>setForm(current=>({...current,default_social_image:value}))}/><ToggleField label={fa?'اجازه ایندکس‌شدن سایت':'Allow search indexing'} value={form.allow_indexing !== false} onChange={(value)=>setForm(current=>({...current,allow_indexing:value}))}/><button className="primary-button">{fa?'ذخیره تنظیمات SEO':'Save SEO defaults'}</button></form>
    <div className="owner-seo-records"><div className="owner-subheading"><h3>{fa?'SEO صفحات':'Page metadata'}</h3><select value={target} onChange={(e)=>{setTarget(e.target.value);setActiveId('');}}>{collections.map(([key])=><option key={key} value={key}>{key}</option>)}</select></div><div className="owner-seo-layout"><div className="owner-seo-list">{visible.map((item)=><button type="button" className={`owner-seo-item ${active?.id===item.id?'active':''}`} key={item.id} onClick={()=>setActiveId(item.id)}><b>{item.title || item.game_name || item.code}</b><small>{item.seo_title ? 'Custom title' : 'Default title'} · {item.seo_description ? 'Custom description' : 'Fallback description'}</small></button>)}{!visible.length && <div className="owner-no-records">{fa?'موردی پیدا نشد.':'No records found.'}</div>}</div>{active && <form className="owner-editor panel-surface" onSubmit={submitRecord}><div className="editor-title"><h3>{active.title || active.game_name || active.code}</h3></div><Field label="SEO title" value={recordForm.seo_title || ''} onChange={(value)=>setRecordForm(current=>({...current,seo_title:value}))}/><Field label="SEO description" value={recordForm.seo_description || ''} onChange={(value)=>setRecordForm(current=>({...current,seo_description:value}))} area/><Field label="Social image URL" value={recordForm.seo_image || ''} onChange={(value)=>setRecordForm(current=>({...current,seo_image:value}))}/><ToggleField label="Noindex" value={Boolean(recordForm.seo_noindex)} onChange={(value)=>setRecordForm(current=>({...current,seo_noindex:value}))}/><button className="primary-button">{fa?'ذخیره تنظیمات صفحه':'Save page SEO'}</button><p className="editor-help">{fa?'تغییرات به پیش‌نویس افزوده می‌شوند؛ سپس از بخش انتشار اعمالشان کن.':'Changes are added to the draft. Publish them when ready.'}</p></form>}</div></div>
  </div>;
}

function OwnerMediaInspector({ lang, data }) {
  const fa = lang === 'fa';
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [checkedAt, setCheckedAt] = useState('');
  const assets = useMemo(() => {
    const items = [];
    const add = (collection, record, field, value) => {
      if (typeof value !== 'string' || !value.trim() || /^(data:|blob:)/i.test(value)) return;
      items.push({ id: `${collection}:${record.id}:${field}`, collection, title: record.title || record.game_name || record.code || record.id, field, value: value.trim() });
    };
    for (const track of data.tracks || []) { add('tracks', track, 'audio_url', track.audio_url); add('tracks', track, 'cover_url', track.cover_url); add('tracks', track, 'seo_image', track.seo_image); }
    for (const game of data.games || []) { add('games', game, 'image_url', game.image_url); add('games', game, 'seo_image', game.seo_image); }
    for (const code of data.codes || []) { add('codes', code, 'image_url', code.image_url); add('codes', code, 'seo_image', code.seo_image); }
    for (const article of data.news || []) { add('news', article, 'image_url', article.image_url); add('news', article, 'seo_image', article.seo_image); }
    for (const collection of data.zayzo_collections || []) { add('zayzo_collections', collection, 'cover_url', collection.cover_url); add('zayzo_collections', collection, 'seo_image', collection.seo_image); }
    for (const offer of data.shop_offers || []) add('shop_offers', offer, 'image_url', offer.image_url);
    for (const social of data.social_links || []) add('social_links', social, 'image_url', social.image_url);
    for (const announcement of data.announcements || []) add('announcements', announcement, 'image_url', announcement.image_url);
    add('seo_settings', { id: 'global', title: fa ? 'تصویر پیش‌فرض اشتراک‌گذاری' : 'Default social image' }, 'default_social_image', data.seo_settings?.default_social_image);
    return items;
  }, [data.tracks, data.games, data.codes, data.news, data.zayzo_collections, data.shop_offers, data.social_links, data.announcements, data.seo_settings, fa]);
  const scan = async () => {
    setBusy(true); setResults([]);
    const output = new Array(assets.length);
    let cursor = 0;
    const worker = async () => {
      while (cursor < assets.length) {
        const index = cursor++;
        const asset = assets[index];
        try {
          const url = new URL(resolveSiteAsset(asset.value), location.href);
          if (url.origin !== location.origin) { output[index] = { ...asset, status: 'external', detail: fa ? 'لینک خارجی؛ از این مرورگر قابل بررسی قطعی نیست.' : 'External URL; not verified by this local checker.' }; continue; }
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 9000);
          try {
            let response = await fetch(url.href, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
            // Some static hosts do not implement HEAD; retry with a one-byte range GET.
            if (response.status === 405 || response.status === 501) {
              response = await fetch(url.href, { method: 'GET', headers: { Range: 'bytes=0-0' }, cache: 'no-store', signal: controller.signal });
            }
            output[index] = { ...asset, status: response.ok || response.status === 206 ? 'ok' : response.status === 404 ? 'missing' : 'unknown', detail: `HTTP ${response.status}` };
          } finally { window.clearTimeout(timeout); }
        } catch (error) {
          output[index] = { ...asset, status: 'unknown', detail: error.name === 'AbortError' ? (fa ? 'پاسخی دریافت نشد.' : 'Request timed out.') : (fa ? 'بررسی ناموفق؛ احتمال مشکل شبکه یا CORS.' : 'Could not verify; possible network or CORS issue.') };
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, assets.length) }, worker));
    setResults(output.filter(Boolean)); setCheckedAt(new Date().toISOString()); setBusy(false);
  };
  const counts = { ok: results.filter((item)=>item.status==='ok').length, missing: results.filter((item)=>item.status==='missing').length, external: results.filter((item)=>item.status==='external').length, unknown: results.filter((item)=>item.status==='unknown').length };
  return <div className="owner-module owner-media-inspector"><div className="owner-subheading"><div><span className="eyebrow">ASSET DIAGNOSTICS</span><h2>{fa?'بررسی سلامت فایل‌ها':'Media & Site Health'}</h2><p>{fa?'مسیر فایل‌های صوتی و تصویری را بدون تغییر در محتوا بررسی کن.':'Check media paths without modifying any content.'}</p></div><button className="primary-button" onClick={scan} disabled={busy || !assets.length}><Wrench size={15}/>{busy?(fa?'در حال بررسی…':'Scanning…'):(fa?'شروع بررسی':'Run scan')}</button></div>
    <div className="owner-stat-grid"><OwnerMetric icon={<Check/>} value={counts.ok} label={fa?'در دسترس':'Available'}/><OwnerMetric icon={<X/>} value={counts.missing} label={fa?'خطای HTTP':'Missing'}/><OwnerMetric icon={<ExternalLink/>} value={counts.external} label={fa?'لینک خارجی':'External'}/><OwnerMetric icon={<CircleHelp/>} value={counts.unknown} label={fa?'نامشخص':'Unknown'}/></div>
    <div className="owner-inline-note">{fa?`${assets.length} منبع ثبت‌شده. فایل‌های data/blob محلی نادیده گرفته می‌شوند. خطای ۴۰۴ به‌عنوان فایل گم‌شده گزارش می‌شود؛ لینک خارجی و خطاهای دسترسی، نامشخص باقی می‌مانند.`:`${assets.length} referenced assets. Embedded data/blob files are skipped. HTTP 404 is reported as missing; external URLs and access errors remain unverified.`}</div>
    {checkedAt && <p className="editor-help">{fa?'آخرین بررسی: ':'Last scan: '}{new Date(checkedAt).toLocaleString(fa?'fa-IR':'en-US')}</p>}
    {results.length>0 && <div className="asset-check-list">{results.map((item)=><div className="asset-check-row" key={item.id}><span className={`asset-status ${item.status}`}/><div><b>{item.title}</b><small>{item.field} · {item.value}</small></div><span>{item.detail}</span></div>)}</div>}
  </div>;
}

function VersionHistoryManager({ lang, versions, restore, ownerSearch }) {
  const fa = lang === 'fa';
  const entries = Object.values(versions || {}).flat().filter((entry)=>!ownerSearch || `${entry.title} ${entry.collection} ${entry.itemId}`.toLowerCase().includes(ownerSearch.toLowerCase())).sort((a,b)=>new Date(b.savedAt)-new Date(a.savedAt));
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">LOCAL REVISION ARCHIVE</span><h2>{fa?'تاریخچه نسخه‌ها':'Version history'}</h2><p>{fa?'نسخه‌های قبلی محتوا در همین مرورگر نگهداری می‌شوند؛ نسخهٔ بازیابی‌شده در پیش‌نویس می‌ماند تا JSON را خروجی بگیری.':'Previous content snapshots are stored in this browser. A restored version stays in the local draft until you export its JSON.'}</p></div><span className="feed-count">{entries.length}</span></div>
    <div className="owner-inline-warning"><Shield size={15}/>{fa?'این تاریخچه محلی است؛ در مرورگر یا دستگاه دیگر در دسترس نیست. اطلاعات تصویری data URL برای جلوگیری از پر شدن حافظه در نسخه‌های قدیمی ذخیره نمی‌شود.':'This archive is local to this browser. Large embedded data-URL images are omitted from snapshots to protect storage space.'}</div>
    {entries.length ? <div className="version-list">{entries.map((entry)=><article className="version-row" key={entry.id}><div><b>{entry.title}</b><small>{entry.collection} · {new Date(entry.savedAt).toLocaleString(fa?'fa-IR':'en-US')}</small></div><button className="outline-button" onClick={()=>restore(entry)}><HistoryIcon size={14}/>{fa?'بازیابی':'Restore'}</button></article>)}</div> : <div className="owner-no-records">{fa?'هنوز نسخه قبلی ثبت نشده است.':'No previous versions have been recorded yet.'}</div>}
  </div>;
}

function GitHubPublishingPanel({ lang, repo, setRepository, exportContent, exportVip }) {
  const fa = lang === 'fa';
  const [repoInput, setRepoInput] = useState(repo || '');
  useEffect(() => setRepoInput(repo || ''), [repo]);
  const siteUploadUrl = repo ? `https://github.com/${repo}/upload/main/Zayzo-Music-v1.4/zayzo-music/public/data` : '';
  return <div className="github-publisher"><div className="owner-subheading"><div><span className="eyebrow">MANUAL GITHUB PUBLISHING</span><h2>{fa?'پشتیبان و انتشار دستی':'Backup & manual publishing'}</h2><p>{fa?'پنل فقط پیش‌نویس محلی می‌سازد؛ انتشار نهایی فقط با حساب خودت در GitHub انجام می‌شود.':'The studio creates local drafts only. Final publishing happens manually through your own GitHub account.'}</p></div><Github size={28}/></div>
    <div className="owner-publish-card"><div className="owner-publish-count"><strong>2</strong><span>{fa?'فایل داده':'JSON files'}</span></div><div className="owner-publish-copy"><b>{fa?'ابتدا پشتیبان بگیر':'Create a backup first'}</b><p>{fa?'هر دو فایل را دانلود کن. رمز یا توکن GitHub در سایت ذخیره یا ارسال نمی‌شود.':'Download both files before publishing. No GitHub password or token is stored or sent by the website.'}</p></div><div className="owner-publish-actions"><button className="outline-button" onClick={exportContent}><ArrowDownToLine size={15}/> site.json</button><button className="outline-button" onClick={exportVip}><ArrowDownToLine size={15}/> vip.json</button></div></div>
    <div className="github-publisher-steps"><article><span>01</span><b>{fa?'اتصال مخزن':'Repository'}</b><p>{fa?'نام مخزن را وارد کن تا لینک مستقیم پوشهٔ داده باز شود.':'Enter the repository name to create a direct link to its public data folder.'}</p><div className="repo-input-row"><input value={repoInput} onChange={e=>setRepoInput(e.target.value)} placeholder="ZayzoD/Zayzo-Music"/><button className="outline-button" onClick={()=>setRepository(repoInput)}>{fa?'ذخیره':'Save'}</button></div></article><article><span>02</span><b>{fa?'جایگزینی فایل‌ها':'Replace the JSON files'}</b><p>{fa?'در پوشهٔ public/data هر دو فایل site.json و vip.json را با خروجی جدید جایگزین کن.':'In public/data, replace both site.json and vip.json with your exported copies.'}</p>{repo && <a className="outline-button" href={siteUploadUrl} target="_blank" rel="noopener noreferrer"><Github size={15}/> {fa?'بازکردن پوشهٔ آپلود GitHub':'Open GitHub upload folder'} <ExternalLink size={14}/></a>}</article><article><span>03</span><b>{fa?'بررسی و Commit':'Review & commit'}</b><p>{fa?'تغییرات را در حساب GitHub خودت بررسی کن و Commit کن؛ GitHub Actions فقط نسخهٔ Commitشده را اعتبارسنجی و منتشر می‌کند.':'Review the changes while signed in to your GitHub account, then commit. GitHub Actions validates and deploys only committed repository content.'}</p></article></div>
    <div className="github-publisher-note"><ShieldCheck size={18}/><p>{fa?'هیچ مسیر انتشار از طریق Issue یا پنل عمومی وجود ندارد. پنل مدیریت در نسخهٔ منتشرشده حذف شده و فقط روی سرور توسعهٔ محلی قابل اجراست.':'There is no owner publishing through GitHub Issues or the public website. Owner Studio is excluded from production and runs only on the local development server.'}</p></div>
  </div>;
}

function ShopPage({ t, lang, data, vipData, isVip, membership, submitPurchase }) {
  const fa = lang === 'fa';
  const offers = (data.shop_offers || []).filter((offer) => offer.active && offer.published && (!offer.deadline || new Date(offer.deadline).getTime() > Date.now())).sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  return <section className="shop-page section-block">
    <div className="section-heading"><div><span className="eyebrow">ZAYZO PREMIUM</span><h2>{t.shopTitle}</h2><p>{fa ? 'پلن را انتخاب کن؛ راه‌های ارتباطی و جزئیات ادامه کار بلافاصله نمایش داده می‌شوند.' : 'Choose a plan to view the contact options and next steps.'}</p></div><span className={`vip-state ${isVip ? 'active' : ''}`}>{isVip ? <><Crown size={15}/> {t.vipBadge}</> : <><ShieldCheck size={15}/> {fa ? 'عضویت عادی' : 'Standard member'}</>}</span></div>
    {isVip && <div className="shop-vip-active"><Crown size={18}/><div><b>{fa ? 'اشتراک VIP تو فعاله' : 'Your VIP membership is active'}</b><small>{fa ? 'تاریخ پایان: ' : 'Expires: '}{membership?.expires_at ? new Date(membership.expires_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US') : (fa ? 'بدون تاریخ پایان' : 'No expiry date')}</small></div></div>}
    {offers.length ? <div className="shop-grid">{offers.map((offer) => { const discounted = Number(offer.price) * (1 - Number(offer.discount_percent || 0) / 100); return <article className="shop-card reveal-card" key={offer.id}>
      <div className="shop-card-top"><span className="shop-crown"><Crown size={20}/></span><span className="shop-duration">{offer.vip_days} {fa ? 'روز VIP' : 'VIP days'}</span></div><h3>{offer.title}</h3><p>{offer.description || ''}</p>
      <div className="shop-price">{Number(offer.discount_percent) > 0 && <small className="old-price">{t.originalPrice}: {Number(offer.price).toLocaleString()} {offer.currency || (fa ? 'تومان' : '')}</small>}<strong>{discounted.toLocaleString()} {offer.currency || (fa ? 'تومان' : '')}</strong><span>{Number(offer.discount_percent) > 0 ? `${offer.discount_percent}% ${t.discount}` : ''}</span></div>
      {offer.fine_print && <small className="shop-fineprint">{offer.fine_print}</small>}{offer.deadline && <small className="shop-deadline">{t.offerDeadline}: {new Date(offer.deadline).toLocaleString(fa ? 'fa-IR' : 'en-US')}</small>}
      {vipData?.settings?.payment_identifier && <div className="shop-payment-reference"><span>{vipData.settings.payment_label || (fa ? 'شناسه پرداخت' : 'Payment identifier')}</span><b>{vipData.settings.payment_identifier}</b></div>}
      {vipData?.settings?.payment_instructions && <p className="shop-payment-help">{vipData.settings.payment_instructions}</p>}
      <button className="primary-button full-button" onClick={() => submitPurchase(offer)}>{fa ? 'ثبت درخواست خرید' : 'Request VIP membership'} <ArrowRight size={15}/></button>
    </article>; })}</div> : <div className="shop-empty"><Crown size={28}/><h3>{t.empty}</h3></div>}
    <div className="shop-process"><ShieldCheck size={18}/><p>{fa ? 'بعد از انتخاب پلن، یک پیام آماده و تمام راه‌های ارتباطی ثبت‌شده نمایش داده می‌شود. درخواستت را از یکی از آن راه‌ها برای مالک بفرست؛ فعال‌سازی فقط بعد از بررسی و تأیید مالک انجام می‌شود.' : 'After choosing a plan, you will see a ready-to-send message and all listed contact options. Send the request to the owner through one of them; membership is activated only after approval.'}</p></div>
  </section>;
}

function VipContactModal({ order, links = [], lang, onClose, notify }) {
  const fa = lang === 'fa';
  const contacts = [...links].filter((link) => String(link.url || '').trim()).sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  const formattedAmount = `${Number(order.amount || 0).toLocaleString(fa ? 'fa-IR' : 'en-US')} ${order.currency || ''}`.trim();
  const message = fa
    ? `سلام، برای خرید VIP پیام می‌دم.
کد درخواست: ${order.orderId}
پلن: ${order.offerTitle}
مدت: ${order.vipDays} روز
مبلغ: ${formattedAmount}
نام کاربری: ${order.username}
شناسه حساب: ${order.accountId}
لطفاً راهنمایی کنید.`
    : `Hi, I would like to request VIP.
Request: ${order.orderId}
Plan: ${order.offerTitle}
Duration: ${order.vipDays} days
Amount: ${formattedAmount}
Username: ${order.username}
Account ID: ${order.accountId}
Please let me know the next steps.`;
  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      notify(fa ? 'پیام آماده کپی شد.' : 'Message copied.');
    } catch {
      notify(fa ? 'کپی خودکار در دسترس نیست؛ متن را انتخاب و کپی کن.' : 'Clipboard is unavailable. Select and copy the message.');
    }
  };
  return <div className="vip-contact-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="vip-contact-modal" role="dialog" aria-modal="true" aria-labelledby="vip-contact-title" dir={fa ? 'rtl' : 'ltr'}>
      <button className="modal-close" onClick={onClose} aria-label={fa ? 'بستن' : 'Close'}><X size={18}/></button>
      <div className="vip-contact-icon"><Crown size={22}/></div>
      <span className="eyebrow">ZAYZO PREMIUM</span>
      <h2 id="vip-contact-title">{fa ? 'درخواستت آماده‌ست' : 'Your request is ready'}</h2>
      <p className="vip-contact-intro">{fa ? 'برای ادامه، پیام زیر را از یکی از راه‌های ارتباطی برای مالک بفرست. همه راه‌های ثبت‌شده در اینجا نمایش داده می‌شوند.' : 'Send the message below to the owner through any of the listed contact options.'}</p>
      <div className="vip-order-summary"><div><small>{fa ? 'کد درخواست' : 'Request code'}</small><b>{order.orderId}</b></div><div><small>{fa ? 'پلن انتخابی' : 'Selected plan'}</small><b>{order.offerTitle}</b></div><div><small>{fa ? 'مبلغ' : 'Amount'}</small><b>{formattedAmount || '—'}</b></div></div>
      <div className="vip-contact-message"><div className="vip-contact-message-head"><b>{fa ? 'پیام آماده ارسال' : 'Ready-to-send message'}</b><button className="outline-button" type="button" onClick={copyMessage}><Copy size={14}/>{fa ? 'کپی پیام' : 'Copy message'}</button></div><pre>{message}</pre></div>
      <div className="vip-contact-channels"><div className="vip-contact-channels-title"><b>{fa ? 'راه‌های ارتباطی' : 'Contact options'}</b><span>{contacts.length}</span></div>
        {contacts.length ? <div className="vip-contact-list">{contacts.map((link) => <a className="vip-contact-card" href={link.url} key={link.id || `${link.platform}-${link.url}`} target="_blank" rel="noopener noreferrer"><span className="vip-contact-logo">{link.image_url ? <img src={resolveSiteAsset(link.image_url)} alt=""/> : <Globe2 size={21}/>}</span><span className="vip-contact-copy"><b>{link.label || link.platform || (fa ? 'راه ارتباطی' : 'Contact')}</b><small>{link.platform || ''}</small>{link.description && <span>{link.description}</span>}</span><ExternalLink size={16}/></a>)}</div> : <div className="vip-contact-empty">{fa ? 'هنوز راه ارتباطی ثبت نشده است. بعداً دوباره بررسی کن.' : 'No contact options have been added yet. Please check again later.'}</div>}
      </div>
      <div className="vip-contact-account"><span>{fa ? 'شناسه حساب تو' : 'Your account ID'}</span><code>{order.accountId}</code><button className="tiny-icon" type="button" onClick={async () => { try { await navigator.clipboard.writeText(order.accountId); notify(fa ? 'شناسه حساب کپی شد.' : 'Account ID copied.'); } catch { notify(fa ? 'کپی در دسترس نیست.' : 'Clipboard is unavailable.'); } }} aria-label={fa ? 'کپی شناسه' : 'Copy account ID'}><Copy size={14}/></button></div>
      <p className="vip-contact-note">{fa ? 'این مرحله فقط درخواست را برای هماهنگی آماده می‌کند. تا وقتی مالک پرداخت و حساب را بررسی نکند، VIP فعال نمی‌شود.' : 'This prepares the request for contact. VIP stays inactive until the owner verifies the payment and account.'}</p>
      <button className="primary-button full-button" type="button" onClick={onClose}>{fa ? 'متوجه شدم' : 'Done'}</button>
    </section>
  </div>;
}


function SocialGrid({ t, lang, links = [] }) {
  const active = links.filter((link) => link.active);
  if (!active.length) return null;
  return <section className="social-section"><div className="social-inner"><div className="section-heading"><div><span className="eyebrow">STAY CONNECTED</span><h2>{t.socialTitle}</h2></div></div><div className="social-grid">{active.map((link) => <a className="social-card" href={link.url} key={link.id} target="_blank" rel="noreferrer"><div className="social-image">{link.image_url ? <img src={link.image_url} alt=""/> : <Globe2 size={26}/>}</div><div><b>{link.label || link.platform}</b><small>{link.description || link.platform}</small></div><ExternalLink size={16}/></a>)}</div></div></section>;
}

function OwnerShopManager({ t, lang, data, save, remove, notify, ownerSearch }) {
  const blank = { title:'', description:'', fine_print:'', price:'', discount_percent:0, currency:'تومان', vip_days:30, deadline:'', active:true, published:false, sort_order:0 };
  const [form,setForm] = useState(blank);
  const [editingId,setEditingId] = useState(null);
  const [busy,setBusy] = useState(false);
  const matchingOffers = (data.shop_offers || []).filter((offer) => !ownerSearch || `${offer.title || ''} ${offer.description || ''} ${offer.id || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  const set = (key,value) => setForm((v) => ({...v,[key]:value}));
  const edit = (offer) => { setEditingId(offer.id); setForm({...offer, deadline:offer.deadline ? new Date(offer.deadline).toISOString().slice(0,16) : ''}); };
  const submit = async (e) => {
    e.preventDefault();
    const price = Number(form.price); const days = Number(form.vip_days); const discount = Number(form.discount_percent || 0);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(days) || days < 1 || !Number.isFinite(discount) || discount < 0 || discount > 100) { notify(lang === 'fa' ? 'قیمت، مدت و تخفیف معتبر وارد کن.' : 'Enter a valid price, duration and discount (0–100%).'); return; }
    setBusy(true);
    try {
      await save('shop_offers',{...(editingId ? {id:editingId}:{}),...form,price:Number(form.price),currency:String(form.currency || 'تومان'),discount_percent:Number(form.discount_percent),vip_days:Number(form.vip_days),sort_order:Number(form.sort_order),deadline:form.deadline ? new Date(form.deadline).toISOString() : null});
      setForm(blank); setEditingId(null);
    } catch(err) { notify(err.message); } finally { setBusy(false); }
  };
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">PREMIUM OFFERS</span><h2>{t.shopTitle}</h2></div></div><div className="owner-module-grid"><form className="owner-editor panel-surface" onSubmit={submit}><div className="editor-title"><h3>{editingId ? t.edit : t.addOffer}</h3></div><Field label={t.title} value={form.title} onChange={(v)=>set('title',v)} required/><Field label={t.description} value={form.description} onChange={(v)=>set('description',v)} area/><Field label={lang==='fa'?'قیمت (واحد دلخواه)':'Price (your currency/unit)'} value={form.price} onChange={(v)=>set('price',v)} required/><Field label={lang==='fa'?'واحد پول (مثلاً تومان)':'Currency label (e.g. USD)'} value={form.currency} onChange={(v)=>set('currency',v)}/><Field label={`${t.discount} (%)`} value={form.discount_percent} onChange={(v)=>set('discount_percent',v)}/><Field label={`${t.offerDuration} (${lang==='fa'?'روز':'days'})`} value={form.vip_days} onChange={(v)=>set('vip_days',v)} required/><DateTimeField label={t.offerDeadline} value={form.deadline} onChange={(v)=>set('deadline',v)}/><Field label={t.finePrint} value={form.fine_print} onChange={(v)=>set('fine_print',v)} area/><ToggleField label={t.active} value={form.active} onChange={(v)=>set('active',v)}/><ToggleField label={t.publish} value={form.published} onChange={(v)=>set('published',v)}/><button className="primary-button full-button" disabled={busy}>{t.save}</button><button type="button" className="text-button" onClick={()=>{setForm(blank);setEditingId(null);}}>{t.cancel}</button></form><div className="owner-record-list">{matchingOffers.map((offer)=><div className="owner-record" key={offer.id}><div className="owner-record-thumb"><Crown/></div><div className="owner-record-copy"><b>{offer.title}</b><small>{offer.price} {offer.currency || ''} · {offer.vip_days} days · {offer.discount_percent}% off</small></div><button className="tiny-icon" onClick={()=>edit(offer)}><Settings2 size={15}/></button><button className="tiny-icon danger" onClick={()=>remove('shop_offers',offer.id)}><Trash2 size={15}/></button></div>)}</div></div></div>;
}

function OwnerSocialManager({ t, lang, data, save, remove, notify, ownerSearch }) {
  const blank={platform:'Telegram',label:'',url:'',image_url:'',description:'',sort_order:0,active:true};
  const [form,setForm]=useState(blank); const [editingId,setEditingId]=useState(null);
  const matchingLinks=(data.social_links||[]).filter((link)=>!ownerSearch||`${link.label||''} ${link.platform||''} ${link.url||''} ${link.id||''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  const set=(k,v)=>setForm((f)=>({...f,[k]:v}));
  const submit=async(e)=>{e.preventDefault();try{if(!/^https?:\/\//i.test(form.url))throw new Error('Social URL must start with https:// or http://');await save('social_links',{...(editingId?{id:editingId}:{}),...form,sort_order:Number(form.sort_order)});setForm(blank);setEditingId(null);}catch(err){notify(err.message);}};
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">SOCIAL PROFILES</span><h2>{t.socialLinks}</h2></div></div><div className="owner-module-grid"><form className="owner-editor panel-surface" onSubmit={submit}><Field label={lang==='fa'?'پلتفرم':'Platform'} value={form.platform} onChange={(v)=>set('platform',v)} required/><Field label={t.title} value={form.label} onChange={(v)=>set('label',v)} required/><Field label="URL" value={form.url} onChange={(v)=>set('url',v)} required/><Field label={t.image} value={form.image_url} onChange={(v)=>set('image_url',v)}/><UploadField label={t.uploadImage} onChange={async(e)=>{const file=e.target.files?.[0];if(!file)return;try{set('image_url',await imageFileToDataUrl(file));}catch(err){notify(err.message);}}}/><Field label={t.description} value={form.description} onChange={(v)=>set('description',v)}/><Field label="Order" value={form.sort_order} onChange={(v)=>set('sort_order',v)}/><ToggleField label={t.active} value={form.active} onChange={(v)=>set('active',v)}/><button className="primary-button full-button">{t.save}</button><button type="button" className="text-button" onClick={()=>{setForm(blank);setEditingId(null);}}>{t.cancel}</button></form><div className="owner-record-list">{matchingLinks.map((link)=><div className="owner-record" key={link.id}><div className="owner-record-thumb">{link.image_url?<img src={link.image_url} alt=""/>:<Globe2/>}</div><div className="owner-record-copy"><b>{link.label}</b><small>{link.platform} · {link.url}</small></div><button className="tiny-icon" onClick={()=>{setEditingId(link.id);setForm({...link});}}><Settings2 size={15}/></button><button className="tiny-icon danger" onClick={()=>remove('social_links',link.id)}><Trash2 size={15}/></button></div>)}</div></div></div>;
}


function NewsPage({ lang, items, initialSlug, canAccessVip, go }) {
  const [active, setActive] = useState(null);
  useEffect(() => { if (!initialSlug) return; const match = items.find((item) => (item.slug || makeSlug(item.title)) === initialSlug && (!item.vip_required || canAccessVip)); if (match) setActive(match); else setActive(null); }, [initialSlug, items, canAccessVip]);
  const visible = [...items].filter((item) => item.published !== false).sort((a,b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0));
  const dateLabel = (item) => { try { return new Date(item.published_at || item.created_at).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { year:'numeric', month:'short', day:'numeric' }); } catch { return ''; } };
  return <section className="news-page collection-page"><div className="news-hero"><span className="eyebrow"><Newspaper size={13}/> ZAYZO DISPATCH</span><h1>{lang === 'fa' ? 'آخرین اخبار روبلاکس' : 'The Roblox briefing.'}</h1><p>{lang === 'fa' ? 'خبرها، آپدیت‌ها و اتفاقات تازه دنیای روبلاکس؛ با انتخاب تحریریه زایزو.' : 'Fresh updates, events and stories from across the Roblox universe.'}</p><div className="news-hero-meta"><span><i/> {lang === 'fa' ? 'به‌روزرسانی‌شده با خبرهای تازه' : 'Curated updates'}</span><b>{String(visible.length).padStart(2,'0')} {lang === 'fa' ? 'خبر' : 'STORIES'}</b></div></div>
    {visible.length ? <div className="news-grid">{visible.map((item,index) => item.vip_required && !canAccessVip ? <VipLockedCard key={item.id} title={lang === 'fa' ? (item.title_fa || item.title) : item.title} lang={lang} onClick={() => go('shop')}/> : <article className={`news-card news-card-${index % 4} position-${item.image_position || 'top'} intensity-${item.effect_strength || 'medium'}`} style={{backgroundColor:item.card_color || undefined,textAlign:item.text_align || undefined}} key={item.id} onClick={() => setActive(item)} tabIndex="0" onKeyDown={(e) => e.key === 'Enter' && setActive(item)}><div className={`news-card-media ratio-${item.image_ratio || 'wide'}`}>{item.image_url ? <img src={item.image_url} alt=""/> : <div className="news-image-placeholder"><Newspaper size={30}/><span>ZAYZO / NEWS</span></div>}<span className="news-topic" style={{color:item.accent_color || undefined}}>{item.topic || 'ROBLOX'}</span></div><div className="news-card-copy"><div className="news-card-meta"><time>{dateLabel(item)}</time><span>{lang === 'fa' ? 'مطالعه خبر' : 'READ STORY'} <ArrowRight size={13}/></span></div><h2 style={{color:item.title_color || undefined}}>{lang === 'fa' && item.title_fa ? item.title_fa : item.title}</h2><p>{lang === 'fa' && item.excerpt_fa ? item.excerpt_fa : item.excerpt}</p></div></article>)}</div> : <div className="news-empty"><Newspaper size={30}/><h2>{lang === 'fa' ? 'هنوز خبری منتشر نشده' : 'No stories yet'}</h2><p>{lang === 'fa' ? 'به‌زودی خبرهای تازه اینجا منتشر می‌شوند.' : 'The latest stories will appear here soon.'}</p></div>}
    {active && <div className="news-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setActive(null)}><article className="news-article-modal"><button className="news-modal-close" onClick={() => setActive(null)}><X size={18}/></button>{active.image_url && <div className={`news-article-image ratio-${active.image_ratio || 'wide'}`}><img src={active.image_url} alt=""/></div>}<div className="news-article-content"><span className="eyebrow">{active.topic || 'ROBLOX'} · {dateLabel(active)}</span><h1>{lang === 'fa' && active.title_fa ? active.title_fa : active.title}</h1>{(lang === 'fa' && active.excerpt_fa ? active.excerpt_fa : active.excerpt) && <p className="news-article-lead">{lang === 'fa' && active.excerpt_fa ? active.excerpt_fa : active.excerpt}</p>}<div className="news-article-body">{(lang === 'fa' && active.body_fa ? active.body_fa : active.body || '').split('\n').map((line,i) => <p key={i}>{line}</p>)}</div></div></article></div>}
  </section>;
}

function NewsManager({ lang, data, save, remove, notify, ownerSearch }) {
  const blank = { title:'', title_fa:'', topic:'Update', excerpt:'', excerpt_fa:'', body:'', body_fa:'', image_url:'', image_position:'left', image_ratio:'wide', title_color:'#eaf7ff', accent_color:'#a9eaff', card_color:'#0c1a2a', text_align:'left', effect_strength:'medium', published:true, featured:false, show_on_home:true, vip_required:false };
  const [form,setForm] = useState(blank); const [busy,setBusy] = useState(false); const [preview,setPreview] = useState(false); const [imageBusy,setImageBusy] = useState(false);
  const set = (key,value) => setForm(current => ({...current,[key]:value}));
  const edit = (item) => { setForm({...blank,...item}); setPreview(false); };
  const reset = () => setForm(blank);
  const uploadCover = async (event) => {
    const file=event.target.files?.[0]; if(!file) return;
    setImageBusy(true);
    try { set('image_url', await imageFileToDataUrl(file)); }
    catch(err) { notify(err.message || 'Image processing failed.'); }
    finally { setImageBusy(false); }
  };
  const submit = async (e) => { e.preventDefault(); if (!form.title.trim() || !form.body.trim()) { notify(lang === 'fa' ? 'عنوان و متن خبر الزامی است.' : 'Title and article body are required.'); return; } setBusy(true); try { const payload={...form,published_at:form.published_at || new Date().toISOString()}; await save('news',payload); reset(); } catch(err) { notify(err.message || 'Could not save article.'); } finally { setBusy(false); } };
  const records = (data.news || []).filter((item) => !ownerSearch || `${item.title || ''} ${item.title_fa || ''} ${item.topic || ''} ${item.excerpt || ''} ${item.id || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  return <div className="news-manager"><div className="owner-subheading"><div><span className="eyebrow">EDITORIAL WORKSPACE</span><h2>{lang === 'fa' ? 'استودیو اخبار' : 'Newsroom'}</h2><p>{lang === 'fa' ? 'خبر بساز، چیدمان تصویر را تنظیم کن و قبل از انتشار پیش‌نمایش بگیر.' : 'Compose stories, art-direct the cover and preview before publishing.'}</p></div><span className="feed-count">{records.length} {lang === 'fa' ? 'خبر' : 'STORIES'}</span></div>
    <div className="news-manager-layout"><form className="news-editor panel-surface" onSubmit={submit}><div className="news-editor-toolbar"><div><span className="eyebrow">{form.id ? 'EDIT STORY' : 'NEW STORY'}</span><h3>{lang === 'fa' ? (form.id ? 'ویرایش خبر' : 'ساخت خبر جدید') : (form.id ? 'Edit story' : 'Create a story')}</h3></div><button type="button" className="outline-button" onClick={() => setPreview(v=>!v)}><Eye size={15}/>{lang === 'fa' ? 'پیش‌نمایش' : 'Preview'}</button></div>
      {preview ? <div className="news-live-preview"><span className="eyebrow">LIVE PREVIEW</span><NewsPreviewCard item={form} lang={lang}/></div> : <>
      <div className="news-form-grid"><Field label={lang === 'fa' ? 'عنوان انگلیسی' : 'English headline'} value={form.title} onChange={v=>set('title',v)} required/><Field label="عنوان فارسی" value={form.title_fa} onChange={v=>set('title_fa',v)}/><Field label={lang === 'fa' ? 'موضوع / دسته‌بندی' : 'Topic / category'} value={form.topic} onChange={v=>set('topic',v)} placeholder="Update · Event · Codes"/><Field label={lang === 'fa' ? 'لینک تصویر کاور' : 'Cover image URL'} value={form.image_url?.startsWith('data:') ? '' : form.image_url} onChange={v=>set('image_url',v)} placeholder="https://..."/><label className="upload-field news-upload"><Upload size={15}/>{imageBusy ? 'Uploading…' : (lang==='fa'?'انتخاب و آپلود تصویر':'Choose / upload image')}<input type="file" accept="image/*" onChange={uploadCover}/></label></div>
      <Field label={lang === 'fa' ? 'خلاصه خبر' : 'Short excerpt'} value={form.excerpt} onChange={v=>set('excerpt',v)} area/><Field label="خلاصه فارسی" value={form.excerpt_fa} onChange={v=>set('excerpt_fa',v)} area/><Field label={lang === 'fa' ? 'متن کامل خبر' : 'Full article'} value={form.body} onChange={v=>set('body',v)} area required/><Field label="متن کامل فارسی" value={form.body_fa} onChange={v=>set('body_fa',v)} area/>
      <div className="news-image-controls"><div className="news-control-heading"><ImagePlus size={16}/><b>{lang === 'fa' ? 'چیدمان تصویر' : 'Image art direction'}</b></div><div className="news-option-grid"><label>{lang === 'fa' ? 'جایگاه تصویر' : 'Image position'}<select value={form.image_position} onChange={e=>set('image_position',e.target.value)}><option value="left">{lang === 'fa' ? 'سمت چپ' : 'Left'}</option><option value="right">{lang === 'fa' ? 'سمت راست' : 'Right'}</option><option value="top">{lang === 'fa' ? 'بالا / تمام عرض' : 'Top / full width'}</option></select></label><label>{lang === 'fa' ? 'نسبت تصویر' : 'Image ratio'}<select value={form.image_ratio} onChange={e=>set('image_ratio',e.target.value)}><option value="wide">16:9 · Wide</option><option value="landscape">4:3 · Landscape</option><option value="square">1:1 · Square</option><option value="portrait">3:4 · Portrait</option></select></label></div><div className="ratio-picker" role="group" aria-label="Image aspect ratio">{[['wide','16:9'],['landscape','4:3'],['square','1:1'],['portrait','3:4']].map(([key,label])=><button type="button" key={key} className={form.image_ratio===key?'selected':''} onClick={()=>set('image_ratio',key)}><i className={`ratio-shape ${key}`}/><span>{label}</span></button>)}</div><div className="news-style-controls"><div className="news-control-heading"><Settings2 size={16}/><b>{lang==='fa'?'ظاهر متن و کارت':'Typography & card styling'}</b></div><label>{lang==='fa'?'رنگ عنوان':'Headline color'}<input type="color" value={form.title_color || '#eaf7ff'} onChange={e=>set('title_color',e.target.value)}/></label><label>{lang==='fa'?'رنگ تأکیدی':'Accent color'}<input type="color" value={form.accent_color || '#a9eaff'} onChange={e=>set('accent_color',e.target.value)}/></label><label>{lang==='fa'?'رنگ پس‌زمینه کارت':'Card background'}<input type="color" value={form.card_color || '#0c1a2a'} onChange={e=>set('card_color',e.target.value)}/></label><label>{lang==='fa'?'جهت متن':'Text alignment'}<select value={form.text_align || 'left'} onChange={e=>set('text_align',e.target.value)}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label><label>{lang==='fa'?'شدت جلوه':'Effect strength'}<select value={form.effect_strength || 'medium'} onChange={e=>set('effect_strength',e.target.value)}><option value="low">{lang==='fa'?'ضعیف':'Soft'}</option><option value="medium">{lang==='fa'?'متوسط':'Balanced'}</option><option value="high">{lang==='fa'?'قوی':'Strong'}</option></select></label></div><div className={`news-layout-demo position-${form.image_position}`}><div className="demo-image">{form.image_url ? <img src={form.image_url} alt=""/> : <ImagePlus size={19}/>}</div><div className="demo-lines"><i/><i/><i/><i/></div></div></div>
      </>}
      <div className="news-editor-footer"><ToggleField label={lang === 'fa' ? 'فقط برای کاربران VIP' : 'VIP members only'} value={form.vip_required} onChange={v=>set('vip_required',v)}/><ToggleField label={lang === 'fa' ? 'نمایش در تازه‌های صفحه اصلی' : 'Show in What’s New'} value={form.show_on_home !== false} onChange={v=>set('show_on_home',v)}/><ToggleField label={lang === 'fa' ? 'انتشار خبر' : 'Publish story'} value={form.published} onChange={v=>set('published',v)}/><ToggleField label={lang === 'fa' ? 'خبر ویژه' : 'Featured story'} value={form.featured} onChange={v=>set('featured',v)}/><button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : (lang === 'fa' ? 'ذخیره خبر' : 'Save story')} <ArrowRight size={15}/></button></div>
    </form><aside className="news-records"><div className="news-records-head"><b>{lang === 'fa' ? 'خبرهای موجود' : 'STORY LIBRARY'}</b><span>{records.length}</span></div>{records.length ? records.map(item=><div className="news-record-row" key={item.id}><div className="news-record-thumb">{item.image_url ? <img src={item.image_url} alt=""/> : <Newspaper size={16}/>}</div><div className="news-record-info"><b>{item.title}</b><small>{item.topic || 'Roblox'} · {item.published === false ? 'Draft' : 'Published'}</small></div><button className="tiny-icon" type="button" onClick={()=>edit(item)} title="Edit"><Settings2 size={15}/></button><button className="tiny-icon danger" type="button" onClick={()=>remove('news',item.id)} title="Delete"><Trash2 size={15}/></button></div>) : <div className="owner-no-records">{lang === 'fa' ? 'هنوز خبری نساختی.' : 'No stories created yet.'}</div>}</aside></div>
  </div>;
}
function NewsPreviewCard({item,lang}) { return <article className={`news-card news-card-preview position-${item.image_position || 'top'} intensity-${item.effect_strength || 'medium'}`} style={{backgroundColor:item.card_color || undefined,textAlign:item.text_align || undefined}}><div className={`news-card-media ratio-${item.image_ratio||'wide'}`}>{item.image_url ? <img src={item.image_url} alt=""/> : <div className="news-image-placeholder"><Newspaper/></div>}</div><div className="news-card-copy"><span className="news-topic-inline" style={{color:item.accent_color || undefined}}>{item.topic||'ROBLOX'}</span><h2 style={{color:item.title_color || undefined}}>{lang==='fa'&&item.title_fa?item.title_fa:(item.title||'Story headline')}</h2><p>{lang==='fa'&&item.excerpt_fa?item.excerpt_fa:(item.excerpt||'Your article summary appears here.')}</p></div></article>;}

function parseVipOrder(issue) {
  const match = String(issue?.body || '').match(/<!--\s*ZAYZO_VIP_ORDER_JSON\s*([\s\S]*?)\s*-->/i);
  try { return match ? JSON.parse(match[1]) : null; } catch { return null; }
}

function OwnerSuggestionManager({ lang, repo, ownerSearch, reviewIssue }) {
  const fa = lang === 'fa';
  const [issues, setIssues] = useState([]);
  const [reviewed, setReviewed] = useState(() => {
    try { return JSON.parse(localStorage.getItem('zayzo-community-review-v1') || '{}') || {}; }
    catch { return {}; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastLoaded, setLastLoaded] = useState('');
  const matches = (issue) => !ownerSearch || `${issue.title || ''} ${issue.body || ''} ${issue.user?.login || ''}`.toLowerCase().includes(ownerSearch.toLowerCase());
  const pending = issues.filter((issue) => !reviewed[String(issue.id)] && matches(issue));
  const processed = issues.filter((issue) => reviewed[String(issue.id)] && matches(issue));
  const refresh = async () => {
    if (!repo) { setError(fa ? 'مخزن عمومی را در بخش انتشار مشخص کن.' : 'Set the public repository in Publishing first.'); return; }
    setBusy(true); setError('');
    try {
      setIssues(await loadGitHubSuggestions(repo));
      setLastLoaded(new Date().toLocaleString(fa ? 'fa-IR' : 'en-US'));
    } catch (err) { setError(err.message || 'Could not load suggestions.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { refresh(); }, [repo]);
  const decide = (issue, status) => {
    const next = { ...reviewed, [String(issue.id)]: status };
    setReviewed(next);
    try { localStorage.setItem('zayzo-community-review-v1', JSON.stringify(next)); } catch {}
    reviewIssue(issue, status);
  };
  const parseIdea = (issue) => {
    const raw = String(issue.body || '');
    const kind = raw.match(/^Suggestion type:\s*(.+)$/im)?.[1]?.trim() || 'idea';
    const body = raw.replace(/^Suggestion type:\s*.+\r?\nSubmitted as:\s*.+\r?\n\s*/i, '').replace(/\r?\n---\r?\nSent from Zayzo Music\.?\s*$/i, '').trim();
    return { kind, body, title: String(issue.title || '').replace(/^\[Zayzo suggestion\]\s*/i, '') };
  };
  const row = (issue, done = false) => {
    const idea = parseIdea(issue);
    const status = reviewed[String(issue.id)];
    return <article className="owner-order-card community-review-card" key={issue.id}>
      <div className="owner-order-main"><div className="owner-order-title"><b>{idea.title || (fa ? 'پیشنهاد جدید' : 'New suggestion')}</b><span className={`published-pill ${status === 'approved' ? '' : 'unpublished'}`}>{done ? (status === 'approved' ? (fa ? 'تأییدشده' : 'Approved') : (fa ? 'ردشده' : 'Rejected')) : (fa ? 'جدید' : 'New')}</span></div>
        <p>{idea.body || (fa ? 'بدون متن' : 'No message')}</p><small>{issue.user?.login || 'member'} · #{issue.number} · {new Date(issue.created_at).toLocaleString(fa ? 'fa-IR' : 'en-US')} · {idea.kind}</small></div>
      <div className="purchase-actions">{!done && <><button className="primary-button small-primary" onClick={() => decide(issue, 'approved')}>{fa ? 'تأیید و نمایش' : 'Approve & publish'}</button><button className="outline-button" onClick={() => decide(issue, 'rejected')}>{fa ? 'رد پیشنهاد' : 'Reject'}</button></>}<a className="tiny-icon" href={issue.html_url} target="_blank" rel="noreferrer" title={fa ? 'بازکردن جزئیات' : 'Open details'}><ExternalLink size={15}/></a></div>
    </article>;
  };
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">COMMUNITY INBOX</span><h2>{fa ? 'بررسی پیشنهادها' : 'Suggestion moderation'}</h2><p>{fa ? 'پیشنهادهای ثبت‌شده را اینجا تأیید یا رد کن. موارد تأییدشده پس از انتشار فایل محتوا در سایت دیده می‌شوند.' : 'Review incoming ideas here. Approved items appear publicly after the content file is published.'}</p></div><div className="owner-order-tools"><span className="feed-count">{pending.length} {fa ? 'جدید' : 'new'}</span><button className="outline-button" onClick={refresh} disabled={busy}><RefreshCw size={14}/>{busy ? (fa ? 'در حال دریافت…' : 'Loading…') : (fa ? 'تازه‌سازی' : 'Refresh')}</button></div></div>
    {error && <div className="owner-inline-warning">{error}</div>}{lastLoaded && <p className="owner-muted-line">{fa ? 'آخرین بررسی:' : 'Last checked:'} {lastLoaded}</p>}
    {pending.length ? <div className="owner-order-list">{pending.map((issue) => row(issue))}</div> : <div className="owner-no-records">{error ? (fa ? 'پیشنهادها دریافت نشدند.' : 'Could not load suggestions.') : (fa ? 'پیشنهاد تازه‌ای وجود ندارد.' : 'No new suggestions.')}</div>}
    {processed.length > 0 && <><div className="owner-subheading"><h3>{fa ? 'بررسی‌شده‌ها' : 'Reviewed'}</h3><span className="feed-count">{processed.length}</span></div><div className="owner-order-list reviewed-order-list">{processed.map((issue) => row(issue, true))}</div></>}
    <div className="owner-inline-note"><ShieldCheck size={15}/>{fa ? 'وضعیت بررسی روی همین مرورگر نگهداری می‌شود. برای انتشار پیشنهادهای تأییدشده، از بخش انتشار خروجی بگیر.' : 'Review decisions stay in this browser. Export the content data to publish approved ideas.'}</div>
  </div>;
}

function OwnerPurchaseManager({ lang, repo, vipData, reviewPurchase, ownerSearch }) {
  const fa = lang === 'fa';
  const [issues, setIssues] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastLoaded, setLastLoaded] = useState('');
  const reviewed = new Set((vipData.reviewed_orders || []).map((item) => Number(item.issue_id)));
  const matchesSearch = (issue) => !ownerSearch || `${issue.title || ''} ${issue.body || ''} ${issue.user?.login || ''}`.toLowerCase().includes(ownerSearch.toLowerCase());
  const pending = issues.filter((issue) => !reviewed.has(Number(issue.id)) && matchesSearch(issue));
  const processed = issues.filter((issue) => reviewed.has(Number(issue.id)) && matchesSearch(issue));
  const refresh = async () => {
    if (!repo) { setError(fa ? 'مخزن GitHub را در بخش انتشار ثبت کن.' : 'Set the public GitHub repository in Publishing first.'); return; }
    setBusy(true); setError('');
    try { setIssues(await loadGitHubVipOrders(repo)); setLastLoaded(new Date().toLocaleString(fa ? 'fa-IR' : 'en-US')); }
    catch (err) { setError(err.message || 'Could not load orders.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { refresh(); }, [repo]);
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">GITHUB ISSUE INBOX</span><h2>{fa ? 'درخواست‌های خرید' : 'VIP order requests'}</h2><p>{fa ? 'درخواست‌ها از GitHub Issues خوانده می‌شوند. بعد از تأیید، vip.json را خروجی بگیر و Commit کن.' : 'Orders are read from GitHub Issues. After review, export vip.json and commit it.'}</p></div><div className="owner-order-tools"><span className="feed-count">{pending.length} {fa ? 'در انتظار' : 'pending'}</span><button className="outline-button" onClick={refresh} disabled={busy}><RefreshCw size={14}/>{busy ? (fa ? 'در حال دریافت…' : 'Loading…') : (fa ? 'تازه‌سازی' : 'Refresh')}</button></div></div>
    {error && <div className="owner-inline-warning">{error}</div>}
    {lastLoaded && <p className="owner-muted-line">{fa ? 'آخرین بررسی:' : 'Last checked:'} {lastLoaded} · {fa ? 'فقط مخزن عمومی GitHub' : 'Public GitHub repository only'}</p>}
    {pending.length ? <div className="owner-order-list">{pending.map((issue) => { const meta = parseVipOrder(issue); return <article className="purchase-row owner-order-card" key={issue.id}><div className="owner-order-main"><div className="owner-order-title"><b>{meta?.username || issue.user?.login || 'member'} · {meta?.offer_title || 'VIP request'}</b><span className="published-pill unpublished">{fa ? 'در انتظار' : 'Pending'}</span></div><p>{meta?.amount != null ? `${Number(meta.amount).toLocaleString(fa ? 'fa-IR' : 'en-US')} ${meta.currency || ''}` : ''} · {meta?.vip_days || '—'} {fa ? 'روز VIP' : 'VIP days'}</p><small>#{issue.number} · {new Date(issue.created_at).toLocaleString(fa ? 'fa-IR' : 'en-US')} · {issue.user?.login || 'GitHub user'}</small><div className="owner-order-code">{meta?.order_id || issue.title}</div></div><div className="purchase-actions"><button className="primary-button small-primary" onClick={() => reviewPurchase(issue, true)} disabled={!meta?.account_hash}>{fa ? 'تأیید و فعال‌سازی' : 'Approve & activate'}</button><button className="outline-button" onClick={() => reviewPurchase(issue, false)}>{fa ? 'رد درخواست' : 'Reject'}</button><a className="tiny-icon" href={issue.html_url} target="_blank" rel="noreferrer" title="Open GitHub issue"><ExternalLink size={15}/></a></div></article>; })}</div> : <div className="owner-no-records">{error ? (fa ? 'سفارش‌ها بارگذاری نشدند.' : 'Orders could not be loaded.') : (fa ? 'درخواست در انتظار وجود ندارد.' : 'There are no pending VIP orders.')}</div>}
    {processed.length > 0 && <><div className="owner-subheading"><h3>{fa ? 'درخواست‌های بررسی‌شده' : 'Reviewed requests'}</h3><span className="feed-count">{processed.length}</span></div><div className="owner-order-list reviewed-order-list">{processed.map((issue) => { const status = (vipData.reviewed_orders || []).find((entry) => Number(entry.issue_id) === Number(issue.id))?.status; const meta = parseVipOrder(issue); return <article className="owner-order-card" key={issue.id}><div className="owner-order-main"><div className="owner-order-title"><b>{meta?.username || issue.user?.login || 'member'} · {meta?.offer_title || 'VIP request'}</b><span className={`published-pill ${status === 'approved' ? '' : 'unpublished'}`}>{status === 'approved' ? (fa ? 'تأییدشده' : 'Approved') : (fa ? 'ردشده' : 'Rejected')}</span></div><small>#{issue.number} · {meta?.order_id || issue.title}</small></div><a className="tiny-icon" href={issue.html_url} target="_blank" rel="noreferrer" title="Open GitHub issue"><ExternalLink size={15}/></a></article>; })}</div></>}
    <div className="owner-inline-note"><Github size={15}/>{fa ? 'ثبت سفارش در GitHub به حساب GitHub خریدار نیاز دارد. عکس رسید و اطلاعات بانکی حساس نباید در Issue عمومی قرار بگیرد.' : 'The buyer needs a GitHub account to submit an order. Payment receipts and sensitive banking details must not be posted in public issues.'}</div>
  </div>;
}

function OwnerVipManager({ lang, vipData, setVipData, updateMembership, ownerSearch, notify, addAudit }) {
  const fa = lang === 'fa';
  const [settings, setSettings] = useState({ payment_identifier: '', payment_label: 'شناسه پرداخت', payment_instructions: '' });
  const [newAccountId, setNewAccountId] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newDays, setNewDays] = useState('30');
  useEffect(() => setSettings({ payment_identifier: '', payment_label: 'شناسه پرداخت', payment_instructions: '', ...(vipData.settings || {}) }), [vipData.settings]);
  const saveSettings = (event) => {
    event.preventDefault();
    setVipData((current) => ({ ...current, settings: { ...settings } }));
    addAudit('vip_payment_settings_updated', { summary: 'VIP payment settings changed.' });
    notify(fa ? 'تنظیمات پرداخت ذخیره شد؛ برای انتشار vip.json را Commit کن.' : 'Payment settings saved in the draft. Export and commit vip.json.');
  };
  const addMembership = async (event) => {
    event.preventDefault();
    const raw = newAccountId.trim();
    if (raw.length < 8 || !newUsername.trim()) { notify(fa ? 'شناسه حساب و نام کاربری معتبر وارد کن.' : 'Enter a valid account ID and username.'); return; }
    const accountHash = await hashAccountId(raw);
    if (!/^[a-f0-9]{64}$/i.test(accountHash)) { notify(fa ? 'برای ساخت اشتراک، پنل را از localhost یا HTTPS باز کن.' : 'Open the owner studio on localhost or HTTPS to hash account IDs.'); return; }
    const parsedDays = Number(newDays || 30);
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 3650) { notify(fa ? 'مدت اشتراک باید بین ۱ تا ۳۶۵۰ روز باشد.' : 'Membership duration must be between 1 and 3650 days.'); return; }
    const days = Math.floor(parsedDays);
    const now = new Date();
    setVipData((current) => ({ ...current, memberships: [{ id: crypto.randomUUID(), account_hash: accountHash, username: newUsername.trim().slice(0,24), offer_title: 'Manual VIP', status: 'active', starts_at: now.toISOString(), expires_at: new Date(now.getTime() + days * 86400000).toISOString() }, ...(current.memberships || []).filter((item) => item.account_hash !== accountHash)] }));
    addAudit('vip_membership_granted', { summary: `${newUsername.trim()} · ${days} days` });
    setNewAccountId(''); setNewUsername('');
    notify(fa ? 'عضویت به پیش‌نویس اضافه شد؛ vip.json را Commit کن.' : 'Membership added to the draft. Export and commit vip.json.');
  };
  const transferMembership = async (member) => {
    const raw = window.prompt(fa ? 'شناسه حساب جدید را وارد کن:' : 'Enter the new account ID:');
    if (!raw?.trim()) return;
    const nextHash = await hashAccountId(raw.trim());
    if (!/^[a-f0-9]{64}$/i.test(nextHash)) {
      notify(fa ? 'شناسه قابل تبدیل به هش معتبر نیست؛ سایت را از localhost یا HTTPS باز کن.' : 'Could not hash that account ID. Open the site on localhost or HTTPS.');
      return;
    }
    if ((vipData.memberships || []).some((other) => other.id !== member.id && other.account_hash === nextHash)) {
      notify(fa ? 'این شناسه از قبل به اشتراک دیگری متصل است.' : 'That account ID is already assigned to another membership.');
      return;
    }
    const nextName = window.prompt(fa ? 'نام کاربری حساب جدید را وارد کن:' : 'Enter the new account username:', member.username || '');
    if (nextName?.trim()) updateMembership(member.id, 'transfer', { account_hash: nextHash, username: nextName.trim() });
  };
  const members = (vipData.memberships || []).filter((member) => !ownerSearch || `${member.username || ''} ${member.offer_title || ''} ${member.id || ''} ${member.account_hash || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  return <div className="owner-module vip-manager"><div className="owner-subheading"><div><span className="eyebrow">MEMBERSHIP CONTROL</span><h2>{fa ? 'مدیریت اشتراک‌ها' : 'VIP membership control'}</h2><p>{fa ? 'تنظیم شناسه پرداخت، اعطای اشتراک، تمدید، پایان یا انتقال حساب.' : 'Set payment details, grant, renew, expire or transfer memberships.'}</p></div><span className="feed-count">{members.length} {fa ? 'اشتراک' : 'memberships'}</span></div>
    <div className="owner-module-grid"><form className="owner-editor panel-surface" onSubmit={saveSettings}><div className="editor-title"><h3>{fa ? 'تنظیمات پرداخت کارت‌به‌کارت' : 'Manual transfer settings'}</h3></div><Field label={fa ? 'عنوان شناسه پرداخت' : 'Payment identifier label'} value={settings.payment_label} onChange={(v)=>setSettings(x=>({...x,payment_label:v}))}/><Field label={fa ? 'شناسه‌ای که خریدار می‌بیند' : 'Identifier shown to buyers'} value={settings.payment_identifier} onChange={(v)=>setSettings(x=>({...x,payment_identifier:v}))} required/><Field label={fa ? 'دستور پرداخت برای خریدار' : 'Payment instructions'} value={settings.payment_instructions} onChange={(v)=>setSettings(x=>({...x,payment_instructions:v}))} area/><button className="primary-button full-button">{fa ? 'ذخیره تنظیمات' : 'Save payment settings'}</button><p className="editor-help">{fa ? 'این مقدار عمومی است و در vip.json منتشر می‌شود؛ اطلاعات بانکی حساس یا رمز وارد نکن.' : 'This value is public in vip.json. Never enter passwords or sensitive banking credentials.'}</p></form>
      <form className="owner-editor panel-surface" onSubmit={addMembership}><div className="editor-title"><h3>{fa ? 'اعطای دستی VIP' : 'Grant VIP manually'}</h3></div><Field label={fa ? 'نام کاربری' : 'Username'} value={newUsername} onChange={setNewUsername} required/><Field label={fa ? 'شناسه حساب جدید (از پروفایل کاربر)' : 'New account ID (from user profile)'} value={newAccountId} onChange={setNewAccountId} required/><Field label={fa ? 'مدت به روز' : 'Duration in days'} value={newDays} onChange={setNewDays} required/><button className="primary-button full-button"><Crown size={15}/>{fa ? 'فعال‌سازی در پیش‌نویس' : 'Grant membership'}</button></form></div>
    <div className="owner-subheading member-list-heading"><h3>{fa ? 'اشتراک‌های ثبت‌شده' : 'Registered memberships'}</h3></div>
    {members.length ? <div className="owner-membership-list">{members.map((member) => { const active = member.status === 'active' && (!member.expires_at || new Date(member.expires_at) > new Date()); return <article className="owner-membership-row" key={member.id}><div className="membership-avatar"><Crown size={17}/></div><div className="membership-copy"><b>@{member.username || 'member'}</b><small>{member.offer_title || 'VIP'} · {fa ? 'پایان:' : 'Expires:'} {member.expires_at ? new Date(member.expires_at).toLocaleDateString(fa ? 'fa-IR' : 'en-US') : '—'}</small><code>{String(member.account_hash || '').slice(0,18)}…</code></div><span className={`published-pill ${active ? '' : 'unpublished'}`}>{active ? (fa ? 'فعال' : 'Active') : (fa ? 'پایان‌یافته' : 'Expired')}</span><div className="membership-actions"><button className="tiny-icon" title={fa ? 'تمدید ۳۰ روزه' : 'Renew 30 days'} onClick={() => updateMembership(member.id, 'renew', 30)}><CalendarClock size={15}/></button><button className="tiny-icon" title={fa ? 'انتقال به شناسه جدید' : 'Transfer to new account ID'} onClick={() => transferMembership(member)}><UserCog size={15}/></button><button className="tiny-icon danger" title={fa ? 'اتمام اشتراک' : 'Expire membership'} onClick={() => updateMembership(member.id, 'expire')}><X size={15}/></button></div></article>; })}</div> : <div className="owner-no-records">{fa ? 'هنوز اشتراک ثبت نشده است.' : 'No memberships have been added yet.'}</div>}
    <div className="owner-inline-note"><Shield size={15}/>{fa ? 'اشتراک‌ها در vip.json قرار می‌گیرند. این فایل روی سایت عمومی قابل دریافت است؛ این سیستم در GitHub-only احراز هویت امن یا DRM فراهم نمی‌کند.' : 'Memberships are stored in vip.json, which is publicly fetchable. A GitHub-only static site cannot provide secure authentication or DRM.'}</div>
  </div>;
}

function OwnerActivityManager({ lang, items, ownerSearch }) {
  const fa = lang === 'fa';
  const filtered = (items || []).filter((item) => !ownerSearch || `${item.action || ''} ${item.actor || ''} ${item.details || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  return <div className="owner-module"><div className="owner-subheading"><div><span className="eyebrow">LOCAL EVENT JOURNAL</span><h2>{fa ? 'گزارش رویدادها' : 'Activity journal'}</h2><p>{fa ? 'تغییرات مالک و رویدادهای همین مرورگر با زمان ثبت مرتب شده‌اند.' : 'Owner actions and events recorded in this browser, ordered by time.'}</p></div><button className="outline-button" onClick={() => downloadJson(items, 'zayzo-activity-log.json')}><ArrowDownToLine size={14}/> JSON</button></div>
    <div className="owner-inline-warning">{fa ? 'به‌دلیل استاتیک بودن GitHub Pages، رویدادهای مرورگر بازدیدکنندگان دیگر به این گزارش منتقل نمی‌شوند. درخواست‌های خرید جداگانه از GitHub Issues خوانده می‌شوند.' : 'GitHub Pages cannot send events from other visitors’ browsers into this local log. Purchase requests are separately read from GitHub Issues.'}</div>
    {filtered.length ? <div className="activity-timeline">{filtered.map((item) => <article className="activity-entry" key={item.id}><span className="activity-dot"/><div><div className="activity-entry-head"><b>{item.action.replaceAll('_',' ')}</b><time>{new Date(item.at).toLocaleString(fa ? 'fa-IR' : 'en-US')}</time></div><p>{item.details || '—'}</p><small>{item.actor || 'visitor'} · {item.scope || 'local'}</small></div></article>)}</div> : <div className="owner-no-records">{fa ? 'هنوز رویدادی ثبت نشده است.' : 'No events recorded yet.'}</div>}
  </div>;
}

function OwnerMetric({ icon, value, label }) { return <div className="owner-metric"><span>{icon}</span><strong>{value}</strong><small>{label}</small></div>; }
function Field({ label, value, onChange, area = false, required = false, placeholder = '' }) { return <label className="owner-field">{label}{area ? <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} rows={3} required={required} placeholder={placeholder}/> : <input value={value || ''} onChange={(e) => onChange(e.target.value)} required={required} placeholder={placeholder}/>}</label>; }
function DateTimeField({ label, value, onChange }) { return <label className="owner-field">{label}<input type="datetime-local" value={value || ''} onChange={(e) => onChange(e.target.value)}/></label>; }
function SelectField({ label, value, onChange, options }) { return <label className="owner-field">{label}<select value={value || options[0]} onChange={(e) => onChange(e.target.value)}>{options.map((option) => <option value={option} key={option}>{option}</option>)}</select></label>; }
function ToggleField({ label, value, onChange }) { return <label className="toggle-field"><span>{label}</span><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)}/><i/></label>; }
function UploadField({ label, onChange, accept = 'image/*' }) { return <label className="upload-field"><Upload size={15}/>{label}<input type="file" accept={accept} onChange={onChange}/></label>; }
function AnnouncementManager({ t, lang, data, save, remove, notify, ownerSearch }) {
  const [id, setId] = useState(null); const [en, setEn] = useState(''); const [fa, setFa] = useState(''); const [active, setActive] = useState(true); const [priority, setPriority] = useState(1);
  const records = (data.announcements || []).filter((item) => !ownerSearch || `${item.message_en || ''} ${item.message_fa || ''} ${item.id || ''}`.toLowerCase().includes(ownerSearch.toLowerCase()));
  const edit = (item) => { setId(item.id); setEn(item.message_en || ''); setFa(item.message_fa || ''); setActive(item.active); setPriority(item.priority || 1); };
  const submit = async (e) => {
    e.preventDefault();
    try {
      await save('announcements', { ...(id ? { id } : {}), message_en: en, message_fa: fa, active, priority: Number(priority) });
      setId(null); setEn(''); setFa(''); setActive(true); setPriority(1);
    } catch (error) { notify(error.message || 'Could not save announcement.'); }
  };
  return <div className="announcement-manager"><div className="owner-subheading"><div><span className="eyebrow">{lang === 'fa' ? 'پیام بالای سایت' : 'TOP-OF-SITE BANNER'}</span><h2>{t.announcements}</h2></div><span className="feed-count">{records.length}</span></div><div className="announcement-manage-grid"><form className="owner-editor panel-surface" onSubmit={submit}><div className="editor-title"><div><span className="eyebrow">{id ? t.edit : t.add}</span><h3>{t.announcementText}</h3></div></div><Field label={lang === 'fa' ? 'پیام انگلیسی' : 'English message'} value={en} onChange={setEn} required/><Field label={t.announcementFa} value={fa} onChange={setFa}/><Field label={lang === 'fa' ? 'اولویت نمایش' : 'Priority'} value={priority} onChange={setPriority}/><ToggleField label={t.announcementOn} value={active} onChange={setActive}/><button className="primary-button full-button" type="submit">{t.save}</button><button className="text-button" type="button" onClick={() => { setId(null); setEn(''); setFa(''); }}>{lang === 'fa' ? 'پاک کردن فرم' : 'Clear form'}</button></form><div className="announcement-list">{records.length ? records.map((item) => <div className="announcement-record" key={item.id}><div className="announcement-record-icon"><Bell size={17}/></div><div><b>{item.message_en || item.message_fa}</b><small>{item.active ? (lang === 'fa' ? 'نمایش داده می‌شود' : 'Visible on site') : (lang === 'fa' ? 'مخفی' : 'Hidden')} · {lang === 'fa' ? 'اولویت' : 'Priority'} {item.priority || 1}</small></div><button className="tiny-icon" onClick={() => edit(item)}><Settings2 size={15}/></button><button className="tiny-icon danger" onClick={() => remove('announcements',item.id)}><Trash2 size={15}/></button></div>) : <div className="owner-no-records">{t.emptyAdmin}</div>}</div></div></div>;
}

function TrendingPage({ t, lang, items, viewCounts, openGame, go, playTrack, toggleFavorite, favorites, reportContent }) {
  const fa=lang==='fa';
  return <section className="collection-page utility-page"><div className="page-heading"><div className="page-icon"><TrendingUp/></div><div><span className="eyebrow">LOCAL DISCOVERY</span><h1>{t.navTrending}</h1><p>{fa?'منتخب‌های تحریریه و مواردی که در همین مرورگر بیشتر بازدید کرده‌ای.':'Editorial picks plus items viewed most often in this browser.'}</p></div><span className="page-count">{items.length} ITEMS</span></div><div className="utility-grid">{items.map(({type,item,key},index)=><article className="utility-item reveal-card" key={key}><span className="utility-rank">{String(index+1).padStart(2,'0')}</span><div className="utility-item-art">{type==='games'?<CardImage src={item.image_url} alt={item.title}/>:type==='tracks'?<CardImage src={item.cover_url} alt={item.title} type="music"/>:<Code2 size={24}/>}</div><div className="utility-item-copy"><small>{type==='games'?'GAME':type==='tracks'?'MUSIC':'ROBLOX AUDIO ID'}</small><b>{item.title||item.game_name||item.code}</b><span>{Number(viewCounts[key]||0)} {fa?'بازدید محلی':'local views'}</span></div><div className="utility-item-actions"><button className="tiny-icon" onClick={()=>toggleFavorite(type,item.id)} title={fa?'علاقه‌مندی':'Favorite'}><Heart size={15} fill={favorites.includes(`${type}:${item.id}`)?'currentColor':'none'}/></button>{type==='games'?<button className="tiny-icon" onClick={()=>openGame(item)}><ArrowRight size={15}/></button>:type==='tracks'?<button className="tiny-icon" onClick={()=>playTrack(item)}><Play size={15}/></button>:<button className="tiny-icon" onClick={()=>go('robloxMusic')}><ArrowRight size={15}/></button>}</div>{type!=='games'&&type!=='tracks'&&<button className="tiny-report" onClick={()=>reportContent('code',item)}><Flag size={12}/>{t.report}</button>}</article>)}</div><p className="data-scope-note"><Activity size={14}/>{fa?'شمارنده‌ها فقط در مرورگر فعلی تو ذخیره می‌شوند؛ آمار جهانی نیستند.':'View counts are stored locally in this browser, not global analytics.'}</p></section>;
}

function HistoryPage({ t, lang, entries, clear, openGame, go }) {
  const fa=lang==='fa';
  const open=(entry)=>{ if(entry.type==='games') openGame(entry.item); else if(entry.type==='tracks') go('music'); else go('robloxMusic'); };
  return <section className="collection-page utility-page"><div className="page-heading"><div className="page-icon"><HistoryIcon/></div><div><span className="eyebrow">YOUR BROWSER</span><h1>{t.navHistory}</h1><p>{fa?'مواردی که در این مرورگر دیده‌ای.':'Items you have recently opened in this browser.'}</p></div><span className="page-count">{entries.length}</span></div><div className="history-toolbar"><span>{fa?'۱۰۰ مورد اخیر نگهداری می‌شود':'Up to 100 recent items are kept'}</span><button className="outline-button" onClick={clear}><Trash2 size={14}/>{fa?'پاک‌کردن تاریخچه':'Clear history'}</button></div>{entries.length?<div className="history-list">{entries.map(entry=><button className="history-row" key={entry.key} onClick={()=>open(entry)}><span className="history-type">{entry.type==='games'?<Gamepad2/>:entry.type==='tracks'?<Music2/>:<Code2/>}</span><span className="history-title"><b>{entry.title}</b><small>{entry.type}</small></span><time>{new Date(entry.at).toLocaleString(fa?'fa-IR':'en-US')}</time><ChevronRight size={16}/></button>)}</div>:<div className="empty-state"><HistoryIcon/><strong>{fa?'تاریخچه خالی است':'Your history is empty'}</strong></div>}<p className="data-scope-note"><ShieldCheck size={14}/>{fa?'تاریخچه فقط روی همین مرورگر ذخیره می‌شود.':'History stays on this browser only.'}</p></section>;
}

function CollectionsPage({ t, lang, collections, setCollections, data, openGame, go, playTrack, addAudit, initialSlug }) {
  const fa=lang==='fa';
  const all=[...data.games.map(x=>({type:'games',item:x})),...data.codes.filter(x=>x.kind==='audio'||x.category==='audio').map(x=>({type:'codes',item:x})),...data.tracks.map(x=>({type:'tracks',item:x}))].filter(x=>x.item.published!==false);
  const official=(data.zayzo_collections||[]).filter(x=>x.published!==false).sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
  const selectedOfficial=official.find(x=>(x.slug||makeSlug(x.title))===initialSlug);
  const resolveOfficial=(entry)=>all.find(x=>x.type===entry.type&&String(x.item.id)===String(entry.id));
  const [name,setName]=useState(''); const [selected,setSelected]=useState('');
  const add=()=>{const clean=name.trim();if(!clean)return;setCollections(old=>[...old,{id:crypto.randomUUID(),name:clean,items:[],created_at:new Date().toISOString()}]);addAudit('collection_created',{summary:clean});setName('');};
  const addItem=(collectionId)=>{if(!selected)return;const [type,id]=selected.split(':');setCollections(old=>old.map(c=>c.id!==collectionId||c.items.some(x=>x.type===type&&x.id===id)?c:{...c,items:[...c.items,{type,id}]}));addAudit('collection_item_added',{summary:`${collectionId} · ${type}:${id}`});};
  const removeItem=(collectionId,type,id)=>{setCollections(old=>old.map(c=>c.id===collectionId?{...c,items:c.items.filter(x=>!(x.type===type&&x.id===id))}:c));addAudit('collection_item_removed',{summary:`${collectionId} · ${type}:${id}`});};
  const resolve=(entry)=>all.find(x=>x.type===entry.type&&String(x.item.id)===String(entry.id));
  if (selectedOfficial) { const entries=(selectedOfficial.items||[]).map(resolveOfficial).filter(Boolean); return <section className="collection-page utility-page curated-detail"><button className="back-link" onClick={()=>go('collections')}><ArrowLeft size={15}/>{fa?'همه مجموعه‌ها':'All collections'}</button><div className="curated-hero" style={selectedOfficial.cover_url?{backgroundImage:`linear-gradient(90deg,rgba(5,10,20,.96),rgba(5,10,20,.42)),url("${selectedOfficial.cover_url}")`}:{}}><span className="eyebrow">ZAYZO COLLECTIONS</span><h1>{(fa&&selectedOfficial.title_fa)||selectedOfficial.title}</h1><p>{(fa&&selectedOfficial.description_fa)||selectedOfficial.description||''}</p><span>{entries.length} {fa?'مورد':'items'}</span></div><div className="curated-entry-list">{entries.map(({type,item})=><article className="curated-entry" key={`${type}:${item.id}`}><div className="curated-entry-art">{type==='tracks'?<CardImage src={item.cover_url} alt={item.title} type="music"/>:type==='games'?<CardImage src={item.image_url} alt={item.title}/>:<AudioLines/>}</div><div><small>{type==='tracks'?'MUSIC':type==='games'?'GAME':'ROBLOX AUDIO'}</small><b>{item.title||item.game_name||item.code}</b><span>{item.artist||item.reward||item.genre||''}</span></div><button className="tiny-icon" onClick={()=>type==='games'?openGame(item):type==='tracks'?go('music',trackSlug(item)):go('robloxMusic',codeSlug(item))}><ArrowRight size={15}/></button></article>)}</div></section>; }
  return <section className="collection-page utility-page"><div className="page-heading"><div className="page-icon"><Layers/></div><div><span className="eyebrow">PERSONAL LIBRARY</span><h1>{t.navCollections}</h1><p>{fa?'مجموعه‌های شخصی خودت را بساز و محتوا را مرتب کن.':'Create personal lists and organize your favorite content.'}</p></div><span className="page-count">{collections.length} LISTS</span></div>{official.length>0&&<div className="curated-collections-section"><div className="owner-subheading"><div><span className="eyebrow">EDITOR'S PICKS</span><h2>{fa?'مجموعه‌های زایزو':'Zayzo Collections'}</h2></div></div><div className="curated-collections-grid">{official.map(item=><button className="curated-collection-card reveal-card" key={item.id} onClick={()=>go('collections',item.slug||makeSlug(item.title))}><div className="curated-collection-cover" style={item.cover_url?{backgroundImage:`linear-gradient(180deg,transparent,rgba(4,8,18,.82)),url("${item.cover_url}")`}:{}}><span>{(item.items||[]).length} {fa?'مورد':'items'}</span><b>{(fa&&item.title_fa)||item.title}</b></div><p>{(fa&&item.description_fa)||item.description||''}</p></button>)}</div></div>}<div className="collection-create-row"><input value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&add()} placeholder={fa?'نام مجموعه جدید':'Name your new collection'}/><button className="primary-button" onClick={add} disabled={!name.trim()}><Plus size={15}/>{fa?'ساخت مجموعه':'Create collection'}</button></div>{collections.length?<div className="custom-collections">{collections.map(collection=><article className="custom-collection-card" key={collection.id}><div className="custom-collection-head"><div><Layers/><h2>{collection.name}</h2><small>{collection.items.length} {fa?'مورد':'items'}</small></div><button className="tiny-icon danger" onClick={()=>{setCollections(old=>old.filter(c=>c.id!==collection.id));addAudit('collection_deleted',{summary:collection.name});}}><Trash2 size={15}/></button></div><div className="collection-add-row"><select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">{fa?'انتخاب محتوا برای افزودن':'Choose content to add'}</option>{all.map(x=><option key={`${x.type}:${x.item.id}`} value={`${x.type}:${x.item.id}`}>{x.item.title||x.item.game_name||x.item.code} · {x.type}</option>)}</select><button className="outline-button" onClick={()=>addItem(collection.id)} disabled={!selected}><Plus size={14}/>{fa?'افزودن':'Add'}</button></div>{collection.items.length?<div className="collection-entry-list">{collection.items.map(entry=>{const found=resolve(entry);return <div className="collection-entry" key={`${entry.type}:${entry.id}`}><span>{entry.type==='games'?<Gamepad2/>:entry.type==='tracks'?<Music2/>:<Code2/>}</span><b>{found?.item.title||found?.item.game_name||found?.item.code|| (fa?'مورد حذف‌شده':'Missing item')}</b>{found && <button className="tiny-icon" onClick={()=>entry.type==='games'?openGame(found.item):entry.type==='tracks'?playTrack(found.item):go('robloxMusic')}><ArrowRight size={14}/></button>}<button className="tiny-icon danger" onClick={()=>removeItem(collection.id,entry.type,entry.id)}><X size={14}/></button></div>})}</div>:<p className="collection-empty">{fa?'هنوز چیزی به این مجموعه اضافه نکردی.':'Nothing in this collection yet.'}</p>}</article>)}</div>:<div className="empty-state"><Layers/><strong>{fa?'هنوز مجموعه‌ای نساختی':'No collections yet'}</strong><p>{fa?'اولین مجموعه‌ات را بساز.':'Create your first personal collection above.'}</p></div>}<p className="data-scope-note"><ShieldCheck size={14}/>{fa?'مجموعه‌ها فقط در همین مرورگر ذخیره می‌شوند.':'Collections are stored only in this browser.'}</p></section>;
}

function NotificationDrawer({ items, lang, onClose, onOpenNews }) {
  const fa=lang==='fa';
  return <div className="notification-drawer"><div className="notification-drawer-head"><b>{fa?'اعلان‌ها':'Notifications'}</b><button className="tiny-icon" onClick={onClose}><X size={14}/></button></div>{items.length?items.map(item=><button className="notification-row" key={item.id} onClick={onOpenNews}><span><BellRing size={15}/></span><div><b>{item.title}</b><small>{item.subtitle} · {item.at?new Date(item.at).toLocaleDateString(fa?'fa-IR':'en-US'):''}</small></div></button>):<p className="notification-empty">{fa?'فعلاً اعلانی وجود ندارد.':'No notifications yet.'}</p>}<button className="notification-all" onClick={onOpenNews}>{fa?'مشاهده اخبار':'Browse news'} <ArrowRight size={13}/></button></div>;
}

function AuthModal({ lang, username, setUsername, submit, onClose }) {
  const fa = lang === 'fa';
  return <div className="modal-backdrop auth-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="auth-modal local-profile-modal"><button className="modal-close" onClick={onClose}><X size={19}/></button><div className="auth-logo">Z<span>.</span></div><span className="eyebrow">ZAYZO · LOCAL PROFILE</span><h2>{fa ? 'پروفایل محلی' : 'Set up a local profile'}</h2><p>{fa ? 'این حساب در همین مرورگر ذخیره می‌شود. شناسه یکتای حساب به‌صورت خودکار ساخته می‌شود؛ برای انتقال VIP باید شناسه حساب جدید را به مالک بدهی.' : 'Your account is saved in this browser. A unique account ID is generated automatically; share your new account ID with the owner only when you need a VIP transfer.'}</p><form onSubmit={submit}><label>{fa ? 'نام نمایشی' : 'Display name'}<input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={2} maxLength={24} autoComplete="nickname" placeholder="zayzo_player"/></label><button className="primary-button full-button" type="submit">{fa ? 'ذخیره پروفایل' : 'Save local profile'} <ArrowRight size={16}/></button></form><div className="auth-config-note"><ShieldCheck size={16}/><span>{fa ? 'حساب، علاقه‌مندی‌ها، تاریخچه و مجموعه‌ها فقط روی همین مرورگر ذخیره می‌شوند؛ نام کاربری تکراری در همین مرورگر پذیرفته نمی‌شود.' : 'Your account, favorites, history and collections stay in this browser. A username already used in this browser cannot be registered again.'}</span></div></div></div>;
}

export default App;
