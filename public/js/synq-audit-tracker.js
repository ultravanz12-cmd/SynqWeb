/**
 * SynqWeb Universal Activity & Audit Tracker.
 *
 * Loaded on all three authenticated portals (staff portal for Super Admin and
 * Admin, Developer, End User). Records page views, module/tab views,
 * button/link/control clicks, filter and search interactions, form
 * submissions, and graceful sign-out session closing.
 *
 * Events are batched and flushed asynchronously to POST /api/audit/events so
 * tracking never blocks user input or causes layout/network thrashing.
 *
 * Script errors and unhandled promise rejections are sent to
 * POST /api/monitoring/client-errors for the Super Admin's System Monitor
 * (each distinct error once, at most a few per page load).
 */
(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';
    const FLUSH_INTERVAL_MS = 2000;
    const MAX_BATCH = 10;
    const SEARCH_DEBOUNCE_MS = 800;
    const MAX_ERROR_REPORTS = 5;
    const STAFF_ROLES = ['leadtech', 'admin'];

    const queue = [];
    let flushTimer = null;
    let lastModule = '';
    let isFlushing = false;

    function getSession() {
        try {
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_err) {
            return null;
        }
    }

    function detectPortal() {
        const path = window.location.pathname.toLowerCase();
        const session = getSession();
        const role = session && session.role ? session.role : '';
        // The staff portal is shared: report whether a Super Admin or an Admin uses it
        if (path.indexOf('/synqweb/') !== -1) return STAFF_ROLES.indexOf(role) !== -1 ? role : 'leadtech';
        if (path.indexOf('/dev/') !== -1) return 'dev';
        if (path.indexOf('/enduser/') !== -1) return 'enduser';
        return role || 'leadtech';
    }

    function currentModule() {
        const activeView = document.querySelector('.module-view:not([hidden])');
        if (activeView && activeView.id) {
            return activeView.id.replace(/^view-/, '');
        }
        const activeNav = document.querySelector('.nav-item.is-active[data-module]');
        if (activeNav) {
            return activeNav.getAttribute('data-module') || '';
        }
        return window.location.hash.replace(/^#/, '') || 'dashboard';
    }

    function cleanText(raw, maxLen) {
        return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen || 120);
    }

    function labelForElement(el) {
        if (!el) return '';
        const explicit = el.getAttribute('data-audit-label') || el.getAttribute('aria-label') || el.getAttribute('title');
        if (explicit) return cleanText(explicit, 120);
        if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
            if (el.id) {
                const lbl = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
                if (lbl && lbl.textContent) return cleanText(lbl.textContent, 100);
            }
            return cleanText(el.getAttribute('placeholder') || el.name || el.id || el.tagName.toLowerCase(), 100);
        }
        const text = cleanText(el.textContent, 100);
        if (text) return text;
        return cleanText(el.id || el.getAttribute('name') || el.tagName.toLowerCase(), 80);
    }

    function isSensitiveInput(el) {
        if (!el) return false;
        const type = String(el.type || '').toLowerCase();
        const name = String(el.name || el.id || '').toLowerCase();
        return type === 'password' || name.indexOf('password') !== -1 || name.indexOf('secret') !== -1 || name.indexOf('token') !== -1;
    }

    function enqueue(evt) {
        const session = getSession();
        if (!session || !session.token) return;

        queue.push({
            category: evt.category || 'ui',
            action: evt.action || 'ui.click',
            severity: evt.severity || 'info',
            targetType: cleanText(evt.targetType || '', 48),
            targetId: cleanText(evt.targetId || '', 120),
            targetLabel: cleanText(evt.targetLabel || '', 200),
            details: cleanText(evt.details || '', 500),
            metadata: evt.metadata || {},
            portal: detectPortal(),
            path: window.location.pathname + window.location.hash,
            at: new Date().toISOString(),
        });

        if (queue.length >= MAX_BATCH) {
            flush(false);
        } else if (!flushTimer) {
            flushTimer = window.setTimeout(function () {
                flushTimer = null;
                flush(false);
            }, FLUSH_INTERVAL_MS);
        }
    }

    async function flush(useKeepalive) {
        if (!queue.length) return;
        if (isFlushing && !useKeepalive) return;

        const session = getSession();
        if (!session || !session.token) {
            queue.length = 0;
            return;
        }

        const batch = queue.splice(0, 25);
        isFlushing = true;
        try {
            await fetch('/api/audit/events', {
                method: 'POST',
                keepalive: Boolean(useKeepalive),
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + session.token,
                    'X-SynqWeb-Portal': detectPortal(),
                },
                body: JSON.stringify({ events: batch }),
            });
        } catch (_err) {
            // Silently drop telemetry failures to avoid disrupting the UI
        } finally {
            isFlushing = false;
            if (queue.length > 0 && !useKeepalive && !flushTimer) {
                flushTimer = window.setTimeout(function () {
                    flushTimer = null;
                    flush(false);
                }, FLUSH_INTERVAL_MS);
            }
        }
    }

    async function notifyLogout(reason) {
        const session = getSession();
        await flush(true);
        if (!session || (!session.token && !session.sessionId)) return;
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                keepalive: true,
                headers: {
                    'Content-Type': 'application/json',
                    ...(session.token ? { Authorization: 'Bearer ' + session.token } : {}),
                    'X-SynqWeb-Portal': detectPortal(),
                },
                body: JSON.stringify({
                    sessionId: session.sessionId || '',
                    reason: reason || 'manual',
                }),
            });
        } catch (_err) {
            // Best-effort logout logging; always complete sign-out locally
        }
    }

    // ---------------------------------------------------------------------
    // Browser errors for the System Monitor
    // ---------------------------------------------------------------------
    const reportedErrors = new Set();

    function reportClientError(kind, message, detail) {
        const session = getSession();
        const text = cleanText(message, 500);
        if (!session || !session.token || !text) return;
        const key = kind + '|' + text;
        if (reportedErrors.has(key) || reportedErrors.size >= MAX_ERROR_REPORTS) return;
        reportedErrors.add(key);
        fetch('/api/monitoring/client-errors', {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + session.token,
                'X-SynqWeb-Portal': detectPortal(),
            },
            body: JSON.stringify({
                kind: kind,
                message: text,
                detail: String(detail || '').slice(0, 4000),
                // Path and screen only: never the query string
                page: window.location.pathname + window.location.hash,
            }),
        }).catch(function () {
            // Reporting is best effort; never raise a second error
        });
    }

    window.addEventListener('error', function (event) {
        // Failed image or script loads reach here too, without a message
        if (!event.message) return;
        const where = event.filename ? event.filename + ':' + event.lineno + ':' + event.colno : '';
        const stack = event.error && event.error.stack ? String(event.error.stack) : '';
        reportClientError('SCRIPT', event.message, [where, stack].filter(Boolean).join('\n'));
    });

    window.addEventListener('unhandledrejection', function (event) {
        const reason = event.reason;
        const message = reason && reason.message ? reason.message : String(reason);
        reportClientError('PROMISE', message, reason && reason.stack ? String(reason.stack) : '');
    });

    function trackModuleView(modName, trigger) {
        const cleanMod = cleanText(modName, 64);
        if (!cleanMod || cleanMod === lastModule) return;
        lastModule = cleanMod;
        enqueue({
            category: 'navigation',
            action: 'view.module',
            targetType: 'module',
            targetId: cleanMod,
            targetLabel: cleanMod,
            details: 'Viewed module "' + cleanMod + '"' + (trigger ? ' via ' + trigger : '') + '.',
            metadata: { module: cleanMod, trigger: trigger || 'navigation' },
        });
    }

    function initTracking() {
        const session = getSession();
        if (!session || !session.token) return;

        const portal = detectPortal();
        const initialMod = currentModule();
        lastModule = initialMod;

        // 1. Page entry view
        enqueue({
            category: 'navigation',
            action: 'view.page',
            targetType: 'page',
            targetId: portal + ':' + initialMod,
            targetLabel: document.title || window.location.pathname,
            details: 'Opened ' + portal.toUpperCase() + ' portal (' + (document.title || window.location.pathname) + ') on "' + initialMod + '".',
            metadata: {
                portal: portal,
                module: initialMod,
                viewport: window.innerWidth + 'x' + window.innerHeight,
            },
        });

        // 2. Capture every meaningful UI click across the portal
        document.addEventListener('click', function (event) {
            const target = event.target && event.target.closest
                ? event.target.closest('button, a[href], [role="button"], [role="tab"], summary, input[type="checkbox"], input[type="radio"]')
                : null;
            if (!target || target.disabled) return;

            // Sidebar or module-jump clicks record a clean module view + click
            const navMod = target.getAttribute('data-module') || target.getAttribute('data-module-jump');
            if (navMod) {
                trackModuleView(navMod, 'navigation click');
                return;
            }

            // Logout buttons are handled by auth.logout directly; inspecting audit rows shouldn't self-log
            if (
                target.id === 'logout-btn' ||
                target.id === 'topbar-logout-btn' ||
                target.classList.contains('audit-row-trigger')
            ) {
                return;
            }

            const mod = currentModule();
            const label = labelForElement(target);
            const tag = target.tagName.toLowerCase();
            const actionAttr = target.getAttribute('data-action') || '';
            const ticketId = target.getAttribute('data-ticket-id') || '';
            const filterVal = target.getAttribute('data-queue-filter') || target.getAttribute('data-range') || target.getAttribute('data-audit-tab') || '';

            const targetId = ticketId || target.id || actionAttr || filterVal || label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
            const isTabOrFilter = Boolean(filterVal) || target.classList.contains('filter-chip') || target.classList.contains('pill-tab') || target.classList.contains('seg-btn') || target.getAttribute('role') === 'tab';

            enqueue({
                category: 'ui',
                action: isTabOrFilter ? 'ui.filter' : 'ui.click',
                targetType: tag === 'a' ? 'link' : isTabOrFilter ? 'filter' : 'button',
                targetId: targetId,
                targetLabel: label,
                details: (isTabOrFilter ? 'Selected filter/tab "' : 'Clicked "') + label + '" in ' + mod + '.',
                metadata: {
                    module: mod,
                    elementId: target.id || '',
                    tag: tag,
                    dataAction: actionAttr,
                    ticketId: ticketId,
                    checked: tag === 'input' ? Boolean(target.checked) : undefined,
                },
            });
        }, true);

        // 3. Track <select> filter changes
        document.addEventListener('change', function (event) {
            const el = event.target;
            if (!el || el.tagName !== 'SELECT' || isSensitiveInput(el)) return;
            const mod = currentModule();
            const label = labelForElement(el);
            const selectedOption = el.options && el.selectedIndex >= 0 ? cleanText(el.options[el.selectedIndex].textContent, 80) : el.value;
            enqueue({
                category: 'ui',
                action: 'ui.filter',
                targetType: 'select',
                targetId: el.id || el.name || 'select',
                targetLabel: label,
                details: 'Changed "' + label + '" to "' + selectedOption + '" in ' + mod + '.',
                metadata: { module: mod, value: cleanText(el.value, 80), optionLabel: selectedOption },
            });
        }, true);

        // 4. Track search inputs (debounced, never password/sensitive inputs)
        const searchTimers = new WeakMap();
        document.addEventListener('input', function (event) {
            const el = event.target;
            if (!el || el.tagName !== 'INPUT' || isSensitiveInput(el)) return;
            const isSearch = el.type === 'search' || (el.id && el.id.toLowerCase().indexOf('search') !== -1);
            if (!isSearch || el.id === 'audit-search-input' || el.id === 'audit-sessions-search') return;

            const prev = searchTimers.get(el);
            if (prev) window.clearTimeout(prev);

            const timerId = window.setTimeout(function () {
                const query = cleanText(el.value, 100);
                if (!query) return;
                const mod = currentModule();
                const label = labelForElement(el);
                enqueue({
                    category: 'ui',
                    action: 'ui.search',
                    targetType: 'search',
                    targetId: el.id || 'search',
                    targetLabel: label,
                    details: 'Searched "' + query + '" in ' + mod + '.',
                    metadata: { module: mod, query: query },
                });
            }, SEARCH_DEBOUNCE_MS);
            searchTimers.set(el, timerId);
        }, true);

        // 5. Track form submissions (ID/module only — zero sensitive field values)
        document.addEventListener('submit', function (event) {
            const form = event.target;
            if (!form || form.tagName !== 'FORM') return;
            const mod = currentModule();
            const formLabel = form.getAttribute('aria-label') || form.id || 'form';
            enqueue({
                category: 'ui',
                action: 'ui.submit',
                targetType: 'form',
                targetId: form.id || 'form',
                targetLabel: cleanText(formLabel, 120),
                details: 'Submitted form "' + cleanText(formLabel, 80) + '" in ' + mod + '.',
                metadata: { module: mod, formId: form.id || '' },
            });
        }, true);

        // 6. Track hash / history module changes
        window.addEventListener('hashchange', function () {
            const mod = window.location.hash.replace(/^#/, '');
            if (mod) trackModuleView(mod, 'hash navigation');
        });

        // 7. Flush pending events reliably when leaving or hiding tab
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') {
                flush(true);
            }
        });
        window.addEventListener('pagehide', function () {
            flush(true);
        });
    }

    window.SynqAudit = Object.freeze({
        track: enqueue,
        trackModule: trackModuleView,
        flush: flush,
        notifyLogout: notifyLogout,
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTracking);
    } else {
        initTracking();
    }
})();
