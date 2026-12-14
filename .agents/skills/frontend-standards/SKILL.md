---
name: frontend-standards
description: Frontend component, HTML5, CSS3, and Vanilla JS SOP for SynqWeb. Enforces AGENTS.md visual, accessibility, security, and code quality rules across public/ and frontend/.
---

# Frontend Component & UI SOP

All changes under `public/` and `frontend/` MUST follow these rules without exception.

## 1. Visual & Iconography Policy

- **No AI-style icons or emojis**: Never use sparkles, stars, magic wands, robots, brains, glowing neon gradients, or Unicode emojis (`🚀`, `✨`, `🔒`, `🎫`, etc.) as UI icons.
- **Minimalist SVG only**: Use crisp geometric SVG icons with uniform stroke width (`1.5px` or `2px`) and `currentColor`, only when they directly aid usability.
- **Typography first**: Prefer clean, well-aligned text labels over decorative icons.

## 2. HTML5 Standards

- Use semantic elements (`<header>`, `<main>`, `<section>`, `<nav>`, `<form>`, `<label>`, `<button>`).
- Never use `<div>` or `<span>` as clickable buttons.
- Every form input MUST have an explicit `<label for="...">`, `type`, `name`, `autocomplete`, `aria-describedby`, and `aria-invalid` error binding.
- Zero inline `style=""` attributes and zero inline event handlers (`onclick=""`, `onsubmit=""`).
- Every page MUST include `<meta charset="UTF-8">`, viewport meta tag, and a meaningful `<title>`.

## 3. CSS3 Standards

- Use `:root` CSS Custom Properties for colors, spacing, radii, typography, and shadows.
- Start stylesheets with `*, *::before, *::after { box-sizing: border-box; }`.
- Maintain WCAG 2.1 AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text/UI).
- Provide visible `:focus-visible` states; never remove outlines without a replacement.
- Respect `@media (prefers-reduced-motion: reduce)` for transitions and animations.
- **Mandatory Responsive Design**: Every view, grid, form, modal, and table MUST work across desktop (`>= 1200px`), tablet (`768px–1180px`), and mobile (`<= 600px`) with zero horizontal page overflow (`minmax(0, 1fr)`, `flex-wrap: wrap`, scrollable `.table-wrap`, `max-height: 90dvh` modals, collapsible mobile sidebar below `900px`).

## 4. Vanilla JavaScript (ES6+) Standards

- Always include `'use strict';` inside an IIFE or ES module scope; never pollute `window`.
- Cache DOM references once at init and guard against `null` before attaching listeners (optional elements must not abort required form initialization).
- **XSS prevention**: Never assign untrusted or user-supplied strings to `innerHTML`; use `textContent` or `document.createElement`.
- Validate all user input on submit and clear errors on user correction without layout shifts.
- Keep functions small, single-purpose, and explicitly handle errors.

## 5. UI Smoothness & Rendering Performance

- Debounce high-frequency input handlers (search, live filtering) to avoid redundant DOM work.
- Batch multi-row or list DOM insertions with `DocumentFragment` instead of mutating the DOM inside loops.
- Avoid forced synchronous layouts (interleaving DOM reads like `offsetHeight` with style writes) and keep scroll containers smooth (`overscroll-behavior`, GPU-friendly `transform`/`opacity` transitions).

