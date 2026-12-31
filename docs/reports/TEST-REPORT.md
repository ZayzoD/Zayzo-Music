# Zayzo Music 1.6.2 — security maintenance report

## Scope

- Kept the React + Vite + GitHub Pages architecture, site content JSON, music/audio features, suggestion workflow, VIP order review and local backup/export controls.
- Removed public `/owner/` route access. Owner Studio is rendered only in `import.meta.env.DEV`; production route resolution does not recognize the owner route and redirects a direct `/owner/` request to the site root.
- Moved local key verification to a Vite development-server middleware. The key is not defined in or sent to browser JavaScript. Unlock requires a loopback connection and an exact same-origin `Origin` header, limits attempts to five per minute, limits request size, and uses constant-time digest comparison.
- Session tokens are random, held in an HttpOnly, SameSite=Strict cookie for 30 minutes, and stored as SHA-256 digests in server memory. The dev server binds to `127.0.0.1`; preview is also loopback-bound.
- Removed the Issue-triggered owner-sync workflow, the processor script and the frontend URL builder for owner-sync issues. The older local pending-sync queue is cleared at startup. Suggestion and VIP order Issues remain separate features.
- Restored the existing local `vip.json` draft when the owner console refreshes. Refresh now reports an unavailable data file separately instead of accidentally hiding one failed fetch when the other file has a local draft.
- Preserved manual `site.json` and `vip.json` export and direct GitHub upload-folder workflow.
- Reduced GitHub Actions permissions to read-only for build and granted Pages/OIDC permissions only to the deploy job; deployment is restricted to `main`.

## Checks performed

- `npm run check:syntax` — passed.
- `npm run validate:content` — passed. The JSON files parsed and validated against the existing content checks.
- TypeScript JSX parser/transpiler check for `src/App.jsx` — passed.
- `deploy.yml` YAML parse — passed.
- Local owner middleware harness — passed for cross-origin rejection, non-loopback rejection, invalid/correct key handling, session cookie attributes, session lookup, process-local sessions, rate limiting and oversized request rejection.
- `npm run check:assets` — reports three referenced MP3 files missing from the supplied archive: `ZayzoMusic - MeanGirls ( Slowed ).mp3`, `ZayzoMusic - Make it.mp3`, and `ZayzoMusic - Hades.mp3`. These files were not present in the input archive and were not fabricated.
- Full Vite production build — not verified in this environment. `npm ci` could not download packages because the npm registry connection failed with `EAI_AGAIN`; this is an environment/network limitation, not a confirmed build error in the project.

## Static-hosting security limit

GitHub Pages serves files publicly. In particular, anything placed in `public/data/vip.json` is downloadable, and client-side VIP checks can be modified by a visitor controlling their browser. This release secures the Owner Studio and removes the public owner-publishing workflow; it does not turn GitHub Pages into server-side authentication or private media storage. Those guarantees require a private backend.
