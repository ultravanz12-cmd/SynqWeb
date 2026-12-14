/**
 * Lead Tech ticket screens: the Dashboard queue and KPIs, the Triage Queue,
 * the Tickets list, the ticket details dialog and the Assign Developer dialog.
 *
 * Data: GET /api/tickets (role-scoped by the server; a Lead Tech sees all),
 * GET /api/workspace/team for the developer list, PATCH .../assign and
 * PATCH .../status { action: "close" }.
 *
 * Every change dispatches `synqweb:tickets-changed` so the Dev Team screen can
 * refresh developer workload.
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const PAGE_SIZE = 25;
    const QUEUE_LIMIT = 100;
    const SEARCH_DEBOUNCE_MS = 250;
    const QUEUE_FILTERS = ['all', 'to-assign', 'critical', 'overdue', 'reopened'];

    function byId(id) {
        return document.getElementById(id);
    }

    function initLeadTickets() {
        const views = {
            dashboard: byId('view-dashboard'),
            triage: byId('view-triage-queue'),
            tickets: byId('view-tickets')
        };
        if (!views.dashboard && !views.triage && !views.tickets) return;

        const dom = {
            search: byId('global-search-input'),
            kpi: {
                triage: byId('lead-kpi-triage'),
                critical: byId('lead-kpi-critical'),
                overdue: byId('lead-kpi-overdue'),
                overdueSub: byId('lead-kpi-overdue-sub'),
                resolved: byId('lead-kpi-resolved'),
                resolvedSub: byId('lead-kpi-resolved-sub')
            },
            queueTabs: Array.from(document.querySelectorAll('#view-dashboard .pill-tab[data-queue-filter]')),
            queuePanel: byId('dashboard-queue-panel'),
            queueBody: byId('dashboard-queue-body'),
            escalations: byId('escalation-list'),
            triageBody: byId('triage-body'),
            triageCount: byId('triage-count'),
            ticketTabs: Array.from(document.querySelectorAll('#tickets-tabs [data-ticket-status]')),
            ticketsPanel: byId('tickets-panel'),
            ticketsBody: byId('tickets-body'),
            ticketsMeta: byId('tickets-meta'),
            priorityFilter: byId('tickets-priority-filter'),
            pager: byId('tickets-pager'),
            prev: byId('tickets-prev'),
            next: byId('tickets-next'),
            pageLabel: byId('tickets-page-label'),
            detail: {
                modal: byId('ticket-detail-modal'),
                code: byId('ticket-detail-code'),
                title: byId('ticket-detail-title'),
                facts: byId('ticket-detail-facts'),
                description: byId('ticket-detail-description'),
                steps: byId('ticket-detail-steps'),
                resolutionWrap: byId('ticket-detail-resolution-wrap'),
                resolution: byId('ticket-detail-resolution'),
                timeline: byId('ticket-detail-timeline'),
                error: byId('ticket-detail-error'),
                done: byId('ticket-detail-done'),
                close: byId('ticket-detail-close'),
                assign: byId('ticket-detail-assign'),
                closeTicket: byId('ticket-detail-close-ticket')
            },
            assign: {
                modal: byId('ticket-assign-modal'),
                form: byId('ticket-assign-form'),
                code: byId('ticket-assign-code'),
                title: byId('ticket-assign-title'),
                summary: byId('ticket-assign-summary'),
                developer: byId('ticket-assign-developer'),
                developerError: byId('ticket-assign-developer-error'),
                priority: byId('ticket-assign-priority'),
                priorityError: byId('ticket-assign-priority-error'),
                note: byId('ticket-assign-note'),
                noteError: byId('ticket-assign-note-error'),
                error: byId('ticket-assign-error'),
                submit: byId('ticket-assign-submit'),
                cancel: byId('ticket-assign-cancel'),
                close: byId('ticket-assign-close')
            }
        };

        const state = {
            queue: [],
            queueFilter: 'all',
            triage: [],
            list: { status: 'all', priority: '', page: 1, totalPages: 1 },
            query: '',
            team: [],
            current: null, // ticket shown in a dialog
            busy: false
        };

        function isVisible(view) {
            return Boolean(view && !view.hidden);
        }

        function announceChange() {
            document.dispatchEvent(new CustomEvent('synqweb:tickets-changed'));
        }

        // ------------------------------------------------------------------
        // Shared row pieces
        // ------------------------------------------------------------------
        function ticketCell(ticket) {
            const td = T.el('td');
            td.appendChild(T.el('div', 'cell-primary', ticket.title));
            const reporter = ticket.reporter ? ticket.reporter.displayName + ' • ' + ticket.reporter.email : 'Removed account';
            td.appendChild(T.el('div', 'cell-secondary', reporter));
            return td;
        }

        function badgeCell(node) {
            const td = T.el('td');
            td.appendChild(node);
            return td;
        }

        function viewButton(ticket) {
            return T.button('View', 'btn btn--outline btn--xs', {
                'data-action': 'view',
                'data-ticket-id': ticket.id,
                'aria-label': 'View ' + ticket.code
            });
        }

        function assignButton(ticket, label, className) {
            return T.button(label, className, {
                'data-action': 'assign',
                'data-ticket-id': ticket.id,
                'aria-label': (ticket.assignee ? 'Reassign ' : 'Assign a developer to ') + ticket.code
            });
        }

        function canAssign(ticket) {
            return ticket.status !== 'resolved' && ticket.status !== 'closed';
        }

        // ------------------------------------------------------------------
        // Dashboard: KPIs, queue and escalations
        // ------------------------------------------------------------------
        function queueTags(ticket) {
            const tags = ['all'];
            if (ticket.status === 'open') tags.push('to-assign');
            if (ticket.priority === 'critical') tags.push('critical');
            if (ticket.slaState === 'overdue') tags.push('overdue');
            if (ticket.reopenCount > 0) tags.push('reopened');
            return tags;
        }

        function buildQueueRow(ticket) {
            const tr = T.el('tr');
            tr.dataset.ticketId = ticket.id;
            tr.appendChild(T.el('td', 'cell-mono', ticket.code));
            tr.appendChild(ticketCell(ticket));
            tr.appendChild(badgeCell(T.el('span', 'chip-select', ticket.category)));
            tr.appendChild(badgeCell(T.priorityBadge(ticket.priority)));
            const assignee = T.el('td');
            assignee.appendChild(ticket.assignee
                ? assignButton(ticket, ticket.assignee.displayName, 'chip-btn chip-btn--assigned')
                : assignButton(ticket, 'Assign Dev...', 'chip-btn'));
            tr.appendChild(assignee);
            tr.appendChild(badgeCell(T.slaNode(ticket)));
            tr.appendChild(badgeCell(viewButton(ticket)));
            return tr;
        }

        function matchesQuery(ticket) {
            const q = state.query;
            if (!q) return true;
            return [
                ticket.code,
                ticket.title,
                ticket.category,
                ticket.reporter && ticket.reporter.displayName,
                ticket.reporter && ticket.reporter.email,
                ticket.assignee && ticket.assignee.displayName
            ].some(function (v) { return String(v || '').toLowerCase().indexOf(q) !== -1; });
        }

        function renderQueue() {
            if (!dom.queueBody) return;
            const rows = state.queue.filter(function (t) {
                return queueTags(t).indexOf(state.queueFilter) !== -1 && matchesQuery(t);
            });
            const fragment = document.createDocumentFragment();
            rows.forEach(function (t) { fragment.appendChild(buildQueueRow(t)); });
            if (!rows.length) {
                fragment.appendChild(T.emptyRow(7, state.queue.length
                    ? 'No tickets match this filter.'
                    : 'No open tickets. New reports from end users will appear here.'));
            }
            dom.queueBody.textContent = '';
            dom.queueBody.appendChild(fragment);
        }

        function renderKpis(counts) {
            const k = dom.kpi;
            if (k.triage) k.triage.textContent = String(counts.open || 0);
            if (k.critical) k.critical.textContent = String(counts.criticalActive || 0);
            if (k.overdue) k.overdue.textContent = String((counts.overdue || 0) + (counts.atRisk || 0));
            if (k.overdueSub) k.overdueSub.textContent = (counts.overdue || 0) + ' overdue • ' + (counts.atRisk || 0) + ' at risk';
            if (k.resolved) k.resolved.textContent = String(counts.resolvedToday || 0);
            if (k.resolvedSub) k.resolvedSub.textContent = 'Resolved today • ' + (counts.done || 0) + ' fixed in total';

            const tabCounts = {
                all: (counts.open || 0) + (counts.active || 0),
                'to-assign': counts.open || 0,
                critical: counts.criticalActive || 0,
                overdue: counts.overdue || 0,
                reopened: counts.reopenedActive || 0
            };
            dom.queueTabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-queue-count]');
                if (badge) badge.textContent = '(' + (tabCounts[tab.dataset.queueFilter] || 0) + ')';
            });
        }

        function renderEscalations() {
            if (!dom.escalations) return;
            const urgent = state.queue.filter(function (t) {
                return t.slaState === 'overdue' || t.slaState === 'at_risk' || t.reopenCount > 0;
            }).slice(0, 5);
            const fragment = document.createDocumentFragment();
            urgent.forEach(function (t) {
                const li = T.el('li', 'escalation-item');
                const btn = T.button(t.code + ' — ' + t.title, 'link-btn escalation-item__link', {
                    'data-action': 'view',
                    'data-ticket-id': t.id
                });
                li.appendChild(btn);
                const reasons = [];
                if (t.slaState === 'overdue') reasons.push('Past SLA');
                else if (t.slaState === 'at_risk') reasons.push('SLA at risk (' + T.slaText(t) + ')');
                if (t.reopenCount > 0) reasons.push('Reopened by reporter');
                reasons.push(t.assignee ? 'With ' + t.assignee.displayName : 'Not assigned');
                li.appendChild(T.el('div', 'cell-secondary', reasons.join(' • ')));
                fragment.appendChild(li);
            });
            if (!urgent.length) fragment.appendChild(T.el('li', 'capacity-empty', 'Nothing is overdue or reopened.'));
            dom.escalations.textContent = '';
            dom.escalations.appendChild(fragment);
        }

        async function loadDashboard() {
            try {
                const data = await T.api('/api/tickets?status=unfinished&sort=priority&limit=' + QUEUE_LIMIT);
                state.queue = data.tickets || [];
                renderKpis(data.counts || {});
                renderQueue();
                renderEscalations();
            } catch (err) {
                if (dom.queueBody) {
                    dom.queueBody.textContent = '';
                    dom.queueBody.appendChild(T.emptyRow(7, 'Could not load tickets: ' + err.message));
                }
            }
        }

        // Roving-tabindex tabs with arrow keys
        function wireTabs(tabs, panel, onSelect) {
            function select(tab, moveFocus) {
                tabs.forEach(function (t) {
                    const selected = t === tab;
                    t.classList.toggle('is-active', selected);
                    t.setAttribute('aria-selected', String(selected));
                    t.tabIndex = selected ? 0 : -1;
                });
                if (panel) panel.setAttribute('aria-labelledby', tab.id);
                if (moveFocus) tab.focus();
                onSelect(tab);
            }
            tabs.forEach(function (tab, index) {
                tab.addEventListener('click', function () { select(tab, false); });
                tab.addEventListener('keydown', function (event) {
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
        }

        wireTabs(dom.queueTabs, dom.queuePanel, function (tab) {
            state.queueFilter = QUEUE_FILTERS.indexOf(tab.dataset.queueFilter) !== -1 ? tab.dataset.queueFilter : 'all';
            renderQueue();
        });

        // ------------------------------------------------------------------
        // Triage Queue: open tickets, most urgent first
        // ------------------------------------------------------------------
        function buildTriageRow(ticket) {
            const tr = T.el('tr');
            tr.appendChild(T.el('td', 'cell-mono', ticket.code));
            tr.appendChild(ticketCell(ticket));
            tr.appendChild(T.el('td', null, ticket.category));
            tr.appendChild(badgeCell(T.priorityBadge(ticket.priority)));
            const reported = T.el('td', 'cell-nowrap', T.timeAgo(ticket.createdAt));
            reported.title = T.formatDateTime(ticket.createdAt);
            tr.appendChild(reported);
            tr.appendChild(badgeCell(T.slaNode(ticket)));
            const actions = T.el('td');
            const group = T.el('div', 'btn-group');
            group.appendChild(assignButton(ticket, 'Assign', 'btn btn--primary btn--xs'));
            group.appendChild(viewButton(ticket));
            actions.appendChild(group);
            tr.appendChild(actions);
            return tr;
        }

        function renderTriage() {
            if (!dom.triageBody) return;
            const rows = state.triage.filter(matchesQuery);
            const fragment = document.createDocumentFragment();
            rows.forEach(function (t) { fragment.appendChild(buildTriageRow(t)); });
            if (!rows.length) {
                fragment.appendChild(T.emptyRow(7, state.triage.length
                    ? 'No reports match "' + state.query + '".'
                    : 'Nothing waiting. Every reported issue has a developer.'));
            }
            dom.triageBody.textContent = '';
            dom.triageBody.appendChild(fragment);
            if (dom.triageCount) dom.triageCount.textContent = state.triage.length + ' waiting';
        }

        async function loadTriage() {
            try {
                const data = await T.api('/api/tickets?status=open&sort=priority&limit=' + QUEUE_LIMIT);
                state.triage = data.tickets || [];
                renderTriage();
            } catch (err) {
                if (dom.triageBody) {
                    dom.triageBody.textContent = '';
                    dom.triageBody.appendChild(T.emptyRow(7, 'Could not load reports: ' + err.message));
                }
            }
        }

        // ------------------------------------------------------------------
        // Tickets list (server-side filters, search and paging)
        // ------------------------------------------------------------------
        function buildTicketRow(ticket) {
            const tr = T.el('tr');
            tr.appendChild(T.el('td', 'cell-mono', ticket.code));
            tr.appendChild(ticketCell(ticket));
            tr.appendChild(badgeCell(T.priorityBadge(ticket.priority)));
            tr.appendChild(badgeCell(T.statusBadge(ticket.status)));
            const assignee = T.el('td');
            if (ticket.assignee) {
                assignee.appendChild(T.el('div', 'cell-primary', ticket.assignee.displayName));
                assignee.appendChild(T.el('div', 'cell-secondary', ticket.assignee.specialty));
            } else {
                assignee.appendChild(T.el('span', 'text-muted', 'Not assigned'));
            }
            tr.appendChild(assignee);
            tr.appendChild(badgeCell(T.slaNode(ticket)));
            const actions = T.el('td');
            const group = T.el('div', 'btn-group');
            group.appendChild(viewButton(ticket));
            if (canAssign(ticket)) {
                group.appendChild(assignButton(ticket, ticket.assignee ? 'Reassign' : 'Assign', 'btn btn--outline btn--xs'));
            }
            actions.appendChild(group);
            tr.appendChild(actions);
            return tr;
        }

        function renderTicketCounts(counts) {
            dom.ticketTabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-ticket-count]');
                if (badge) badge.textContent = '(' + (counts[tab.dataset.ticketStatus] || 0) + ')';
            });
        }

        async function loadTickets() {
            if (!dom.ticketsBody) return;
            const l = state.list;
            const params = new URLSearchParams({ status: l.status, page: String(l.page), limit: String(PAGE_SIZE) });
            if (l.priority) params.set('priority', l.priority);
            if (state.query) params.set('q', state.query);
            if (dom.ticketsMeta) dom.ticketsMeta.textContent = 'Loading tickets...';
            try {
                const data = await T.api('/api/tickets?' + params.toString());
                const tickets = data.tickets || [];
                const pg = data.pagination || { page: 1, totalPages: 1, total: tickets.length };
                l.totalPages = pg.totalPages;
                if (pg.page > pg.totalPages && pg.totalPages >= 1 && l.page !== 1) {
                    l.page = pg.totalPages;
                    return loadTickets();
                }
                const fragment = document.createDocumentFragment();
                tickets.forEach(function (t) { fragment.appendChild(buildTicketRow(t)); });
                if (!tickets.length) {
                    fragment.appendChild(T.emptyRow(7, state.query || l.priority
                        ? 'No tickets match these filters.'
                        : 'No tickets here yet.'));
                }
                dom.ticketsBody.textContent = '';
                dom.ticketsBody.appendChild(fragment);
                renderTicketCounts(data.counts || {});
                if (dom.ticketsMeta) {
                    dom.ticketsMeta.textContent = pg.total
                        ? 'Showing ' + tickets.length + ' of ' + T.plural(pg.total, 'ticket')
                        : '';
                }
                if (dom.pager) dom.pager.hidden = pg.totalPages <= 1;
                if (dom.pageLabel) dom.pageLabel.textContent = 'Page ' + pg.page + ' of ' + pg.totalPages;
                if (dom.prev) dom.prev.disabled = pg.page <= 1;
                if (dom.next) dom.next.disabled = pg.page >= pg.totalPages;
            } catch (err) {
                dom.ticketsBody.textContent = '';
                dom.ticketsBody.appendChild(T.emptyRow(7, 'Could not load tickets: ' + err.message));
                if (dom.ticketsMeta) dom.ticketsMeta.textContent = '';
            }
        }

        wireTabs(dom.ticketTabs, dom.ticketsPanel, function (tab) {
            state.list.status = tab.dataset.ticketStatus || 'all';
            state.list.page = 1;
            loadTickets();
        });
        if (dom.priorityFilter) {
            dom.priorityFilter.addEventListener('change', function () {
                state.list.priority = dom.priorityFilter.value;
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.prev) {
            dom.prev.addEventListener('click', function () {
                if (state.list.page > 1) {
                    state.list.page -= 1;
                    loadTickets();
                }
            });
        }
        if (dom.next) {
            dom.next.addEventListener('click', function () {
                if (state.list.page < state.list.totalPages) {
                    state.list.page += 1;
                    loadTickets();
                }
            });
        }

        // ------------------------------------------------------------------
        // Search: the shared top-bar input filters whichever ticket view is open
        // ------------------------------------------------------------------
        const runSearch = T.debounce(function () {
            state.query = dom.search ? dom.search.value.trim().toLowerCase() : '';
            if (isVisible(views.dashboard)) renderQueue();
            if (isVisible(views.triage)) renderTriage();
            if (isVisible(views.tickets)) {
                state.list.page = 1;
                loadTickets();
            }
        }, SEARCH_DEBOUNCE_MS);
        if (dom.search) dom.search.addEventListener('input', runSearch);

        // ------------------------------------------------------------------
        // Ticket details dialog
        // ------------------------------------------------------------------
        function renderDetailActions(ticket) {
            const d = dom.detail;
            if (d.assign) {
                d.assign.hidden = !canAssign(ticket);
                d.assign.textContent = ticket.assignee ? 'Reassign Developer' : 'Assign Developer';
            }
            if (d.closeTicket) d.closeTicket.hidden = ticket.status !== 'resolved';
        }

        async function openDetail(ticketId, opener) {
            const d = dom.detail;
            if (!d.modal) return;
            T.setFormError(d.error, '');
            try {
                const data = await T.api('/api/tickets/' + encodeURIComponent(ticketId));
                state.current = data.ticket;
                T.renderTicketDetail(d, data.ticket);
                renderDetailActions(data.ticket);
                T.openDialog(d.modal, d.done, opener);
            } catch (err) {
                T.toast('error', err.message);
            }
        }

        T.bindDialog(dom.detail.modal, [dom.detail.close, dom.detail.done]);

        if (dom.detail.assign) {
            dom.detail.assign.addEventListener('click', function () {
                if (state.current) openAssign(state.current, null);
            });
        }

        if (dom.detail.closeTicket) {
            dom.detail.closeTicket.addEventListener('click', async function () {
                const ticket = state.current;
                if (!ticket || state.busy) return;
                state.busy = true;
                dom.detail.closeTicket.disabled = true;
                try {
                    const data = await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/status', {
                        method: 'PATCH',
                        body: { action: 'close' }
                    });
                    state.current = data.ticket;
                    T.renderTicketDetail(dom.detail, data.ticket);
                    renderDetailActions(data.ticket);
                    T.toast('success', ticket.code + ' is closed.');
                    dom.detail.done.focus();
                    refreshVisible();
                    announceChange();
                } catch (err) {
                    T.setFormError(dom.detail.error, err.message);
                } finally {
                    state.busy = false;
                    dom.detail.closeTicket.disabled = false;
                }
            });
        }

        // ------------------------------------------------------------------
        // Assign Developer dialog
        // ------------------------------------------------------------------
        async function loadTeam() {
            const data = await T.api('/api/workspace/team');
            state.team = data.members || [];
        }

        function developerOption(member, ticket) {
            const unavailable = member.accountStatus !== 'active' || member.availability === 'out_of_office';
            let note = member.activeTickets + '/' + member.capacity + ' active';
            if (member.accountStatus !== 'active') note = 'disabled';
            else if (member.availability === 'out_of_office') note = 'out of office';
            else if (member.activeTickets >= member.capacity) note += ', at capacity';
            const current = ticket.assignee && ticket.assignee.id === member.id ? ' (current)' : '';
            const option = T.el('option', null, member.displayName + ' — ' + member.specialty + ' • ' + note + current);
            option.value = member.id;
            option.disabled = unavailable;
            return option;
        }

        function renderDeveloperOptions(ticket) {
            const select = dom.assign.developer;
            const fragment = document.createDocumentFragment();
            const placeholder = T.el('option', null, state.team.length ? 'Select a developer...' : 'No developers on the team yet');
            placeholder.value = '';
            fragment.appendChild(placeholder);
            // Available developers first, least loaded first
            state.team.slice().sort(function (a, b) {
                const aOff = a.accountStatus !== 'active' || a.availability === 'out_of_office' ? 1 : 0;
                const bOff = b.accountStatus !== 'active' || b.availability === 'out_of_office' ? 1 : 0;
                return aOff - bOff || (a.activeTickets / a.capacity) - (b.activeTickets / b.capacity) ||
                    a.displayName.localeCompare(b.displayName);
            }).forEach(function (m) { fragment.appendChild(developerOption(m, ticket)); });
            select.textContent = '';
            select.appendChild(fragment);
            select.value = ticket.assignee && state.team.some(function (m) { return m.id === ticket.assignee.id; })
                ? ticket.assignee.id
                : '';
        }

        function resetAssignErrors() {
            const a = dom.assign;
            T.setFieldError(a.developer, a.developerError, '');
            T.setFieldError(a.priority, a.priorityError, '');
            T.setFieldError(a.note, a.noteError, '');
            T.setFormError(a.error, '');
        }

        async function openAssign(ticket, opener) {
            const a = dom.assign;
            if (!a.modal || !a.form) return;
            try {
                await loadTeam();
            } catch (err) {
                T.toast('error', 'Could not load the Dev Team: ' + err.message);
                return;
            }
            state.current = ticket;
            a.form.reset();
            resetAssignErrors();
            if (a.code) a.code.textContent = ticket.code;
            if (a.title) a.title.textContent = ticket.assignee ? 'Reassign Developer' : 'Assign Developer';
            if (a.summary) {
                a.summary.textContent = ticket.title + ' • ' + ticket.category +
                    (ticket.reporter ? ' • reported by ' + ticket.reporter.displayName : '');
            }
            if (a.submit) a.submit.textContent = ticket.assignee ? 'Reassign' : 'Assign';
            renderDeveloperOptions(ticket);
            a.priority.value = ticket.priority;
            T.openDialog(a.modal, a.developer, opener);
        }

        T.bindDialog(dom.assign.modal, [dom.assign.close, dom.assign.cancel]);

        if (dom.assign.form) {
            dom.assign.developer.addEventListener('change', function () {
                if (dom.assign.developer.value) T.setFieldError(dom.assign.developer, dom.assign.developerError, '');
            });
            dom.assign.note.addEventListener('input', function () {
                if (dom.assign.note.value.length <= 500) T.setFieldError(dom.assign.note, dom.assign.noteError, '');
            });

            dom.assign.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const a = dom.assign;
                const ticket = state.current;
                if (!ticket || state.busy) return;
                resetAssignErrors();
                if (!a.developer.value) {
                    T.setFieldError(a.developer, a.developerError, 'Choose a developer from the list.');
                    a.developer.focus();
                    return;
                }
                if (a.note.value.trim().length > 500) {
                    T.setFieldError(a.note, a.noteError, 'Keep the note to 500 characters or fewer.');
                    a.note.focus();
                    return;
                }

                const developer = state.team.find(function (m) { return m.id === a.developer.value; });
                state.busy = true;
                a.submit.disabled = true;
                const label = a.submit.textContent;
                a.submit.textContent = 'Saving...';
                try {
                    await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/assign', {
                        method: 'PATCH',
                        body: { assigneeId: a.developer.value, priority: a.priority.value, note: a.note.value.trim() }
                    });
                    // Re-render first so focus can return to the ticket's new row
                    await refreshVisible();
                    T.closeDialog();
                    T.toast('success', ticket.code + ' assigned to ' + (developer ? developer.displayName : 'the developer') + '.');
                    announceChange();
                } catch (err) {
                    const fe = err.fieldErrors || {};
                    if (fe.assigneeId) T.setFieldError(a.developer, a.developerError, fe.assigneeId);
                    if (fe.priority) T.setFieldError(a.priority, a.priorityError, fe.priority);
                    if (fe.note) T.setFieldError(a.note, a.noteError, fe.note);
                    if (!fe.assigneeId && !fe.priority && !fe.note) T.setFormError(a.error, err.message);
                    if (fe.assigneeId) {
                        // Someone's availability may have changed: refresh the list
                        loadTeam().then(function () { renderDeveloperOptions(ticket); }).catch(function () {});
                        a.developer.focus();
                    }
                } finally {
                    state.busy = false;
                    a.submit.disabled = false;
                    a.submit.textContent = label;
                }
            });
        }

        // ------------------------------------------------------------------
        // Row buttons (event delegation on each list)
        // ------------------------------------------------------------------
        function findLoaded(id) {
            return state.queue.concat(state.triage).find(function (t) { return t.id === id; }) || null;
        }

        async function handleRowAction(event) {
            const btn = event.target.closest('button[data-action]');
            if (!btn || !btn.dataset.ticketId) return;
            const id = btn.dataset.ticketId;
            if (btn.dataset.action === 'view') {
                openDetail(id, btn);
            } else if (btn.dataset.action === 'assign') {
                let ticket = findLoaded(id);
                if (!ticket) {
                    try {
                        ticket = (await T.api('/api/tickets/' + encodeURIComponent(id))).ticket;
                    } catch (err) {
                        T.toast('error', err.message);
                        return;
                    }
                }
                openAssign(ticket, btn);
            }
        }

        [dom.queueBody, dom.triageBody, dom.ticketsBody, dom.escalations].forEach(function (container) {
            if (container) container.addEventListener('click', handleRowAction);
        });

        // ------------------------------------------------------------------
        // Loading: whichever view is open, and again when it is reopened
        // ------------------------------------------------------------------
        function refreshVisible() {
            const loads = [];
            if (isVisible(views.dashboard)) loads.push(loadDashboard());
            if (isVisible(views.triage)) loads.push(loadTriage());
            if (isVisible(views.tickets)) loads.push(loadTickets());
            return Promise.all(loads);
        }

        [[views.dashboard, loadDashboard], [views.triage, loadTriage], [views.tickets, loadTickets]].forEach(function (pair) {
            const view = pair[0];
            const load = pair[1];
            if (!view) return;
            new MutationObserver(function () {
                if (!view.hidden) {
                    state.query = dom.search ? dom.search.value.trim().toLowerCase() : '';
                    load();
                }
            }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
            if (!view.hidden) load();
        });

        // Dev Team "Open in Tickets" asks for a search by developer name
        document.addEventListener('synqweb:show-tickets', function (event) {
            const name = event.detail && event.detail.query ? String(event.detail.query) : '';
            if (dom.search) dom.search.value = name;
            state.query = name.toLowerCase();
            state.list.page = 1;
            window.location.hash = '#tickets';
            if (isVisible(views.tickets)) loadTickets();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLeadTickets);
    } else {
        initLeadTickets();
    }
})();
