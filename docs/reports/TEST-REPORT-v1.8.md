# Zayzo Music v1.8 — Interactive Graphics Upgrade

## Scope
- Preserved the five existing graphics options and their stored values. Low, Medium, and High remain unchanged.
- Added a dedicated interactive WebGL music atmosphere for Very High and Ultra.
- Replaced the old decorative orb/ring stack in the home hero with a layered glass audio-console centerpiece.
- Added a flowing particle field and animated signal ribbons. Particles disperse and shrink around the pointer, then smoothly return to their home positions.
- Added a restrained audio-state response based on the existing player-playing state.
- Reworked the cursor trail into a smooth, layered light trace with a crisp core, soft halo, and natural fade.
- Added responsive quality caps, reduced-motion handling, visibility/viewport pausing, and cleanup of WebGL resources.

## Implementation
- `src/visualEngine.js` — custom WebGL renderer using GLSL shaders and GPU point rendering; the existing GSAP setup remains in place and no extra runtime dependency was added.
- `src/App.jsx` — mounts the renderer only on the home page at Very High or Ultra, passes the current playback state, and upgrades the cursor trail.
- `src/styles.css` — glass audio console, signal bars, layered lighting, and responsive styling.
- `package.json` / `package-lock.json` — version 1.8.0.

## Checks completed
- `node --check src/visualEngine.js` — passed.
- Node syntax checks for `githubStore.js`, `i18n.js`, and `vite.config.js` — passed.
- `npm run validate:content` — passed.
- JSX transpilation diagnostics — see accompanying test output; no syntax diagnostics.
- CSS parser validation — passed.

## Not completed
- Full Vite production build and browser-based visual/performance QA were not completed in this environment. `npm ci` timed out while attempting to install dependencies.
- No claim is made that the visual result has been verified across real devices or GPUs.
- No GitHub repository changes or deployment were made.

## Notes
- GitHub Pages can serve this client-side WebGL experience; it does not require a custom backend.
- WebGL availability and GPU performance vary by browser/device. If WebGL initialization fails, the page retains its glass centerpiece and normal UI without the particle layer.
