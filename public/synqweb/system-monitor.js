/**
 * System Monitor (Super Admin): errors and health of SynqWeb itself.
 *
 *   GET   /api/monitoring/overview      app + database health and counts
 *   GET   /api/monitoring/errors        open / resolved errors, paginated
 *   PATCH /api/monitoring/errors/:id    { resolved: true | false }
 *
 * Loads only while the view is open, and refreshes the overview every minute
 * while it stays open and the browser tab is visible.
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const PAGE_SIZE = 25;
    const REFRESH_MS = 60 * 1000;
    const SEARCH_DEBOUNCE_MS = 250;
    const ROLE_NAMES = { leadtech: 'Super Admin', admin: 'Admin', dev: 'Developer', enduser: 'End User' };
    const SOURCE_NAMES = { server: 'Server', client: 'Browser' };

    function byId(id) {
        return document.getElementById(id);
    }

    function setText(id, value) {
        const node = byId(id);
        if (node) node.textContent = value;
    }

    function formatUptime(seconds) {
        const mins = Math.floor(seconds / 60);
        if (mins < 60) return Math.max(1, mins) + 'm';
        const hours = Math.floor(mins / 60);
        if (hours < 48) return hours + 'h ' + (mins % 60) + 'm';
        return Math.floor(hours / 24) + 'd ' + (hours % 24) + 'h';
    }

    function whereText(item) {
        if (item.source === 'server') {
            return [item.method, item.path, item.statusCode ? String(item.statusCode) : ''].filter(Boolean).join(' ');
        }
        return [item.method, item.path].filter(Boolean).join(' on ');
    }

    function whoText(item) {
        if (!item.userName && !item.userRole) return 'Not signed in';
        const role = ROLE_NAMES[item.userRole] || item.userRole || '';
        return item.userName ? item.userName + (role ? ' (' + role + ')' : '') : role;
    }

    function initSystemMonitor() {
        const view = byId('view-system-monitor');
        if (!view) return;
        const session = T.getSession();
        if (!session || session.role !== 'leadtech') return;

        const dom = {
            banner: byId('monitor-banner'),
            checkedAt: byId('monitor-checked-at'),
            refresh: byId('monitor-refresh-btn'),
            body: byId('monitor-errors-body'),
            tabs: Array.from(view.querySelectorAll('[data-monitor-status]')),
            source: byId('monitor-source-filter'),
            search: byId('monitor-search'),
            pager: byId('monitor-pager'),
            prev: byId('monitor-prev'),
            next: byId('monitor-next'),
            pageLabel: byId('monitor-page-label'),
            modal: byId('monitor-error-modal'),
            modalToggle: byId('monitor-error-toggle'),
            modalError: byId('monitor-error-form-error')
        };
        const state = {
            status: 'open',
            source: '',
            query: '',
            page: 1,
            totalPages: 1,
            items: [],
            current: null,
            busy: false,
            timer: null,
            listRequest: 0
        };

        function showBanner(message) {
            if (!dom.banner) return;
            dom.banner.textContent = message || '';
            dom.banner.hidden = !message;
        }

        // ------------------------------------------------------------------
        // Overview: KPI cards and activity numbers
        // ------------------------------------------------------------------
        function renderOverview(data) {
            const errors = data.errors || {};
            const app = data.app || {};
            const db = data.database || {};

            setText('monitor-kpi-open', String(errors.open !== undefined ? errors.open : '–'));
            setText('monitor-kpi-open-sub', errors.open
                ? (errors.openServer || 0) + ' server, ' + (errors.openClient || 0) + ' browser, ' +
                  T.plural(errors.openOccurrences || 0, 'occurrence')
                : 'Nothing needs attention');
            setText('monitor-kpi-recent', String(errors.seenLast24h !== undefined ? errors.seenLast24h : '–'));
            setText('monitor-kpi-recent-sub', errors.lastErrorAt
                ? 'Last error ' + T.timeAgo(errors.lastErrorAt)
                : 'No errors recorded');

            setText('monitor-kpi-app', 'Running');
            setText('monitor-kpi-app-sub', 'Up ' + formatUptime(app.uptimeSeconds || 0) + ', ' +
                (app.memoryRssMb || 0) + ' MB memory, Node ' + (app.nodeVersion || ''));

            const dbUp = db.status === 'connected';
            const dbValue = byId('monitor-kpi-db');
            if (dbValue) {
                dbValue.textContent = dbUp ? 'Connected' : (db.status === 'standby' ? 'Not configured' : 'Unavailable');
                dbValue.classList.toggle('text-danger', !dbUp);
                dbValue.classList.toggle('text-success', dbUp);
            }
            setText('monitor-kpi-db-sub', dbUp
                ? 'Responds in ' + (db.latencyMs !== null && db.latencyMs !== undefined ? db.latencyMs : '?') + ' ms'
                : (db.error || 'The database is not answering.'));

            setText('monitor-stat-sessions', data.activeSessions !== undefined ? String(data.activeSessions) : '–');
            setText('monitor-stat-accounts', accountsText(data.accounts));
            const tickets = data.tickets || {};
            setText('monitor-stat-open-tickets', tickets.open !== undefined ? String(tickets.open) : '–');
            setText('monitor-stat-active-tickets', tickets.active !== undefined ? String(tickets.active) : '–');
            setText('monitor-stat-overdue', tickets.overdue !== undefined
                ? tickets.overdue + (tickets.critical ? ' (' + tickets.critical + ' critical open)' : '')
                : '–');
            const audit = data.audit24h || {};
            setText('monitor-stat-audit', audit.warning !== undefined
                ? (audit.warning || 0) + ' warnings, ' + (audit.critical || 0) + ' critical'
                : '–');

            if (dom.checkedAt) dom.checkedAt.textContent = 'Checked ' + T.formatDateTime(data.checkedAt);
        }

        function accountsText(accounts) {
            if (!accounts) return '–';
            const parts = ['leadtech', 'admin', 'dev', 'enduser']
                .filter(function (role) { return accounts[role]; })
                .map(function (role) {
                    const entry = accounts[role];
                    return (entry.active || 0) + ' ' + ROLE_NAMES[role] + (entry.disabled ? ' (+' + entry.disabled + ' disabled)' : '');
                });
            return parts.length ? parts.join(', ') : 'None';
        }

        async function loadOverview() {
            try {
                renderOverview(await T.api('/api/monitoring/overview'));
                showBanner('');
            } catch (err) {
                showBanner('Could not check the system: ' + err.message);
                setText('monitor-kpi-app', err.status === 0 ? 'Unreachable' : 'Error');
                setText('monitor-kpi-app-sub', err.message);
            }
        }

        // ------------------------------------------------------------------
        // Error list
        // ------------------------------------------------------------------
        function buildRow(item) {
            const tr = document.createElement('tr');

            const seen = T.el('td');
            const when = T.el('div', 'cell-primary', T.timeAgo(item.lastSeenAt));
            when.title = T.formatDateTime(item.lastSeenAt);
            seen.appendChild(when);
            seen.appendChild(T.el('div', 'cell-secondary', T.formatDateTime(item.lastSeenAt)));
            tr.appendChild(seen);

            const source = T.el('td');
            source.appendChild(T.el('span',
                item.source === 'server' ? 'badge badge--danger-soft' : 'badge badge--warning-soft',
                SOURCE_NAMES[item.source] || item.source));
            tr.appendChild(source);

            const message = T.el('td', 'monitor-table__message');
            message.appendChild(T.el('div', 'cell-primary', item.message));
            const where = whereText(item);
            if (where) message.appendChild(T.el('div', 'cell-secondary cell-mono', where));
            if (item.resolvedAt) {
                message.appendChild(T.el('div', 'cell-secondary text-success',
                    'Resolved ' + T.timeAgo(item.resolvedAt) + (item.resolvedByName ? ' by ' + item.resolvedByName : '')));
            }
            tr.appendChild(message);

            tr.appendChild(T.el('td', null, whoText(item)));
            tr.appendChild(T.el('td', 'text-medium', String(item.occurrences)));

            const actions = T.el('td');
            const group = T.el('div', 'btn-group');
            group.appendChild(T.button('Details', 'btn btn--outline btn--xs', {
                'data-monitor-action': 'details',
                'data-error-id': item.id,
                'aria-label': 'Details for error: ' + item.message.slice(0, 80)
            }));
            group.appendChild(T.button(item.resolvedAt ? 'Reopen' : 'Resolve', 'btn btn--outline btn--xs', {
                'data-monitor-action': 'toggle',
                'data-error-id': item.id,
                'aria-label': (item.resolvedAt ? 'Reopen' : 'Mark resolved') + ': ' + item.message.slice(0, 80)
            }));
            actions.appendChild(group);
            tr.appendChild(actions);
            return tr;
        }

        function emptyMessage() {
            if (state.query || state.source) return 'No errors match these filters.';
            if (state.status === 'open') return 'No open errors. SynqWeb is running without recorded problems.';
            if (state.status === 'resolved') return 'No resolved errors yet.';
            return 'No errors have been recorded.';
        }

        function renderErrors() {
            if (!dom.body) return;
            const fragment = document.createDocumentFragment();
            if (!state.items.length) {
                fragment.appendChild(T.emptyRow(6, emptyMessage()));
            } else {
                state.items.forEach(function (item) { fragment.appendChild(buildRow(item)); });
            }
            dom.body.textContent = '';
            dom.body.appendChild(fragment);

            if (dom.pager) dom.pager.hidden = state.totalPages <= 1;
            if (dom.pageLabel) dom.pageLabel.textContent = 'Page ' + state.page + ' of ' + state.totalPages;
            if (dom.prev) dom.prev.disabled = state.page <= 1;
            if (dom.next) dom.next.disabled = state.page >= state.totalPages;
        }

        async function loadErrors() {
            const requestId = ++state.listRequest;
            const params = new URLSearchParams({ status: state.status, page: String(state.page), limit: String(PAGE_SIZE) });
            if (state.source) params.set('source', state.source);
            if (state.query) params.set('q', state.query);
            if (dom.body) dom.body.setAttribute('aria-busy', 'true');
            try {
                const data = await T.api('/api/monitoring/errors?' + params.toString());
                // A newer filter change started while this one loaded
                if (requestId !== state.listRequest) return;
                state.items = Array.isArray(data.errors) ? data.errors : [];
                state.totalPages = (data.pagination && data.pagination.totalPages) || 1;
                if (state.page > state.totalPages) {
                    state.page = state.totalPages;
                    loadErrors();
                    return;
                }
                renderErrors();
            } catch (err) {
                if (requestId !== state.listRequest) return;
                state.items = [];
                if (dom.body) {
                    dom.body.textContent = '';
                    dom.body.appendChild(T.emptyRow(6, 'Could not load errors: ' + err.message));
                }
                if (dom.pager) dom.pager.hidden = true;
            } finally {
                if (requestId === state.listRequest && dom.body) dom.body.removeAttribute('aria-busy');
            }
        }

        function refreshAll() {
            loadOverview();
            loadErrors();
        }

        // ------------------------------------------------------------------
        // Details dialog and resolve / reopen
        // ------------------------------------------------------------------
        function findItem(id) {
            return state.items.find(function (item) { return item.id === id; }) || null;
        }

        function openDetails(item, opener) {
            if (!dom.modal) return;
            state.current = item;
            setText('monitor-error-message', item.message);
            setText('monitor-error-status', item.resolvedAt
                ? 'Resolved ' + T.formatDateTime(item.resolvedAt) + (item.resolvedByName ? ' by ' + item.resolvedByName : '')
                : 'Open');
            setText('monitor-error-source', SOURCE_NAMES[item.source] || item.source);
            setText('monitor-error-request', whereText(item) || '–');
            setText('monitor-error-count', String(item.occurrences));
            setText('monitor-error-first', T.formatDateTime(item.firstSeenAt));
            setText('monitor-error-last', T.formatDateTime(item.lastSeenAt));
            setText('monitor-error-user', whoText(item) + (item.portal ? ', ' + item.portal + ' portal' : ''));
            setText('monitor-error-ip', item.ipAddress || '–');
            setText('monitor-error-agent', item.userAgent || '–');
            setText('monitor-error-detail', item.detail || 'No extra detail was recorded.');
            if (dom.modalToggle) dom.modalToggle.textContent = item.resolvedAt ? 'Reopen' : 'Mark Resolved';
            T.setFormError(dom.modalError, '');
            T.openDialog(dom.modal, null, opener, function () { state.current = null; });
        }

        async function setResolved(item, resolved, inDialog) {
            if (state.busy) return;
            state.busy = true;
            if (dom.modalToggle) dom.modalToggle.disabled = true;
            try {
                await T.api('/api/monitoring/errors/' + encodeURIComponent(item.id), {
                    method: 'PATCH',
                    body: { resolved: resolved }
                });
                if (inDialog) T.closeDialog();
                T.toast('success', resolved ? 'Marked as resolved.' : 'Reopened. It is back in the open list.');
                refreshAll();
            } catch (err) {
                if (inDialog) T.setFormError(dom.modalError, err.message);
                else T.toast('error', err.message);
            } finally {
                state.busy = false;
                if (dom.modalToggle) dom.modalToggle.disabled = false;
            }
        }

        // ------------------------------------------------------------------
        // Events
        // ------------------------------------------------------------------
        if (dom.body) {
            dom.body.addEventListener('click', function (event) {
                const btn = event.target.closest('button[data-monitor-action]');
                if (!btn) return;
                const item = findItem(btn.getAttribute('data-error-id'));
                if (!item) return;
                if (btn.getAttribute('data-monitor-action') === 'details') openDetails(item, btn);
                else setResolved(item, !item.resolvedAt, false);
            });
        }

        dom.tabs.forEach(function (tab) {
            tab.addEventListener('click', function () {
                state.status = tab.getAttribute('data-monitor-status');
                state.page = 1;
                dom.tabs.forEach(function (t) {
                    const on = t === tab;
                    t.classList.toggle('is-active', on);
                    t.setAttribute('aria-pressed', String(on));
                });
                loadErrors();
            });
        });

        if (dom.source) {
            dom.source.addEventListener('change', function () {
                state.source = dom.source.value;
                state.page = 1;
                loadErrors();
            });
        }

        if (dom.search) {
            dom.search.addEventListener('input', T.debounce(function () {
                const next = dom.search.value.trim();
                if (next === state.query) return;
                state.query = next;
                state.page = 1;
                loadErrors();
            }, SEARCH_DEBOUNCE_MS));
        }

        if (dom.prev) {
            dom.prev.addEventListener('click', function () {
                if (state.page <= 1) return;
                state.page -= 1;
                loadErrors();
            });
        }
        if (dom.next) {
            dom.next.addEventListener('click', function () {
                if (state.page >= state.totalPages) return;
                state.page += 1;
                loadErrors();
            });
        }
        if (dom.refresh) dom.refresh.addEventListener('click', refreshAll);

        T.bindDialog(dom.modal, [byId('monitor-error-close'), byId('monitor-error-cancel')]);
        if (dom.modalToggle) {
            dom.modalToggle.addEventListener('click', function () {
                if (state.current) setResolved(state.current, !state.current.resolvedAt, true);
            });
        }

        // Load when the view opens; refresh the overview every minute while it is open
        function stopTimer() {
            window.clearInterval(state.timer);
            state.timer = null;
        }

        function onVisibilityChange() {
            stopTimer();
            if (view.hidden) return;
            refreshAll();
            state.timer = window.setInterval(function () {
                if (document.visibilityState === 'visible') loadOverview();
            }, REFRESH_MS);
        }

        new MutationObserver(onVisibilityChange).observe(view, { attributes: true, attributeFilter: ['hidden'] });
        if (!view.hidden) onVisibilityChange();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSystemMonitor);
    } else {
        initSystemMonitor();
    }
})();
