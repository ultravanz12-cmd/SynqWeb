# Frontend Assets

Static client assets for the Lead Engine ticketing system. Express serves this
directory at the site root; the page markup itself lives in `../views` as EJS
templates.

```
frontend/
├── css/
│   ├── style.css               # Auth screen design system + login layout
│   └── dashboard.css           # App shell, lead portal, dev portal, components
├── js/
│   ├── store.js                # Data layer: seed state, persistence, auth helpers
│   └── login.js                # Auth page controller (validation, demo sign-in)
├── assets/
│   ├── login-illustration.svg
│   └── logo.png                # Reserved brand mark
├── leadteach/
│   └── dashboard.js            # Lead portal controller: tickets, triage, team, SLA, audit
├── dev/
│   └── dev-dashboard.js        # Dev portal controller: queue, active, history, profile
└── legacy/
    └── tailwind/
        ├── input.css           # Legacy Tailwind source (not used by current pages)
        └── styles.css          # Generated build output (gitignored, not referenced)
```

## Layering

- **Data** lives in `js/store.js` and is exposed as `window.LeadEngineStore`.
  It owns the seed records, localStorage/sessionStorage access, authentication
  helpers, and audit logging. UI code never reads storage directly.
- **Page controllers** (`js/login.js`, `leadteach/dashboard.js`,
  `dev/dev-dashboard.js`) handle DOM rendering and events only. The markup they
  target is server-rendered from `views/`.
- **Styles** are separated by surface: `style.css` for the auth entry,
  `dashboard.css` for both authenticated portals. Shared tokens live in
  `:root` in each stylesheet.

## URL resolution

`backend/app.js` serves this directory at the site root, so URL-relative
references from the rendered pages (`css/style.css`, `../js/store.js`,
`dashboard.js`) resolve without changes. `/frontend/...` remains mounted as an
alias for older asset links.

## Adding a page or component

1. Add the markup to the matching template in `../views` and register a route in
   `backend/routes/page_routes.js`.
2. Add page-specific CSS to `dashboard.css` and page logic to the matching
   controller; shared data helpers belong in `js/store.js`.
3. Use `data-*` hooks and element IDs that exist in the rendered markup. Keep
   scripts inside a `'use strict'` IIFE and build dynamic rows with
   `createElement`/`textContent`.
4. Update this tree and `views/README.md` when adding files.

## Legacy Tailwind

The Tailwind pipeline is kept only for reference. Current pages use the
hand-written stylesheets and do not load the generated utility CSS. The npm
`build:css` / `watch:css` scripts point at `frontend/legacy/tailwind/`.
