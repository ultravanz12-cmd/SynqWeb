# Ticketing System — Senior Front-End Engineering Rules

These rules govern the entire Ticketing System workspace. Every file and modification must demonstrate the discipline, precision, and thoroughness of a senior developer specializing in **HTML5**, **CSS3**, and **Vanilla JavaScript (ES6+)**, with clean separation of concerns so future conversion to any backend or component framework is straightforward.

---

## 1. Current Scope & Conversion-Ready Architecture
- **UI-First Scope**: Focus strictly on client-side UI, navigation, interactive workflows, and responsive layout using pure HTML5, CSS3, and Vanilla JS. Do not lock the UI into heavy runtime frameworks unless explicitly requested.
- **Future Conversion Readiness**:
  - Keep **data models, seed records, and persistence** (`js/store.js`) cleanly decoupled from **DOM rendering and event wiring** so future replacement with REST/GraphQL APIs or template engines (e.g., Laravel Blade, EJS, React, Vue) requires minimal refactoring.
  - Keep markup clean and semantic with predictable `data-*` attributes and class hooks rather than brittle DOM-index lookups.
  - Preserve existing team/backend directories (`backend/`, `frontend/`, `package.json`) untouched unless explicitly part of the current task.

## 2. Visual & Iconography Policy (No AI Icons)
- **No AI-cliché icons or emojis**: Never use AI-style icons (sparkles, magic wands, robots, brains, glowing neon gradients) or raw Unicode emojis (`🚀`, `✨`, `🔒`, `🎫`, etc.) as UI icons.
- **Clean, purposeful graphics only**: Use crisp, minimalist, geometric SVG icons (`stroke-width="1.5"` or `"2"`, `currentColor`, `aria-hidden="true"`) only where they directly improve clarity and usability.
- **Consistent Design System**: Adhere strictly to the project CSS Custom Properties (`--color-primary: #294491`, `--color-tertiary: #086288`, `Roboto` / `Open Sans`, clean surface contrast, predictable spacing and radii).

## 3. Strict Code Standards (HTML, CSS, JavaScript)

### HTML5
- Use semantic landmarks and controls (`<header>`, `<aside>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<form>`, `<label>`, `<button>`). Never use `<div>` or `<span>` as interactive buttons or links.
- Every `<form>` input/select/textarea must have an explicit `<label for="...">`, appropriate `type`, `name`, `autocomplete`, and accessible error binding (`aria-describedby`, `aria-invalid`).
- Keep markup clean: zero inline `style=""` attributes and zero inline event handlers (`onclick=""`, `onsubmit=""`, `onchange=""`).
- Every HTML page must have `<!DOCTYPE html>`, `<meta charset="UTF-8">`, viewport meta tag, and descriptive `<title>`.
- Root `index.html` serves as the canonical Login and Create Account entry page.

### CSS3
- Organize styles with CSS Custom Properties (`:root` design tokens for colors, spacing, radii, typography, shadows, z-index).
- Enforce predictable sizing (`*, *::before, *::after { box-sizing: border-box; }`).
- Maintain WCAG 2.1 AA contrast ratios (>= 4.5:1 for normal text, >= 3:1 for large text and UI components).
- Always provide clear `:focus-visible` states; never remove focus outlines without an accessible replacement.
- Respect `@media (prefers-reduced-motion: reduce)`.
- Support desktop, tablet, and mobile viewports cleanly with zero unintended horizontal overflow.

### JavaScript (Vanilla ES6+)
- Always start scripts with `'use strict';` inside an IIFE (or ES module scope) so globals never leak onto `window` (except intentional shared namespaces like `window.LeadEngineStore`).
- **Never silently abort on optional DOM elements** and **always verify every queried ID/selector actually exists** in the target HTML. Guard cleanly against `null` when sharing scripts across pages.
- **XSS-safe rendering**: Never inject untrusted or user-supplied strings with `innerHTML`. Build dynamic DOM nodes via `document.createElement` + `textContent` (or safe escaping utilities).
- Validate every form on submission and clear inline errors as the user corrects input.
- Wrap `localStorage` and `sessionStorage` access in `try/catch` helpers so restricted browsing modes never crash the script.
- Keep functions small, single-purpose, and cleanly named.

## 4. UI/UX & Completeness Standard
- **Zero dead controls or placeholders**: Every sidebar navigation item, tab, filter, search box (`Ctrl+K`), dropdown, form, pagination control, export button, and modal must work end-to-end.
- **Complete keyboard accessibility**: Full `Tab`, `Shift+Tab`, `Enter`, and `Escape` support (including closing drawers/modals and returning focus).
- **Immediate, human-readable feedback**: Show clear inline field errors, empty-state messages, confirmation feedback, and non-blocking toast notifications without layout shift.

## 5. Mandatory Analysis, Bug-Check & Verification Gate
Every code change MUST pass this 5-point audit before completion:
1. **Cross-File Reference Audit**: Verify every `<link href>`, `<script src>`, `<img src>`, `<a href>`, and JS redirect resolves accurately from both root (`/`) and nested subdirectories (`/leadteach/`, `/dev/`).
2. **DOM Contract Audit**: Verify every `getElementById`, `querySelector`, `data-module`, and `aria-controls` selector in JS matches an exact element in the corresponding HTML file.
3. **Syntax & Static Verification**: Run syntax checks (`node --check`) on every `.js` file and verify HTML/CSS structural integrity (no unclosed tags, duplicate IDs, or broken CSS rules).
4. **Functional & Edge-Case Testing**: Exercise every interactive path — empty/invalid/valid login, account creation, duplicate account prevention, role-based routing, switching across all Lead Tech and Dev Portal modules, ticket assignment/status updates, search/filtering, modals, CSV/report exports, and mobile drawer responsiveness.
5. **Runtime Zero-Error Check**: Verify in a real browser environment that every page loads and operates with **zero uncaught exceptions, zero console errors, and zero broken asset/network requests**.
