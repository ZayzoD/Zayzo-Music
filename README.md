# Zayzo Music v1.8.0 — local project edition

A bilingual (English / Persian RTL) Roblox discovery and music site. The React + Vite structure, public JSON content model and GitHub Pages deployment are preserved. Owner Studio runs only on the local Vite development server. It edits browser-local drafts; the owner exports JSON files and replaces them manually in GitHub while signed in to the repository owner's account. GitHub Actions only validates and deploys committed repository content.

## What is included

- Five visual themes: Obsidian, Amethyst, Aurora, Ember and Paper, alongside Glass, Dark and Ice.
- Five graphics quality levels (Low, Medium, High, Very High and Ultra) are available from Appearance. The enhanced WebGL hero layer is isolated to Very High and Ultra.
- Responsive desktop, tablet and mobile layouts, including compact navigation and a floating music player.
- Dedicated, crawlable pages for published Roblox audio IDs, music tracks, news stories, games and Zayzo Collections.
- Build-time SEO: crawlable HTML detail pages, unique titles/descriptions, canonical links, Open Graph metadata, structured data, sitemap and robots.txt. VIP-only records are excluded from public detail pages and sitemap entries.
- Zayzo Collections managed in Owner Studio: create, edit, publish, reorder and feature collections.
- Owner-managed song-request form. Visitors are sent to the contact channel configured by the owner.
- Owner-side sorting and bulk editing for games, audio IDs and tracks.
- SEO Control Center with global defaults and per-record metadata.
- Media & Site Health scanner and browser-local revision history with restore-to-draft.
- Music playback queue with add, play selected, reorder, remove and automatic next-track playback.
- Trending based on editorial picks and browser-local views. Local views are not presented as global analytics.
- Zayzo Verified labels for audio IDs, set and dated by the owner.
- Manual `site.json` and `vip.json` exports for backup and publishing.

## Owner Studio — local only

The published website does not expose an owner route or render Owner Studio. The Owner Studio UI is guarded by Vite's development-only flag and is removed from the production build. A direct `/owner/` request on the published site returns to the home page.

From `Zayzo-Music-v1.8-Resonance-Graphics/Zayzo-Music-v1.4/zayzo-music` on your own computer, run:

```powershell
npm.cmd ci
npm.cmd run owner:setup
npm.cmd run dev
```

The setup command generates a random local route and key and writes them to `.env.local`, which is ignored by Git. It prints a URL beginning with `http://127.0.0.1:5173/`; open that URL and enter the key. Restart the dev server after changing the key or route.

Security details:

- Vite binds to `127.0.0.1` by default. The owner console is not exposed as a network service.
- The PIN is read by the Vite server and is not embedded in browser JavaScript.
- Unlock requests are accepted only from a loopback connection with a same-origin request. Failed attempts are rate-limited to five per minute.
- A successful unlock creates an HttpOnly, SameSite=Strict cookie valid for 30 minutes. The authorization is checked by the local dev server.
- The PIN and route belong only in the ignored `.env.local` file. Never commit or share that file.

This protects the development-only console from being published or casually exposed over the network. It is not a separate secure account system against someone who already controls your computer or browser session.

## Manual backup and publishing

1. In Owner Studio, open **Backup & manual publishing** and download both `site.json` and `vip.json`. Keep copies on your computer before replacing anything.
2. Open the repository folder `Zayzo-Music-v1.8-Resonance-Graphics/Zayzo-Music-v1.4/zayzo-music/public/data` on GitHub.
3. Upload the two exported files with their original names, replace the existing files, review the diff and commit to `main` while signed in to the authorized GitHub account.
4. GitHub Actions validates the JSON and builds/deploys the site from the committed `main` branch.

No GitHub token or password is requested by the website, stored in browser code or sent by the Owner Studio. The old Issue-based owner publishing workflow and its processor have been removed. Community suggestion forms and VIP order review still use GitHub Issues as separate existing features; these issues may be public, so do not include passwords, payment credentials or other sensitive information in them.

## Song requests and GitHub-only limitations

The song-request form prepares a message and opens the owner contact link selected in Owner Studio. The static site does not silently collect private messages. Community suggestions and VIP orders continue to use GitHub Issues.

GitHub Pages is static hosting, not a private application server. Every file under `public/`, including `public/data/vip.json`, is publicly fetchable. Do not put bank credentials, passwords, private identifiers or other confidential information in public JSON. The VIP membership check is performed in client-side code; a user who controls their browser can modify client behavior. This setup does not provide server-side authentication, private file delivery or DRM. A private backend would be required for those guarantees.

## Production URL configuration

The current production URL is defined once in `site.config.mjs`. The Vite config, client-side canonical handling and SEO generator use that value by default. `VITE_SITE_URL` may be supplied as an explicit build override, but do not change the default until a domain migration is approved and configured.

## GitHub Pages deployment

The repository layout remains:

- `.github/workflows/deploy.yml` at the repository root.
- The application under `Zayzo-Music-v1.8-Resonance-Graphics/Zayzo-Music-v1.4/zayzo-music/`.
- Public content under `Zayzo-Music-v1.8-Resonance-Graphics/Zayzo-Music-v1.4/zayzo-music/public/data/`.

The deploy workflow has read-only content permissions during build. Only the deploy job receives the Pages and OIDC permissions it needs, and deployment is restricted to `main`. Pull requests can run validation/build without receiving deploy permissions.

## Content and media

- The public data format remains `public/data/site.json` and `public/data/vip.json`.
- Images are resized/compressed in the browser before they are added to the draft.
- Audio files placed in `public/audio/` are public. The three referenced MP3 files must still be supplied; run `npm run check:assets` to identify missing local files. Only publish audio you own or have permission to distribute.
- Revision history, activity logs and working drafts are browser-local by design; they are not cross-device backups. Export the JSON files regularly.
- A hidden download button does not make a public audio URL private. VIP UI gating is not a substitute for private file storage.

## Validation

From `Zayzo-Music-v1.8-Resonance-Graphics/Zayzo-Music-v1.4/zayzo-music`:

```powershell
npm.cmd run check:syntax
npm.cmd run validate:content
npm.cmd run check:assets
npm.cmd run build
```

The GitHub workflow repeats JSON validation and the production build before deployment. Review every exported JSON diff before committing it.


## Clean GitHub repository layout

The repository root is the Vite application root. Do not upload the outer ZIP wrapper or the old audit/backup folders. Keep `src/`, `public/`, `scripts/`, `index.html`, `package.json`, `package-lock.json`, and the root `.github/workflows/deploy.yml` together.

## Audio-code data and Owner Studio export

The 96 audio-code records are stored in `public/data/site.json` under the top-level `codes` array. The existing 15 records were refreshed from the supplied code file and 81 additional records were added. The Owner Studio's **site.json export** calls `safePublicData(data)` and therefore includes `codes`; there is no separate song-code JSON export required. After editing content in Owner Studio, export `site.json` and replace `public/data/site.json` in the repository with that downloaded file. `vip.json` is a separate export for membership data.

The supplied records' `published`, `active`, `download_enabled`, and `vip_required` flags have been preserved. A record marked `download_enabled: false` remains in the dataset but is not necessarily downloadable through the site's download flow.

## Local commands

```bash
npm ci
npm run check:syntax
npm run validate:content
npm run build
npm run dev
```

Node.js 22 or newer is recommended. Never commit `.env` or real credentials; configure deployment secrets only when the application explicitly requires them.
