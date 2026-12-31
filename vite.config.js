import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { DEFAULT_SITE_URL } from './site.config.mjs';

function localOwnerSecurityPlugin(pin) {
  const sessions = new Map();
  const attempts = new Map();
  const sessionCookie = 'zayzo_local_owner_session';
  const sessionLifetimeMs = 30 * 60 * 1000;

  const sendJson = (response, status, payload, headers = {}) => {
    response.statusCode = status;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store, max-age=0');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
    response.end(JSON.stringify(payload));
  };

  const isLoopbackRequest = (request, requireOrigin = false) => {
    const host = String(request.headers.host || '');
    const address = String(request.socket.remoteAddress || '');
    let hostname = '';
    try { hostname = new URL(`http://${host}`).hostname; } catch { return false; }
    const localHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
    const localAddress = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
    if (!localHost || !localAddress) return false;
    const origin = String(request.headers.origin || '');
    if (!origin) return !requireOrigin;
    try {
      const parsedOrigin = new URL(origin);
      return ['http:', 'https:'].includes(parsedOrigin.protocol) && parsedOrigin.host === host;
    } catch { return false; }
  };

  const readCookie = (request, name) => {
    const raw = String(request.headers.cookie || '');
    for (const entry of raw.split(';')) {
      const index = entry.indexOf('=');
      if (index < 0) continue;
      if (entry.slice(0, index).trim() === name) return entry.slice(index + 1).trim();
    }
    return '';
  };

  return {
    name: 'zayzo-local-owner-security',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        let pathname = '';
        try { pathname = new URL(request.url || '/', 'http://localhost').pathname; } catch { return next(); }
        if (!['/__zayzo_owner_unlock', '/__zayzo_owner_status'].includes(pathname)) return next();

        if (!isLoopbackRequest(request, pathname === '/__zayzo_owner_unlock')) return sendJson(response, 403, { authorized: false, error: 'Local-only endpoint.' });

        if (pathname === '/__zayzo_owner_status') {
          if (request.method !== 'GET') return sendJson(response, 405, { authorized: false, error: 'Method not allowed.' }, { Allow: 'GET' });
          const token = readCookie(request, sessionCookie);
          const tokenDigest = token ? createHash('sha256').update(token).digest('hex') : '';
          const session = tokenDigest ? sessions.get(tokenDigest) : null;
          if (session && session.expiresAt > Date.now()) return sendJson(response, 200, { authorized: true });
          if (tokenDigest) sessions.delete(tokenDigest);
          return sendJson(response, 401, { authorized: false });
        }

        if (request.method !== 'POST') return sendJson(response, 405, { authorized: false, error: 'Method not allowed.' }, { Allow: 'POST' });
        if (!pin) return sendJson(response, 503, { authorized: false, error: 'Run npm run owner:setup first.' });
        if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          return sendJson(response, 415, { authorized: false, error: 'JSON body required.' });
        }

        const address = String(request.socket.remoteAddress || 'local');
        const now = Date.now();
        let attempt = attempts.get(address);
        if (!attempt || now - attempt.startedAt >= 60_000) attempt = { startedAt: now, count: 0 };
        if (attempt.count >= 5) {
          attempts.set(address, attempt);
          return sendJson(response, 429, { authorized: false, error: 'Too many attempts.' });
        }
        attempt.count += 1;
        attempts.set(address, attempt);

        void (async () => {
          const chunks = [];
          let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size > 2048) {
              sendJson(response, 413, { authorized: false, error: 'Request is too large.' });
              return;
            }
            chunks.push(chunk);
          }

          let supplied = '';
          try { supplied = String(JSON.parse(Buffer.concat(chunks).toString('utf8'))?.pin || ''); }
          catch { sendJson(response, 400, { authorized: false, error: 'Invalid request.' }); return; }

          const expectedDigest = createHash('sha256').update(pin).digest();
          const suppliedDigest = createHash('sha256').update(supplied).digest();
          const valid = supplied.length > 0 && timingSafeEqual(expectedDigest, suppliedDigest);
          if (!valid) { sendJson(response, 401, { authorized: false, error: 'Invalid local key.' }); return; }

          const token = randomBytes(32).toString('base64url');
          const expiresAt = Date.now() + sessionLifetimeMs;
          const tokenDigest = createHash('sha256').update(token).digest('hex');
          sessions.set(tokenDigest, { expiresAt });
          for (const [key, value] of sessions) if (value.expiresAt <= now) sessions.delete(key);
          sendJson(response, 200, { authorized: true, expiresAt }, {
            'Set-Cookie': `${sessionCookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800`,
          });
        })().catch(() => {
          if (!response.headersSent) sendJson(response, 400, { authorized: false, error: 'Invalid request.' });
          else response.destroy();
        });
      });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = String(env.VITE_SITE_URL || process.env.VITE_SITE_URL || '').trim() || DEFAULT_SITE_URL;
  const repository = process.env.GITHUB_REPOSITORY || '';
  let deploymentBase = '/';
  if (process.env.GITHUB_ACTIONS === 'true') {
    try {
      const parsed = siteUrl ? new URL(siteUrl) : null;
      if (parsed && !parsed.hostname.endsWith('github.io')) deploymentBase = '/';
      else if (parsed && parsed.pathname !== '/') deploymentBase = `${parsed.pathname.replace(/\/$/, '')}/`;
      else {
        const repoName = repository.split('/')[1] || '';
        deploymentBase = repoName.endsWith('.github.io') || !repoName ? '/' : `/${repoName}/`;
      }
    } catch {
      const repoName = repository.split('/')[1] || '';
      deploymentBase = repoName.endsWith('.github.io') || !repoName ? '/' : `/${repoName}/`;
    }
  }
  // The local path may be visible in the development bundle, but the PIN is never injected into browser JavaScript.
  const localDevelopment = command === 'serve' && mode === 'development';
  const localOwnerPath = localDevelopment ? (env.ZAYZO_LOCAL_OWNER_PATH || '') : '';
  const localOwnerPin = localDevelopment ? (env.ZAYZO_LOCAL_OWNER_PIN || '') : '';
  return {
    plugins: [react(), localOwnerSecurityPlugin(localOwnerPin)],
    base: deploymentBase,
    envPrefix: ['VITE_SITE_URL'],
    define: {
      'import.meta.env.VITE_SITE_URL': JSON.stringify(siteUrl),
      __ZAYZO_LOCAL_OWNER_PATH__: JSON.stringify(localOwnerPath),
      __ZAYZO_GITHUB_REPO__: JSON.stringify(repository),
    },
    server: { host: '127.0.0.1', strictPort: true, allowedHosts: ['localhost', '127.0.0.1'] },
    preview: { host: '127.0.0.1', strictPort: true, allowedHosts: ['localhost', '127.0.0.1'] },
    build: { sourcemap: false, target: 'es2022' },
  };
});
