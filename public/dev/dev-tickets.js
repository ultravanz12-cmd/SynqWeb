/**
 * Developer portal ticket screens: Dashboard KPIs and active tickets, My Queue,
 * All Assigned and Resolved History, plus the ticket details dialog.
 *
 * The server only returns tickets assigned to the signed-in developer. A
 * developer can start an assigned ticket and mark it resolved with a fix note
 * (PATCH /api/tickets/:id/status with action "start" or "resolve").
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const LIST_LIMIT = 100;
    const SEARCH_DEBOUNCE_MS = 200;
    const NOTE_MAX = 500;
    const RECENT_FILTERS = ['active', 'in_progress', 'assigned'];

    function byId(id) {
        return document.getElementById(id);
    }

    function initDevTickets() {
        const views = {
            dashboard: byId('view-dashboard'),
            queue: byId('view-my-queue'),
            all: byId('view-all-assigned'),
            resolved: byId('view-resolved-history')
        };
        if (!views.dashboard) return;

        const dom = {
            search: byId('global-search-input'),
            searchStatus: byId('global-search-status'),
            kpi: {
                active: byId('dev-kpi-active'),
                critical: byId('dev-kpi-critical'),
                due: byId('dev-kpi-due'),
                resolved: byId('dev-kpi-resolved')
            },
            recentTabs: Array.from(document.querySelectorAll('#dev-recent-tabs [data-dev-filter]')),
            recentPanel: byId('dev-recent-panel'),
            recentBody: byId('dev-recent-body'),
            queueBody: byId('dev-queue-body'),
            queueCount: byId('dev-queue-count'),
            allBody: byId('dev-all-body'),
            allMeta: byId('dev-all-meta'),
            allStatus: byId('dev-all-status'),
            resolvedBody: byId('dev-resolved-body'),
            resolvedMeta: byId('dev-resolved-meta'),
            detail: {
                modal: byId('ticket-detail-modal'),
                code: byId('ticket-detail-code'),
                title: byId('ticket-detail-title'),
                facts: byId('ticket-detail-facts'),
                description: byId('ticket-detail-description'),
                steps: byId('ticket-detail-steps'),
                resolutionWrap: byId('ticket-detail-resolution-wrap'),
                resolution: byId('ticket-detail-resolution'),
                attachmentsWrap: byId('ticket-detail-attachments-wrap'),
                attachments: byId('ticket-detail-attachments'),
                timeline: byId('ticket-detail-timeline'),
                error: byId('ticket-detail-error'),
                done: byId('ticket-detail-done'),
                close: byId('ticket-detail-close'),
                start: byId('ticket-detail-start'),
                resolve: byId('ticket-detail-resolve')
            },
            note: {
                modal: byId('ticket-note-modal'),
                form: byId('ticket-note-form'),
                code: byId('ticket-note-code'),
                input: byId('ticket-note-input'),
                error: byId('ticket-note-error'),
                formError: byId('ticket-note-form-error'),
                submit: byId('ticket-note-submit'),
                cancel: byId('ticket-note-cancel'),
                close: byId('ticket-note-close')
            }
        };

        const state = {
            active: [],     // assigned + in_progress
            counts: {},
            recentFilter: 'active',
            all: [],
            resolved: [],
            query: '',
            matches: { recent: 0, queue: 0, all: 0, resolved: 0 },
            current: null,
            busy: false
        };

        function isVisible(view) {
            return Boolean(view && !view.hidden);
        }

        // Everything a row shows (or that the placeholder promises) can be searched,
        // including the raw id the Dashboard and My Queue tables display.
        function searchText(ticket) {
            const status = T.STATUS[ticket.status];
            const priority = T.PRIORITY[ticket.priority];
            return [
                ticket.id,
                ticket.code,
                ticket.title,
                ticket.category,
                ticket.projectName,
                ticket.reporter && ticket.reporter.displayName,
                ticket.assignee && ticket.assignee.displayName,
                status && status.label,
                priority && priority.label,
                ticket.resolutionNote
            ].join(' ').toLowerCase();
        }

        function matchesQuery(ticket) {
            const q = state.query;
            if (!q) return true;
            const text = searchText(ticket);
            // Every word must appear somewhere, in any order ("login high" finds high-priority login bugs)
            return q.split(' ').every(function (word) { return text.indexOf(word) !== -1; });
        }

        function noMatchMessage() {
            return 'No tickets match "' + state.query + '".';
        }

        // ------------------------------------------------------------------
        // Row pieces
        // ------------------------------------------------------------------
        function issueCell(ticket) {
            const td = T.el('td');
            td.appendChild(T.el('div', 'cell-primary', ticket.title));
            td.appendChild(T.el('div', 'cell-secondary', ticket.reporter
                ? 'Reported by ' + ticket.reporter.displayName
                : 'Reporter account removed'));
            return td;
        }

        function wrap(node, className) {
            const td = T.el('td', className);
            td.appendChild(node);
            return td;
        }

        function actionButtons(ticket, withWorkActions) {
            const group = T.el('div', 'btn-group');
            if (withWorkActions && ticket.status === 'assigned') {
                group.appendChild(T.button('Start Work', 'btn btn--outline btn--xs', {
                    'data-action': 'start', 'data-ticket-id': ticket.id, 'aria-label': 'Start work on ' + ticket.code
                }));
            }
            if (withWorkActions && (ticket.status === 'assigned' || ticket.status === 'in_progress')) {
                group.appendChild(T.button('Mark Resolved', 'btn btn--primary btn--xs', {
                    'data-action': 'resolve', 'data-ticket-id': ticket.id, 'aria-label': 'Mark ' + ticket.code + ' resolved'
                }));
            }
            group.appendChild(T.button('View', 'btn btn--outline btn--xs', {
                'data-action': 'view', 'data-ticket-id': ticket.id, 'aria-label': 'View ' + ticket.code
            }));
            return wrap(group);
        }

        function fill(body, rows, colSpan, emptyMessage) {
            if (!body) return;
            const fragment = document.createDocumentFragment();
            rows.forEach(function (row) { fragment.appendChild(row); });
            if (!rows.length) fragment.appendChild(T.emptyRow(colSpan, emptyMessage));
            body.textContent = '';
            body.appendChild(fragment);
        }

        // ------------------------------------------------------------------
        // Dashboard + My Queue (both use the active tickets)
        // ------------------------------------------------------------------
        function renderKpis() {
            const c = state.counts;
            const k = dom.kpi;
            console.log('niel', c);
            if (k.active) k.active.textContent = String(c.assigned || 0);
            if (k.critical) k.critical.textContent = String(c.criticalActive || 0);
            if (k.due) k.due.textContent = String((c.overdue || 0) + (c.atRisk || 0));
            if (k.resolved) k.resolved.textContent = String(c.resolved || 0);
            // Map tab filter values to counts keys (follows same pattern as tickets.js renderKpis)
            const tabCounts = {
                assigned: c.assigned || 0,
                active: c.assigned || 0,
                'in_progress': c.assigned || 0
            };
            dom.recentTabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-dev-count]');
                if (badge) badge.textContent = '(' + (tabCounts[tab.dataset.devFilter] || 0) + ')';
            });
            if (dom.queueCount) dom.queueCount.textContent = (c.active || 0) + ' active';
        }

        function renderRecent() {
            const rows = state.active.filter(function (t) {
                return (state.recentFilter === 'active' || t.status === state.recentFilter) && matchesQuery(t);
            }).map(function (t) {
                const tr = T.el('tr');
                tr.appendChild(T.el('td', 'cell-mono', t.id));
                tr.appendChild(issueCell(t));
                tr.appendChild(T.el('td', null, t.category));
                tr.appendChild(wrap(T.priorityBadge(t.priority)));
                tr.appendChild(wrap(T.statusBadge(t.status)));
                tr.appendChild(wrap(T.slaNode(t)));
                tr.appendChild(actionButtons(t, false));
                return tr;
            });
            state.matches.recent = rows.length;
            let empty = 'Nothing assigned to you right now. New assignments from your Admin show up here.';
            if (state.active.length) empty = state.query ? noMatchMessage() : 'No tickets match this filter.';
            fill(dom.recentBody, rows, 7, empty);
        }

        function renderQueue() {
            const rows = state.active.filter(matchesQuery).map(function (t) {
                const tr = T.el('tr');
                tr.appendChild(T.el('td', 'cell-mono', t.id));
                tr.appendChild(issueCell(t));
                tr.appendChild(wrap(T.priorityBadge(t.priority)));
                tr.appendChild(wrap(T.statusBadge(t.status)));
                tr.appendChild(wrap(T.slaNode(t)));
                tr.appendChild(actionButtons(t, true));
                return tr;
            });
            state.matches.queue = rows.length;
            fill(dom.queueBody, rows, 6, state.active.length
                ? noMatchMessage()
                : 'Your queue is empty. Nice work.');
        }

        async function loadActive() {
            try {
                const data = await T.api('/api/tickets?status=active&sort=priority&limit=' + LIST_LIMIT);

                state.active = data.tickets || [];
                state.counts = data.counts || {};
                renderKpis();
                renderRecent();
                renderQueue();
            } catch (err) {
                fill(dom.recentBody, [], 7, 'Could not load your tickets: ' + err.message);
                fill(dom.queueBody, [], 6, 'Could not load your tickets: ' + err.message);
            }
        }

        // Dashboard tabs (roving tabindex)
        dom.recentTabs.forEach(function (tab, index) {
            function select(target, moveFocus) {
                dom.recentTabs.forEach(function (t) {
                    const on = t === target;
                    t.classList.toggle('is-active', on);
                    t.setAttribute('aria-selected', String(on));
                    t.tabIndex = on ? 0 : -1;
                });
                if (dom.recentPanel) dom.recentPanel.setAttribute('aria-labelledby', target.id);
                if (moveFocus) target.focus();
                state.recentFilter = RECENT_FILTERS.indexOf(target.dataset.devFilter) !== -1 ? target.dataset.devFilter : 'active';
                renderRecent();
            }
            tab.addEventListener('click', function () { select(tab, false); });
            tab.addEventListener('keydown', function (event) {
                const tabs = dom.recentTabs;
                let next = null;
                if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
                else if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
                else if (event.key === 'Home') next = tabs[0];
                else if (event.key === 'End') next = tabs[tabs.length - 1];
                if (next) {
                    event.preventDefault();
                    select(next, true);
                }
            });
        });

        // ------------------------------------------------------------------
        // All Assigned
        // ------------------------------------------------------------------
        function renderAll() {
            const rows = state.all.filter(matchesQuery).map(function (t) {
                const tr = T.el('tr');
                tr.appendChild(T.el('td', 'cell-mono', t.code));
                tr.appendChild(issueCell(t));
                tr.appendChild(wrap(T.priorityBadge(t.priority)));
                tr.appendChild(wrap(T.statusBadge(t.status)));
                const updated = T.el('td', 'cell-nowrap', T.timeAgo(t.updatedAt));
                updated.title = T.formatDateTime(t.updatedAt);
                tr.appendChild(updated);
                tr.appendChild(actionButtons(t, true));
                return tr;
            });
            state.matches.all = rows.length;
            fill(dom.allBody, rows, 6, state.all.length ? noMatchMessage() : 'No tickets with this status.');
            if (dom.allMeta) dom.allMeta.textContent = rows.length ? 'Showing ' + T.plural(rows.length, 'ticket') : '';
        }

        async function loadAll() {
            const status = dom.allStatus ? dom.allStatus.value : 'all';
            try {
                const data = await T.api('/api/tickets?status=' + encodeURIComponent(status) + '&limit=' + LIST_LIMIT);
                state.all = data.tickets || [];
                renderAll();
            } catch (err) {
                fill(dom.allBody, [], 6, 'Could not load tickets: ' + err.message);
            }
        }

        if (dom.allStatus) dom.allStatus.addEventListener('change', loadAll);

        // ------------------------------------------------------------------
        // Resolved History
        // ------------------------------------------------------------------
        function renderResolved() {
            const rows = state.resolved.filter(matchesQuery).map(function (t) {
                const tr = T.el('tr');
                tr.appendChild(T.el('td', 'cell-mono', t.code));
                tr.appendChild(wrap(T.el('div', 'cell-primary', t.title)));
                tr.appendChild(wrap(T.priorityBadge(t.priority)));
                tr.appendChild(T.el('td', 'cell-nowrap', t.resolvedAt ? T.formatDateTime(t.resolvedAt) : '—'));
                tr.appendChild(wrap(T.slaNode(t)));
                tr.appendChild(T.el('td', 'cell-reason', t.resolutionNote || ''));
                tr.appendChild(actionButtons(t, false));
                return tr;
            });
            state.matches.resolved = rows.length;
            fill(dom.resolvedBody, rows, 7, state.resolved.length
                ? noMatchMessage()
                : 'Tickets you resolve will be listed here.');
            if (dom.resolvedMeta) {
                const met = state.resolved.filter(function (t) { return t.slaState === 'met'; }).length;
                dom.resolvedMeta.textContent = state.resolved.length
                    ? T.plural(state.resolved.length, 'ticket') + ' resolved • ' + met + ' within the SLA'
                    : '';
            }
        }

        async function loadResolved() {
            try {
                const data = await T.api('/api/tickets?status=done&limit=' + LIST_LIMIT);
                state.resolved = data.tickets || [];
                renderResolved();
            } catch (err) {
                fill(dom.resolvedBody, [], 7, 'Could not load history: ' + err.message);
            }
        }

        // ------------------------------------------------------------------
        // Ticket details
        // ------------------------------------------------------------------
        function renderDetailActions(ticket) {
            const d = dom.detail;
   
            if (d.start) d.start.hidden = ticket.status !== 'assigned';
            if (d.resolve) d.resolve.hidden = !(ticket.status === 'assigned' || ticket.status === 'in_progress');
        }

        async function openDetail(id, opener) {
            const d = dom.detail;
            T.setFormError(d.error, '');
            try {
                const data = await T.api('/api/tickets/' + encodeURIComponent(id));
                state.current = data.ticket;
                T.renderTicketDetail(d, data.ticket);
                renderDetailActions(data.ticket);
                T.openDialog(d.modal, d.done, opener);
            } catch (err) {
                T.toast('error', err.message);
            }
        }

        T.bindDialog(dom.detail.modal, [dom.detail.close, dom.detail.done]);

        // ------------------------------------------------------------------
        // Actions: start work, resolve with a note
        // ------------------------------------------------------------------
        function refreshVisible() {
            const loads = [loadActive()];
            if (isVisible(views.all)) loads.push(loadAll());
            if (isVisible(views.resolved)) loads.push(loadResolved());
            return Promise.all(loads);
        }

        async function startWork(ticket, trigger) {
            if (state.busy) return;
            state.busy = true;
            if (trigger) trigger.disabled = true;
            try {
                const data = await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/status', {
                    method: 'PATCH',
                    body: { action: 'start' }
                });
                await refreshVisible();
                if (T.activeDialog() === dom.detail.modal) {
                    state.current = data.ticket;
                    T.renderTicketDetail(dom.detail, data.ticket);
                    renderDetailActions(data.ticket);
                    if (dom.detail.resolve) dom.detail.resolve.focus();
                } else {
                    const next = document.querySelector('button[data-action="resolve"][data-ticket-id="' + CSS.escape(ticket.id) + '"]');
                    if (next) next.focus();
                }
                T.toast('success', ticket.code + ' is now in progress.');
            } catch (err) {
                T.toast('error', err.message);
                if (trigger) trigger.disabled = false;
            } finally {
                state.busy = false;
            }
        }

        function openResolve(ticket, opener) {
            const n = dom.note;
            if (!n.modal || !n.form) return;
            state.current = ticket;
            n.form.reset();
            T.setFieldError(n.input, n.error, '');
            T.setFormError(n.formError, '');
            if (n.code) n.code.textContent = ticket.code;
            T.openDialog(n.modal, n.input, opener);
        }

        T.bindDialog(dom.note.modal, [dom.note.close, dom.note.cancel]);

        if (dom.note.form) {
            dom.note.input.addEventListener('input', function () {
                if (dom.note.input.getAttribute('aria-invalid') === 'true' && dom.note.input.value.trim()) {
                    T.setFieldError(dom.note.input, dom.note.error, '');
                }
            });
            dom.note.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const n = dom.note;
                const ticket = state.current;
                if (!ticket || state.busy) return;
                const note = n.input.value.trim();
                if (!note) {
                    T.setFieldError(n.input, n.error, 'Explain what you fixed so the reporter can check it.');
                    n.input.focus();
                    return;
                }
                if (note.length > NOTE_MAX) {
                    T.setFieldError(n.input, n.error, 'Keep the note to 500 characters or fewer.');
                    n.input.focus();
                    return;
                }
                state.busy = true;
                n.submit.disabled = true;
                n.submit.textContent = 'Saving...';
                try {
                    await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/status', {
                        method: 'PATCH',
                        body: { action: 'resolve', note: note }
                    });
                    await refreshVisible();
                    T.closeDialog();
                    T.toast('success', ticket.code + ' marked resolved. The reporter will confirm the fix.');
                } catch (err) {
                    if (err.fieldErrors && err.fieldErrors.note) T.setFieldError(n.input, n.error, err.fieldErrors.note);
                    else T.setFormError(n.formError, err.message);
                } finally {
                    state.busy = false;
                    n.submit.disabled = false;
                    n.submit.textContent = 'Mark Resolved';
                }
            });
        }

        if (dom.detail.start) {
            dom.detail.start.addEventListener('click', function () {
                if (state.current) startWork(state.current, dom.detail.start);
            });
        }
        if (dom.detail.resolve) {
            dom.detail.resolve.addEventListener('click', function () {
                if (state.current) openResolve(state.current, null);
            });
        }

        function findTicket(id) {
            return state.active.concat(state.all, state.resolved).find(function (t) { return t.id === id; }) || null;
        }

        function handleRowAction(event) {
            const btn = event.target.closest('button[data-action]');
            if (!btn || !btn.dataset.ticketId) return;
            const ticket = findTicket(btn.dataset.ticketId);
            if (btn.dataset.action === 'view') openDetail(btn.dataset.ticketId, btn);
            else if (btn.dataset.action === 'start' && ticket) startWork(ticket, btn);
            else if (btn.dataset.action === 'resolve' && ticket) openResolve(ticket, btn);
        }

        [dom.recentBody, dom.queueBody, dom.allBody, dom.resolvedBody].forEach(function (body) {
            if (body) body.addEventListener('click', handleRowAction);
        });

        // ------------------------------------------------------------------
        // Search (top bar) filters the open list in the browser
        // ------------------------------------------------------------------
        function visibleMatchCount() {
            if (isVisible(views.dashboard)) return state.matches.recent;
            if (isVisible(views.queue)) return state.matches.queue;
            if (isVisible(views.all)) return state.matches.all;
            if (isVisible(views.resolved)) return state.matches.resolved;
            return null;
        }

        function announceSearch() {
            if (!dom.searchStatus) return;
            const count = visibleMatchCount();
            dom.searchStatus.textContent = state.query && count !== null
                ? T.plural(count, 'ticket') + ' found'
                : '';
        }

        function applySearch() {
            const query = dom.search.value.trim().toLowerCase().replace(/\s+/g, ' ');
            if (query === state.query) return;
            state.query = query;
            renderRecent();
            renderQueue();
            renderAll();
            renderResolved();
            announceSearch();
        }

        if (dom.search) {
            dom.search.addEventListener('input', T.debounce(applySearch, SEARCH_DEBOUNCE_MS));
            dom.search.addEventListener('keydown', function (event) {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    applySearch();
                } else if (event.key === 'Escape' && dom.search.value) {
                    // Some browsers do not clear search fields on Escape; do it everywhere
                    event.preventDefault();
                    dom.search.value = '';
                    applySearch();
                }
            });
        }

        // ------------------------------------------------------------------
        // Load when a screen opens
        // ------------------------------------------------------------------
        [[views.dashboard, loadActive], [views.queue, loadActive], [views.all, loadAll], [views.resolved, loadResolved]]
            .forEach(function (pair) {
                const view = pair[0];
                const load = pair[1];
                if (!view) return;
                new MutationObserver(function () {
                    if (!view.hidden) load();
                }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
                if (!view.hidden) load();
            });
        // KPIs and the sidebar counts come from the active list, so load it once even
        // when the page opens on another screen
        if (!isVisible(views.dashboard) && !isVisible(views.queue)) loadActive();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDevTickets);
    } else {
        initDevTickets();
    }
})();
