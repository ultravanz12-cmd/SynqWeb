# EJS Views

Server-rendered page templates for the Lead Engine ticketing system. Express
uses EJS as its view engine (`backend/app.js`), renders pages through
`backend/routes/page_routes.js`, and reads chrome/nav data from
`backend/config/portal_views.js`.

```
views/
├── index.ejs                   # Sign-in page (GET / and /index.html)
├── login.ejs                   # Legacy redirect → index.html (GET /login.html)
├── dashboard.ejs               # Legacy redirect → leadteach/dashboard.html
├── leadteach/
│   └── dashboard.ejs           # Lead engineer portal (GET /leadteach/dashboard.html)
├── dev/
│   └── dev-dashboard.ejs       # Developer portal (GET /dev/dev-dashboard.html)
└── partials/
    ├── head.ejs                # <head>, fonts, stylesheet and deferred scripts
    ├── portal-sidebar.ejs      # Shared portal sidebar, nav loop, account menu
    ├── portal-topbar.ejs       # Shared portal topbar, search, alerts, profile
    └── portal-overlays.ejs     # Shared modal shell + toast stack
```

## Local rendering contract

- `head.ejs` expects `title`, `description`, `stylesheet`, `scripts`
  (`[{ src }]`) and optionally `refresh` (`{ url }`) for redirect shims.
- `portal-sidebar.ejs` expects `sidebar`: `label`, `brandSub`, `navLabel`,
  `activeModule`, `items[]` (`module`, `label`, `icon`, optional `badge`),
  `user` and `menu`.
- `portal-topbar.ejs` expects `topbar`: breadcrumb labels, search copy, alert
  title, feature flags (`filterButton`, `primaryButton`, `statusPill`,
  `searchButton`) and `profile`.
- `portal-overlays.ejs` expects `modal.prefix` (`lead` or `dev`).
- The portal templates expect the full portal object from
  `backend/config/portal_views.js`. Auth and redirect pages use their own export
  from the same module.

## Rules

- Escape by default with `<%= %>`. Use `<%- %>` only for `include()` calls.
- Pass all route data through `res.render()` locals; do not read storage or
  environment variables in a template.
- Keep CSS, client JavaScript and images in `frontend/`. Templates reference
  them by URL (`../css/dashboard.css`, `../js/store.js`) so the original page
  URLs can render unchanged.
- Browser controllers own module content and interactions; templates own the
  initial markup and shared chrome.

## Adding a page

1. Add the template under `views/` (role folders mirror the URL path).
2. Add a `router.get()` handler in `backend/routes/page_routes.js` that calls
   `res.render()` with data from `backend/config/portal_views.js` or route
   locals.
3. Keep existing URL paths when relocating a static page so bookmarks and
   relative asset URLs keep working.
