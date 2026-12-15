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
    const VIEW_STORAGE_KEY = 'synqweb_tickets_view';
    const QUEUE_FILTERS = ['all', 'to-assign', 'critical', 'overdue', 'reopened'];

    function loadSavedView() {
        try {
            return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'grid' ? 'grid' : 'list';
        } catch (_err) {
            return 'list';
        }
    }

    function saveView(mode) {
        try {
            window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
        } catch (_err) {
            // Storage may be unavailable; ignore
        }
    }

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
            ticketsKpi: {
                cards: Array.from(document.querySelectorAll('#view-tickets .kpi-card--interactive[data-kpi-status]')),
                total: byId('tickets-kpi-total'),
                totalSub: byId('tickets-kpi-total-sub'),
                open: byId('tickets-kpi-open'),
                active: byId('tickets-kpi-active'),
                activeSub: byId('tickets-kpi-active-sub'),
                resolved: byId('tickets-kpi-resolved'),
                closed: byId('tickets-kpi-closed'),
                archived: byId('tickets-kpi-archived')
            },
            ticketTabs: Array.from(document.querySelectorAll('#tickets-tabs [data-ticket-status]')),
            ticketsPanel: byId('tickets-panel'),
            ticketsTableWrap: byId('tickets-table-wrap'),
            ticketsBody: byId('tickets-body'),
            ticketsGrid: byId('tickets-grid'),
            ticketsMeta: byId('tickets-meta'),
            ticketsViewList: byId('tickets-view-list'),
            ticketsViewGrid: byId('tickets-view-grid'),
            ticketsSearch: byId('tickets-search-input'),
            ticketsSearchClear: byId('tickets-search-clear'),
            filterBtn: byId('tickets-filter-btn'),
            filterCount: byId('tickets-filter-count'),
            filterPopover: byId('tickets-filter-popover'),
            priorityFilter: byId('tickets-priority-filter'),
            categoryFilter: byId('tickets-category-filter'),
            projectFilter: byId('tickets-project-filter'),
            assigneeFilter: byId('tickets-assignee-filter'),
            sortFilter: byId('tickets-sort-filter'),
            filterReset: byId('tickets-filter-reset'),
            activeFilters: byId('tickets-active-filters'),
            selectAll: byId('tickets-select-all'),
            selectionMeta: byId('tickets-selection-meta'),
            bulkDelete: byId('tickets-bulk-delete'),
            bulkArchive: byId('tickets-bulk-archive'),
            createBtn: byId('tickets-create-btn'),
            pager: byId('tickets-pager'),
            prev: byId('tickets-prev'),
            next: byId('tickets-next'),
            pageLabel: byId('tickets-page-label'),
            create: {
                modal: byId('ticket-create-modal'),
                form: byId('ticket-create-form'),
                title: byId('ticket-create-title'),
                titleError: byId('ticket-create-title-error'),
                category: byId('ticket-create-category'),
                categoryError: byId('ticket-create-category-error'),
                priority: byId('ticket-create-priority'),
                priorityError: byId('ticket-create-priority-error'),
                project: byId('ticket-create-project'),
                projectError: byId('ticket-create-project-error'),
                description: byId('ticket-create-description'),
                descriptionError: byId('ticket-create-description-error'),
                steps: byId('ticket-create-steps'),
                stepsError: byId('ticket-create-steps-error'),
                error: byId('ticket-create-error'),
                submit: byId('ticket-create-submit'),
                cancel: byId('ticket-create-cancel'),
                close: byId('ticket-create-close')
            },
            confirm: {
                modal: byId('ticket-confirm-modal'),
                heading: byId('ticket-confirm-heading'),
                message: byId('ticket-confirm-message'),
                error: byId('ticket-confirm-error'),
                submit: byId('ticket-confirm-submit'),
                cancel: byId('ticket-confirm-cancel'),
                close: byId('ticket-confirm-close')
            },
            detail: {
                modal: byId('ticket-detail-modal'),
                code: byId('ticket-detail-code'),
                copy: byId('ticket-detail-copy'),
                archivedBadge: byId('ticket-detail-archived-badge'),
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
                archive: byId('ticket-detail-archive'),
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
            list: {
                status: 'all',
                priority: '',
                category: '',
                projectId: '',
                assigneeId: '',
                sort: 'newest',
                page: 1,
                totalPages: 1,
                view: loadSavedView(),
                items: []
            },
            selectedIds: new Set(),
            query: '',
            team: [],
            teamPopulated: false,
            metaPopulated: false,
            meta: null,
            current: null, // ticket shown in a dialog
            pendingConfirm: null,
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
        // Tickets list (server-side filters, search, view toggle, bulk & paging)
        // ------------------------------------------------------------------
        function initials(name) {
            const parts = String(name || '?').trim().split(/\s+/);
            if (!parts[0]) return '?';
            return parts.length === 1
                ? parts[0].slice(0, 2).toUpperCase()
                : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }

        function avatarNode(name, variant) {
            return T.el('span', 'avatar-circle avatar-circle--' + variant, initials(name));
        }

        function svgIcon(pathD, sizeClass) {
            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('class', 'icon ' + (sizeClass || 'icon--sm'));
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '1.5');
            svg.setAttribute('aria-hidden', 'true');
            const path = document.createElementNS(ns, 'path');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('stroke-linejoin', 'round');
            path.setAttribute('d', pathD);
            svg.appendChild(path);
            return svg;
        }

        function closeAllActionMenus(exceptMenu) {
            document.querySelectorAll('.action-menu').forEach(function (menu) {
                if (menu !== exceptMenu) {
                    menu.hidden = true;
                    menu.classList.remove('action-menu--fixed');
                    menu.style.top = '';
                    menu.style.left = '';
                    const trigger = menu.parentElement && menu.parentElement.querySelector('[data-action="toggle-menu"]');
                    if (trigger) trigger.setAttribute('aria-expanded', 'false');
                }
            });
        }

        function positionActionMenu(menu, trigger) {
            menu.classList.add('action-menu--fixed');
            const rect = trigger.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const gap = 4;
            const spaceBelow = window.innerHeight - rect.bottom;
            const top = spaceBelow >= menuRect.height + gap || rect.top < menuRect.height + gap
                ? Math.min(rect.bottom + gap, window.innerHeight - menuRect.height - 8)
                : Math.max(8, rect.top - menuRect.height - gap);
            const left = Math.max(8, Math.min(rect.right - menuRect.width, window.innerWidth - menuRect.width - 8));
            menu.style.top = Math.round(top) + 'px';
            menu.style.left = Math.round(left) + 'px';
        }

        function buildActionSplit(ticket) {
            const wrap = T.el('div', 'action-split');
            const editBtn = T.el('button', 'action-split__btn');
            editBtn.type = 'button';
            editBtn.dataset.action = canAssign(ticket) ? 'assign' : 'view';
            editBtn.dataset.ticketId = ticket.id;
            editBtn.setAttribute('aria-label', (canAssign(ticket) ? 'Assign ' : 'View ') + ticket.code);
            editBtn.title = canAssign(ticket) ? 'Assign / Edit' : 'View details';
            editBtn.appendChild(svgIcon('m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125'));
            wrap.appendChild(editBtn);

            const moreBtn = T.el('button', 'action-split__btn');
            moreBtn.type = 'button';
            moreBtn.dataset.action = 'toggle-menu';
            moreBtn.dataset.ticketId = ticket.id;
            moreBtn.setAttribute('aria-haspopup', 'true');
            moreBtn.setAttribute('aria-expanded', 'false');
            moreBtn.setAttribute('aria-label', 'More actions for ' + ticket.code);
            moreBtn.appendChild(svgIcon('M6.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM18.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z'));
            wrap.appendChild(moreBtn);

            const menu = T.el('div', 'action-menu');
            menu.hidden = true;
            menu.setAttribute('role', 'menu');

            function menuItem(label, action, danger) {
                const item = T.el('button', 'action-menu__item' + (danger ? ' action-menu__item--danger' : ''), label);
                item.type = 'button';
                item.setAttribute('role', 'menuitem');
                item.dataset.action = action;
                item.dataset.ticketId = ticket.id;
                return item;
            }

            menu.appendChild(menuItem('View', 'view', false));
            if (canAssign(ticket)) {
                menu.appendChild(menuItem(ticket.assignee ? 'Reassign' : 'Assign', 'assign', false));
            }
            menu.appendChild(menuItem(ticket.archived ? 'Unarchive' : 'Archive', ticket.archived ? 'unarchive' : 'archive', false));
            menu.appendChild(menuItem('Delete', 'delete', true));
            wrap.appendChild(menu);
            return wrap;
        }

        function syncSelectionUi() {
            const visibleIds = state.list.items.map(function (t) { return t.id; });
            const selectedCount = state.selectedIds.size;
            if (dom.bulkDelete) dom.bulkDelete.disabled = selectedCount === 0 || state.busy;
            if (dom.bulkArchive) {
                dom.bulkArchive.disabled = selectedCount === 0 || state.busy;
                const isArchivedView = state.list.status === 'archived';
                dom.bulkArchive.title = isArchivedView ? 'Unarchive selected' : 'Archive selected';
                dom.bulkArchive.setAttribute('aria-label', isArchivedView ? 'Unarchive selected tickets' : 'Archive selected tickets');
            }
            if (dom.selectionMeta) {
                dom.selectionMeta.hidden = selectedCount === 0;
                dom.selectionMeta.textContent = selectedCount ? selectedCount + ' selected' : '';
            }
            if (dom.selectAll) {
                const checkedVisible = visibleIds.filter(function (id) { return state.selectedIds.has(id); }).length;
                dom.selectAll.checked = visibleIds.length > 0 && checkedVisible === visibleIds.length;
                dom.selectAll.indeterminate = checkedVisible > 0 && checkedVisible < visibleIds.length;
            }
        }

        function buildTicketRow(ticket) {
            const tr = T.el('tr');
            tr.dataset.ticketId = ticket.id;

            const checkTd = T.el('td', 'col-checkbox');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.className = 'ticket-checkbox';
            cb.checked = state.selectedIds.has(ticket.id);
            cb.dataset.ticketSelect = ticket.id;
            cb.setAttribute('aria-label', 'Select ' + ticket.code);
            checkTd.appendChild(cb);
            tr.appendChild(checkTd);

            const reporterTd = T.el('td');
            const reporterWrap = T.el('div', 'person-cell');
            const reporterName = ticket.reporter ? ticket.reporter.displayName : 'Removed account';
            reporterWrap.appendChild(avatarNode(reporterName, 'reporter'));
            const reporterInfo = T.el('div');
            reporterInfo.appendChild(T.el('div', 'cell-primary', reporterName));
            reporterInfo.appendChild(T.el('div', 'cell-secondary', ticket.reporter ? ticket.reporter.email : ''));
            reporterWrap.appendChild(reporterInfo);
            reporterTd.appendChild(reporterWrap);
            tr.appendChild(reporterTd);

            const detailsTd = T.el('td');
            const detailsWrap = T.el('div', 'ticket-details-cell');
            detailsWrap.appendChild(T.el('span', 'priority-dot priority-dot--' + (ticket.priority || 'medium')));
            const detailsText = T.el('div');
            detailsText.appendChild(T.button(ticket.title, 'ticket-title-btn', {
                'data-action': 'view',
                'data-ticket-id': ticket.id,
                'aria-label': 'View ' + ticket.code + ': ' + ticket.title
            }));
            detailsText.appendChild(T.el('div', 'cell-secondary cell-mono', ticket.code));
            detailsWrap.appendChild(detailsText);
            detailsTd.appendChild(detailsWrap);
            tr.appendChild(detailsTd);

            const projTd = T.el('td');
            projTd.appendChild(T.el('div', 'cell-primary', ticket.projectName || 'General'));
            projTd.appendChild(T.el('div', 'cell-secondary', ticket.category));
            tr.appendChild(projTd);

            tr.appendChild(badgeCell(T.slaNode(ticket)));

            const assigneeTd = T.el('td');
            if (ticket.assignee) {
                const assigneeWrap = T.el('div', 'person-cell');
                assigneeWrap.appendChild(avatarNode(ticket.assignee.displayName, 'assignee'));
                const assigneeInfo = T.el('div');
                assigneeInfo.appendChild(T.el('div', 'cell-primary', ticket.assignee.displayName));
                assigneeInfo.appendChild(T.el('div', 'cell-secondary', ticket.assignee.specialty || 'Developer'));
                assigneeWrap.appendChild(assigneeInfo);
                assigneeTd.appendChild(assigneeWrap);
            } else {
                assigneeTd.appendChild(T.el('span', 'text-muted', 'Not assigned'));
            }
            tr.appendChild(assigneeTd);

            tr.appendChild(badgeCell(T.statusBadge(ticket.status)));

            const actionsTd = T.el('td', 'col-actions');
            actionsTd.appendChild(buildActionSplit(ticket));
            tr.appendChild(actionsTd);
            return tr;
        }

        function buildTicketCard(ticket) {
            const card = T.el('article', 'ticket-card');
            card.dataset.ticketId = ticket.id;

            const top = T.el('div', 'ticket-card__top');
            const leftTop = T.el('div', 'ticket-details-cell');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.className = 'ticket-checkbox';
            cb.checked = state.selectedIds.has(ticket.id);
            cb.dataset.ticketSelect = ticket.id;
            cb.setAttribute('aria-label', 'Select ' + ticket.code);
            leftTop.appendChild(cb);
            leftTop.appendChild(T.el('span', 'priority-dot priority-dot--' + (ticket.priority || 'medium')));
            leftTop.appendChild(T.el('span', 'cell-mono cell-secondary', ticket.code));
            top.appendChild(leftTop);
            top.appendChild(T.statusBadge(ticket.status));
            card.appendChild(top);

            card.appendChild(T.button(ticket.title, 'ticket-title-btn', {
                'data-action': 'view',
                'data-ticket-id': ticket.id,
                'aria-label': 'View ' + ticket.code + ': ' + ticket.title
            }));
            card.appendChild(T.el('div', 'cell-secondary', (ticket.projectName || 'General') + ' • ' + ticket.category));

            const people = T.el('div', 'person-cell');
            const reporterName = ticket.reporter ? ticket.reporter.displayName : 'Removed account';
            people.appendChild(avatarNode(reporterName, 'reporter'));
            const peopleInfo = T.el('div');
            peopleInfo.appendChild(T.el('div', 'cell-primary', reporterName));
            peopleInfo.appendChild(T.el('div', 'cell-secondary', ticket.assignee ? 'Assigned to ' + ticket.assignee.displayName : 'Unassigned'));
            people.appendChild(peopleInfo);
            card.appendChild(people);

            const meta = T.el('div', 'ticket-card__meta');
            meta.appendChild(T.slaNode(ticket));
            meta.appendChild(buildActionSplit(ticket));
            card.appendChild(meta);
            return card;
        }

        function hasActiveFilters() {
            const l = state.list;
            return Boolean(state.query || l.priority || l.category || l.projectId || l.assigneeId || (l.sort && l.sort !== 'newest'));
        }

        function resetAllFilters() {
            state.list.priority = '';
            state.list.category = '';
            state.list.projectId = '';
            state.list.assigneeId = '';
            state.list.sort = 'newest';
            state.list.page = 1;
            state.query = '';
            if (dom.priorityFilter) dom.priorityFilter.value = '';
            if (dom.categoryFilter) dom.categoryFilter.value = '';
            if (dom.projectFilter) dom.projectFilter.value = '';
            if (dom.assigneeFilter) dom.assigneeFilter.value = '';
            if (dom.sortFilter) dom.sortFilter.value = 'newest';
            if (dom.ticketsSearch) dom.ticketsSearch.value = '';
            if (dom.search) dom.search.value = '';
            syncSearchClear();
        }

        function updateFilterBadge() {
            const l = state.list;
            let count = 0;
            if (l.priority) count += 1;
            if (l.category) count += 1;
            if (l.projectId) count += 1;
            if (l.assigneeId) count += 1;
            if (l.sort && l.sort !== 'newest') count += 1;
            if (dom.filterCount) {
                dom.filterCount.hidden = count === 0;
                dom.filterCount.textContent = String(count);
            }
        }

        function renderActiveFilters() {
            if (!dom.activeFilters) return;
            const l = state.list;
            const chips = [];
            if (state.query) chips.push({ key: 'query', label: 'Search: "' + state.query + '"' });
            if (l.priority) {
                const pMeta = T.PRIORITY[l.priority];
                chips.push({ key: 'priority', label: 'Priority: ' + (pMeta ? pMeta.label : l.priority) });
            }
            if (l.category) chips.push({ key: 'category', label: 'Category: ' + l.category });
            if (l.projectId && dom.projectFilter) {
                const opt = dom.projectFilter.options[dom.projectFilter.selectedIndex];
                chips.push({ key: 'projectId', label: 'Project: ' + (opt ? opt.textContent : l.projectId) });
            }
            if (l.assigneeId) {
                const dev = state.team.find(function (m) { return m.id === l.assigneeId; });
                chips.push({ key: 'assigneeId', label: 'Assignee: ' + (dev ? dev.displayName : l.assigneeId) });
            }
            if (l.sort && l.sort !== 'newest' && dom.sortFilter) {
                const opt = dom.sortFilter.options[dom.sortFilter.selectedIndex];
                chips.push({ key: 'sort', label: 'Sort: ' + (opt ? opt.textContent : l.sort) });
            }

            if (!chips.length) {
                dom.activeFilters.hidden = true;
                dom.activeFilters.textContent = '';
                return;
            }

            const frag = document.createDocumentFragment();
            chips.forEach(function (chip) {
                const span = T.el('span', 'filter-chip');
                span.appendChild(T.el('span', null, chip.label));
                const removeBtn = T.button('\u00d7', 'filter-chip__remove', {
                    'data-clear-filter': chip.key,
                    'aria-label': 'Remove ' + chip.label
                });
                span.appendChild(removeBtn);
                frag.appendChild(span);
            });
            const clearAll = T.button('Clear all', 'btn btn--outline btn--xs', { 'data-clear-filter': 'all' });
            frag.appendChild(clearAll);
            dom.activeFilters.textContent = '';
            dom.activeFilters.appendChild(frag);
            dom.activeFilters.hidden = false;
        }

        function syncSearchClear() {
            if (!dom.ticketsSearchClear || !dom.ticketsSearch) return;
            dom.ticketsSearchClear.hidden = dom.ticketsSearch.value.trim().length === 0;
        }

        function renderTicketCounts(counts) {
            const k = dom.ticketsKpi;
            if (k) {
                if (k.total) k.total.textContent = String(counts.all || 0);
                if (k.totalSub) k.totalSub.textContent = ((counts.open || 0) + (counts.active || 0)) + ' active';
                if (k.open) k.open.textContent = String(counts.open || 0);
                if (k.active) k.active.textContent = String(counts.active || 0);
                if (k.activeSub) k.activeSub.textContent = (counts.assigned || 0) + ' assigned • ' + (counts.in_progress || 0) + ' working';
                if (k.resolved) k.resolved.textContent = String(counts.resolved || 0);
                if (k.closed) k.closed.textContent = String(counts.closed || 0);
                if (k.archived) k.archived.textContent = String(counts.archived || 0);
            }
            dom.ticketTabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-ticket-count]');
                if (badge) badge.textContent = '(' + (counts[tab.dataset.ticketStatus] || 0) + ')';
            });
        }

        function buildEmptyBox(message, showReset) {
            const box = T.el('div', 'tickets-empty-box');
            box.appendChild(T.el('p', 'cell-secondary', message));
            if (showReset) {
                box.appendChild(T.button('Clear filters', 'btn btn--outline btn--xs', { 'data-clear-filter': 'all' }));
            }
            return box;
        }

        function renderTicketsView() {
            const tickets = state.list.items;
            const isGrid = state.list.view === 'grid';
            const filtered = hasActiveFilters();
            if (dom.ticketsTableWrap) dom.ticketsTableWrap.hidden = isGrid;
            if (dom.ticketsGrid) dom.ticketsGrid.hidden = !isGrid;

            if (isGrid && dom.ticketsGrid) {
                const frag = document.createDocumentFragment();
                tickets.forEach(function (t) { frag.appendChild(buildTicketCard(t)); });
                if (!tickets.length) {
                    frag.appendChild(buildEmptyBox(
                        filtered ? 'No tickets match these filters.' : 'No tickets here yet.',
                        filtered
                    ));
                }
                dom.ticketsGrid.textContent = '';
                dom.ticketsGrid.appendChild(frag);
            } else if (dom.ticketsBody) {
                const frag = document.createDocumentFragment();
                tickets.forEach(function (t) { frag.appendChild(buildTicketRow(t)); });
                if (!tickets.length) {
                    const tr = T.el('tr', 'empty-state-row');
                    const td = T.el('td');
                    td.colSpan = 8;
                    td.appendChild(buildEmptyBox(
                        filtered ? 'No tickets match these filters.' : 'No tickets here yet.',
                        filtered
                    ));
                    tr.appendChild(td);
                    frag.appendChild(tr);
                }
                dom.ticketsBody.textContent = '';
                dom.ticketsBody.appendChild(frag);
            }
            syncSelectionUi();
        }

        async function populateFilterOptions() {
            if (!state.teamPopulated && dom.assigneeFilter) {
                try {
                    if (!state.team.length) await loadTeam();
                    const currentVal = dom.assigneeFilter.value;
                    const frag = document.createDocumentFragment();
                    const allOpt = T.el('option', null, 'All assignees');
                    allOpt.value = '';
                    frag.appendChild(allOpt);
                    state.team.forEach(function (m) {
                        const opt = T.el('option', null, m.displayName);
                        opt.value = m.id;
                        frag.appendChild(opt);
                    });
                    dom.assigneeFilter.textContent = '';
                    dom.assigneeFilter.appendChild(frag);
                    dom.assigneeFilter.value = currentVal;
                    state.teamPopulated = true;
                } catch (_err) {
                    // Keep default option if team cannot load
                }
            }
            if (!state.metaPopulated && (dom.categoryFilter || dom.projectFilter)) {
                try {
                    const meta = await loadMeta();
                    if (dom.categoryFilter) {
                        const curCat = dom.categoryFilter.value;
                        const frag = document.createDocumentFragment();
                        const allCat = T.el('option', null, 'All categories');
                        allCat.value = '';
                        frag.appendChild(allCat);
                        (meta.categories || []).forEach(function (cat) {
                            const opt = T.el('option', null, cat);
                            opt.value = cat;
                            frag.appendChild(opt);
                        });
                        dom.categoryFilter.textContent = '';
                        dom.categoryFilter.appendChild(frag);
                        dom.categoryFilter.value = curCat;
                    }
                    if (dom.projectFilter) {
                        const curProj = dom.projectFilter.value;
                        const frag = document.createDocumentFragment();
                        const allProj = T.el('option', null, 'All projects');
                        allProj.value = '';
                        frag.appendChild(allProj);
                        (meta.projects || []).forEach(function (p) {
                            const opt = T.el('option', null, p.name + (p.projectCode ? ' (' + p.projectCode + ')' : ''));
                            opt.value = p.id;
                            frag.appendChild(opt);
                        });
                        dom.projectFilter.textContent = '';
                        dom.projectFilter.appendChild(frag);
                        dom.projectFilter.value = curProj;
                    }
                    state.metaPopulated = true;
                    renderActiveFilters();
                } catch (_err) {
                    // Keep default options if meta cannot load
                }
            }
        }

        async function loadTickets() {
            if (!dom.ticketsBody) return;
            const l = state.list;
            const params = new URLSearchParams({
                status: l.status,
                sort: l.sort || 'newest',
                page: String(l.page),
                limit: String(PAGE_SIZE)
            });
            if (l.priority) params.set('priority', l.priority);
            if (l.category) params.set('category', l.category);
            if (l.projectId) params.set('projectId', l.projectId);
            if (l.assigneeId) params.set('assigneeId', l.assigneeId);
            if (state.query) params.set('q', state.query);
            if (dom.ticketsMeta) dom.ticketsMeta.textContent = 'Loading tickets...';
            updateFilterBadge();
            renderActiveFilters();
            populateFilterOptions();
            try {
                const data = await T.api('/api/tickets?' + params.toString());
                const tickets = data.tickets || [];
                const pg = data.pagination || { page: 1, totalPages: 1, total: tickets.length };
                l.totalPages = pg.totalPages;
                l.items = tickets;
                if (pg.page > pg.totalPages && pg.totalPages >= 1 && l.page !== 1) {
                    l.page = pg.totalPages;
                    return loadTickets();
                }
                renderTicketsView();
                renderTicketCounts(data.counts || {});
                if (dom.ticketsMeta) {
                    if (pg.total) {
                        const start = (pg.page - 1) * PAGE_SIZE + 1;
                        const end = start + tickets.length - 1;
                        dom.ticketsMeta.textContent = 'Showing ' + start + ' - ' + end + ' of ' + pg.total;
                    } else {
                        dom.ticketsMeta.textContent = 'Showing 0 of 0';
                    }
                }
                if (dom.pager) dom.pager.hidden = pg.totalPages <= 1;
                if (dom.pageLabel) dom.pageLabel.textContent = 'Page ' + pg.page + ' of ' + pg.totalPages;
                if (dom.prev) dom.prev.disabled = pg.page <= 1;
                if (dom.next) dom.next.disabled = pg.page >= pg.totalPages;
            } catch (err) {
                l.items = [];
                dom.ticketsBody.textContent = '';
                dom.ticketsBody.appendChild(T.emptyRow(8, 'Could not load tickets: ' + err.message));
                if (dom.ticketsMeta) dom.ticketsMeta.textContent = '';
            }
        }

        function syncKpiCards(status) {
            (dom.ticketsKpi.cards || []).forEach(function (card) {
                const on = card.dataset.kpiStatus === status;
                card.classList.toggle('is-active', on);
                card.setAttribute('aria-pressed', String(on));
            });
        }

        wireTabs(dom.ticketTabs, dom.ticketsPanel, function (tab) {
            state.list.status = tab.dataset.ticketStatus || 'all';
            state.list.page = 1;
            state.selectedIds.clear();
            syncKpiCards(state.list.status);
            loadTickets();
        });

        (dom.ticketsKpi.cards || []).forEach(function (card) {
            card.addEventListener('click', function () {
                const status = card.dataset.kpiStatus || 'all';
                state.list.status = status;
                state.list.page = 1;
                state.selectedIds.clear();
                dom.ticketTabs.forEach(function (tab) {
                    const on = tab.dataset.ticketStatus === status;
                    tab.classList.toggle('is-active', on);
                    tab.setAttribute('aria-selected', String(on));
                    tab.tabIndex = on ? 0 : -1;
                });
                syncKpiCards(status);
                loadTickets();
            });
        });

        if (dom.ticketsViewList && dom.ticketsViewGrid) {
            function setViewMode(mode, persist) {
                state.list.view = mode === 'grid' ? 'grid' : 'list';
                if (persist) saveView(state.list.view);
                const isList = state.list.view === 'list';
                dom.ticketsViewList.classList.toggle('is-active', isList);
                dom.ticketsViewList.setAttribute('aria-pressed', String(isList));
                dom.ticketsViewGrid.classList.toggle('is-active', !isList);
                dom.ticketsViewGrid.setAttribute('aria-pressed', String(!isList));
                renderTicketsView();
            }
            setViewMode(state.list.view, false);
            dom.ticketsViewList.addEventListener('click', function () { setViewMode('list', true); });
            dom.ticketsViewGrid.addEventListener('click', function () { setViewMode('grid', true); });
        }

        if (dom.filterBtn && dom.filterPopover) {
            dom.filterBtn.addEventListener('click', function (event) {
                event.stopPropagation();
                const willOpen = dom.filterPopover.hidden;
                dom.filterPopover.hidden = !willOpen;
                dom.filterBtn.setAttribute('aria-expanded', String(willOpen));
            });
            dom.filterPopover.addEventListener('click', function (event) {
                event.stopPropagation();
            });
        }

        if (dom.priorityFilter) {
            dom.priorityFilter.addEventListener('change', function () {
                state.list.priority = dom.priorityFilter.value;
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.categoryFilter) {
            dom.categoryFilter.addEventListener('change', function () {
                state.list.category = dom.categoryFilter.value;
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.projectFilter) {
            dom.projectFilter.addEventListener('change', function () {
                state.list.projectId = dom.projectFilter.value;
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.assigneeFilter) {
            dom.assigneeFilter.addEventListener('change', function () {
                state.list.assigneeId = dom.assigneeFilter.value;
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.sortFilter) {
            dom.sortFilter.addEventListener('change', function () {
                state.list.sort = dom.sortFilter.value || 'newest';
                state.list.page = 1;
                loadTickets();
            });
        }
        if (dom.filterReset) {
            dom.filterReset.addEventListener('click', function () {
                state.list.priority = '';
                state.list.category = '';
                state.list.projectId = '';
                state.list.assigneeId = '';
                state.list.sort = 'newest';
                state.list.page = 1;
                if (dom.priorityFilter) dom.priorityFilter.value = '';
                if (dom.categoryFilter) dom.categoryFilter.value = '';
                if (dom.projectFilter) dom.projectFilter.value = '';
                if (dom.assigneeFilter) dom.assigneeFilter.value = '';
                if (dom.sortFilter) dom.sortFilter.value = 'newest';
                loadTickets();
            });
        }

        function handleClearFilterClick(event) {
            const btn = event.target.closest('button[data-clear-filter]');
            if (!btn) return;
            const key = btn.dataset.clearFilter;
            if (key === 'all') {
                resetAllFilters();
            } else if (key === 'query') {
                state.query = '';
                if (dom.ticketsSearch) dom.ticketsSearch.value = '';
                if (dom.search) dom.search.value = '';
                syncSearchClear();
            } else if (key === 'priority') {
                state.list.priority = '';
                if (dom.priorityFilter) dom.priorityFilter.value = '';
            } else if (key === 'category') {
                state.list.category = '';
                if (dom.categoryFilter) dom.categoryFilter.value = '';
            } else if (key === 'projectId') {
                state.list.projectId = '';
                if (dom.projectFilter) dom.projectFilter.value = '';
            } else if (key === 'assigneeId') {
                state.list.assigneeId = '';
                if (dom.assigneeFilter) dom.assigneeFilter.value = '';
            } else if (key === 'sort') {
                state.list.sort = 'newest';
                if (dom.sortFilter) dom.sortFilter.value = 'newest';
            }
            state.list.page = 1;
            loadTickets();
        }
        if (dom.activeFilters) dom.activeFilters.addEventListener('click', handleClearFilterClick);
        if (dom.ticketsPanel) dom.ticketsPanel.addEventListener('click', handleClearFilterClick);

        if (dom.selectAll) {
            dom.selectAll.addEventListener('change', function () {
                const check = dom.selectAll.checked;
                state.list.items.forEach(function (t) {
                    if (check) state.selectedIds.add(t.id);
                    else state.selectedIds.delete(t.id);
                });
                renderTicketsView();
            });
        }

        function handleSelectionChange(event) {
            const cb = event.target.closest('input[data-ticket-select]');
            if (!cb) return;
            const id = cb.dataset.ticketSelect;
            if (cb.checked) state.selectedIds.add(id);
            else state.selectedIds.delete(id);
            syncSelectionUi();
        }
        if (dom.ticketsBody) dom.ticketsBody.addEventListener('change', handleSelectionChange);
        if (dom.ticketsGrid) dom.ticketsGrid.addEventListener('change', handleSelectionChange);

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
        // Search: global topbar or Tickets inline search input
        // ------------------------------------------------------------------
        const runSearch = T.debounce(function (sourceInput) {
            const val = sourceInput ? sourceInput.value.trim() : (dom.search ? dom.search.value.trim() : '');
            if (sourceInput === dom.ticketsSearch && dom.search) dom.search.value = val;
            if (sourceInput === dom.search && dom.ticketsSearch) dom.ticketsSearch.value = val;
            state.query = val.toLowerCase();
            if (isVisible(views.dashboard)) renderQueue();
            if (isVisible(views.triage)) renderTriage();
            if (isVisible(views.tickets)) {
                state.list.page = 1;
                loadTickets();
            }
        }, SEARCH_DEBOUNCE_MS);
        if (dom.search) dom.search.addEventListener('input', function () { syncSearchClear(); runSearch(dom.search); });
        if (dom.ticketsSearch) dom.ticketsSearch.addEventListener('input', function () { syncSearchClear(); runSearch(dom.ticketsSearch); });
        if (dom.ticketsSearchClear) {
            dom.ticketsSearchClear.addEventListener('click', function () {
                if (dom.ticketsSearch) {
                    dom.ticketsSearch.value = '';
                    dom.ticketsSearch.focus();
                }
                if (dom.search) dom.search.value = '';
                state.query = '';
                syncSearchClear();
                if (isVisible(views.tickets)) {
                    state.list.page = 1;
                    loadTickets();
                }
            });
        }
        syncSearchClear();

        // ------------------------------------------------------------------
        // Ticket details dialog
        // ------------------------------------------------------------------
        function renderDetailActions(ticket) {
            const d = dom.detail;
            if (d.archivedBadge) d.archivedBadge.hidden = !ticket.archived;
            if (d.archive) {
                d.archive.hidden = false;
                d.archive.textContent = ticket.archived ? 'Unarchive' : 'Archive';
            }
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

        if (dom.detail.copy) {
            dom.detail.copy.addEventListener('click', async function () {
                const code = state.current && state.current.code;
                if (!code) return;
                try {
                    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                        await navigator.clipboard.writeText(code);
                    } else {
                        const tmp = document.createElement('textarea');
                        tmp.value = code;
                        tmp.setAttribute('readonly', '');
                        tmp.style.position = 'fixed';
                        tmp.style.opacity = '0';
                        document.body.appendChild(tmp);
                        tmp.select();
                        document.execCommand('copy');
                        document.body.removeChild(tmp);
                    }
                    T.toast('success', 'Copied ' + code + ' to clipboard.');
                } catch (_err) {
                    T.toast('error', 'Could not copy ticket code.');
                }
            });
        }

        if (dom.detail.archive) {
            dom.detail.archive.addEventListener('click', async function () {
                const ticket = state.current;
                if (!ticket || state.busy) return;
                const archiving = !ticket.archived;
                state.busy = true;
                dom.detail.archive.disabled = true;
                try {
                    const data = await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/archive', {
                        method: 'PATCH',
                        body: { archived: archiving }
                    });
                    state.current = data.ticket || Object.assign({}, ticket, { archived: archiving });
                    renderDetailActions(state.current);
                    T.toast('success', ticket.code + (archiving ? ' archived.' : ' unarchived.'));
                    await refreshVisible();
                    announceChange();
                } catch (err) {
                    T.setFormError(dom.detail.error, err.message);
                } finally {
                    state.busy = false;
                    dom.detail.archive.disabled = false;
                }
            });
        }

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
                        loadTeam().then(function () { renderDeveloperOptions(ticket); }).catch(function () { });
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
        // Create Ticket dialog (+ Ticket)
        // ------------------------------------------------------------------
        async function loadMeta() {
            if (state.meta) return state.meta;
            state.meta = await T.api('/api/tickets/meta');
            return state.meta;
        }

        function resetCreateErrors() {
            const c = dom.create;
            T.setFieldError(c.title, c.titleError, '');
            T.setFieldError(c.category, c.categoryError, '');
            T.setFieldError(c.priority, c.priorityError, '');
            T.setFieldError(c.project, c.projectError, '');
            T.setFieldError(c.description, c.descriptionError, '');
            T.setFieldError(c.steps, c.stepsError, '');
            T.setFormError(c.error, '');
        }

        async function openCreateModal(opener) {
            const c = dom.create;
            if (!c.modal || !c.form) return;
            try {
                const meta = await loadMeta();
                if (c.category && c.category.options.length <= 1) {
                    const frag = document.createDocumentFragment();
                    const placeholder = T.el('option', null, 'Select category...');
                    placeholder.value = '';
                    frag.appendChild(placeholder);
                    (meta.categories || []).forEach(function (cat) {
                        const opt = T.el('option', null, cat);
                        opt.value = cat;
                        frag.appendChild(opt);
                    });
                    c.category.textContent = '';
                    c.category.appendChild(frag);
                }
                if (c.project) {
                    const frag = document.createDocumentFragment();
                    const none = T.el('option', null, 'No project selected');
                    none.value = '';
                    frag.appendChild(none);
                    (meta.projects || []).forEach(function (p) {
                        const opt = T.el('option', null, p.name + (p.projectCode ? ' (' + p.projectCode + ')' : ''));
                        opt.value = p.id;
                        frag.appendChild(opt);
                    });
                    c.project.textContent = '';
                    c.project.appendChild(frag);
                }
            } catch (err) {
                T.toast('error', 'Could not load ticket options: ' + err.message);
                return;
            }
            c.form.reset();
            resetCreateErrors();
            T.openDialog(c.modal, c.title, opener);
        }

        if (dom.create.modal) {
            T.bindDialog(dom.create.modal, [dom.create.close, dom.create.cancel]);
        }
        if (dom.createBtn) {
            dom.createBtn.addEventListener('click', function () { openCreateModal(dom.createBtn); });
        }
        if (dom.create.form) {
            dom.create.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const c = dom.create;
                if (state.busy) return;
                resetCreateErrors();

                const payload = {
                    title: c.title.value.trim(),
                    category: c.category.value,
                    priority: c.priority.value,
                    projectId: c.project ? c.project.value : '',
                    description: c.description.value.trim(),
                    steps: c.steps ? c.steps.value.trim() : ''
                };

                if (!payload.title) {
                    T.setFieldError(c.title, c.titleError, 'Give the issue a short title.');
                    c.title.focus();
                    return;
                }
                if (!payload.category) {
                    T.setFieldError(c.category, c.categoryError, 'Choose what kind of issue this is.');
                    c.category.focus();
                    return;
                }
                if (!payload.description) {
                    T.setFieldError(c.description, c.descriptionError, 'Describe what went wrong.');
                    c.description.focus();
                    return;
                }

                state.busy = true;
                c.submit.disabled = true;
                const label = c.submit.textContent;
                c.submit.textContent = 'Creating...';
                try {
                    const data = await T.api('/api/tickets', { method: 'POST', body: payload });
                    T.closeDialog();
                    await refreshVisible();
                    T.toast('success', (data.ticket ? data.ticket.code : 'Ticket') + ' created.');
                    announceChange();
                } catch (err) {
                    const fe = err.fieldErrors || {};
                    if (fe.title) T.setFieldError(c.title, c.titleError, fe.title);
                    if (fe.category) T.setFieldError(c.category, c.categoryError, fe.category);
                    if (fe.priority) T.setFieldError(c.priority, c.priorityError, fe.priority);
                    if (fe.projectId) T.setFieldError(c.project, c.projectError, fe.projectId);
                    if (fe.description) T.setFieldError(c.description, c.descriptionError, fe.description);
                    if (fe.steps) T.setFieldError(c.steps, c.stepsError, fe.steps);
                    if (!Object.keys(fe).length) T.setFormError(c.error, err.message);
                } finally {
                    state.busy = false;
                    c.submit.disabled = false;
                    c.submit.textContent = label;
                }
            });
        }

        // ------------------------------------------------------------------
        // Confirm Archive / Delete dialog
        // ------------------------------------------------------------------
        if (dom.confirm.modal) {
            T.bindDialog(dom.confirm.modal, [dom.confirm.close, dom.confirm.cancel]);
        }

        function openConfirm(options, opener) {
            const cf = dom.confirm;
            if (!cf.modal) return;
            state.pendingConfirm = options;
            if (cf.heading) cf.heading.textContent = options.heading;
            if (cf.message) cf.message.textContent = options.message;
            if (cf.submit) {
                cf.submit.textContent = options.submitLabel;
                cf.submit.className = 'btn btn--sm ' + (options.danger ? 'btn--danger' : 'btn--primary');
            }
            T.setFormError(cf.error, '');
            T.openDialog(cf.modal, cf.cancel, opener);
        }

        if (dom.confirm.submit) {
            dom.confirm.submit.addEventListener('click', async function () {
                const pending = state.pendingConfirm;
                if (!pending || state.busy) return;
                state.busy = true;
                dom.confirm.submit.disabled = true;
                try {
                    await pending.run();
                    T.closeDialog();
                    state.pendingConfirm = null;
                    await refreshVisible();
                    T.toast('success', pending.successMessage);
                    announceChange();
                } catch (err) {
                    T.setFormError(dom.confirm.error, err.message);
                } finally {
                    state.busy = false;
                    dom.confirm.submit.disabled = false;
                    syncSelectionUi();
                }
            });
        }

        if (dom.bulkDelete) {
            dom.bulkDelete.addEventListener('click', function () {
                const ids = Array.from(state.selectedIds);
                if (!ids.length) return;
                openConfirm({
                    heading: 'Delete ' + T.plural(ids.length, 'ticket'),
                    message: 'Permanently delete ' + T.plural(ids.length, 'selected ticket') + '? This cannot be undone.',
                    submitLabel: 'Delete',
                    danger: true,
                    successMessage: T.plural(ids.length, 'ticket') + ' deleted.',
                    run: async function () {
                        await T.api('/api/tickets/bulk', { method: 'POST', body: { ids: ids, action: 'delete' } });
                        state.selectedIds.clear();
                    }
                }, dom.bulkDelete);
            });
        }

        if (dom.bulkArchive) {
            dom.bulkArchive.addEventListener('click', function () {
                const ids = Array.from(state.selectedIds);
                if (!ids.length) return;
                const unarchive = state.list.status === 'archived';
                const verb = unarchive ? 'Unarchive' : 'Archive';
                openConfirm({
                    heading: verb + ' ' + T.plural(ids.length, 'ticket'),
                    message: verb + ' ' + T.plural(ids.length, 'selected ticket') + '?',
                    submitLabel: verb,
                    danger: false,
                    successMessage: T.plural(ids.length, 'ticket') + (unarchive ? ' unarchived.' : ' archived.'),
                    run: async function () {
                        await T.api('/api/tickets/bulk', {
                            method: 'POST',
                            body: { ids: ids, action: unarchive ? 'unarchive' : 'archive' }
                        });
                        state.selectedIds.clear();
                    }
                }, dom.bulkArchive);
            });
        }

        // ------------------------------------------------------------------
        // Row buttons (event delegation on each list)
        // ------------------------------------------------------------------
        function findLoaded(id) {
            return state.queue.concat(state.triage, state.list.items).find(function (t) { return t.id === id; }) || null;
        }

        async function handleRowAction(event) {
            const btn = event.target.closest('button[data-action]');
            if (!btn || !btn.dataset.ticketId) return;
            const id = btn.dataset.ticketId;
            const action = btn.dataset.action;

            if (action === 'toggle-menu') {
                event.stopPropagation();
                const menu = btn.parentElement && btn.parentElement.querySelector('.action-menu');
                if (!menu) return;
                const willOpen = menu.hidden;
                closeAllActionMenus(menu);
                menu.hidden = !willOpen;
                btn.setAttribute('aria-expanded', String(willOpen));
                if (willOpen) {
                    positionActionMenu(menu, btn);
                    const firstItem = menu.querySelector('[role="menuitem"]');
                    if (firstItem) firstItem.focus();
                }
                return;
            }

            closeAllActionMenus(null);

            if (action === 'view') {
                openDetail(id, btn);
            } else if (action === 'assign') {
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
            } else if (action === 'archive' || action === 'unarchive') {
                const ticket = findLoaded(id);
                const code = ticket ? ticket.code : id;
                const archiving = action === 'archive';
                try {
                    await T.api('/api/tickets/' + encodeURIComponent(id) + '/archive', {
                        method: 'PATCH',
                        body: { archived: archiving }
                    });
                    state.selectedIds.delete(id);
                    await refreshVisible();
                    T.toast('success', code + (archiving ? ' archived.' : ' unarchived.'));
                    announceChange();
                } catch (err) {
                    T.toast('error', err.message);
                }
            } else if (action === 'delete') {
                const ticket = findLoaded(id);
                const code = ticket ? ticket.code : id;
                openConfirm({
                    heading: 'Delete ' + code,
                    message: 'Permanently delete ' + code + '? This cannot be undone.',
                    submitLabel: 'Delete',
                    danger: true,
                    successMessage: code + ' deleted.',
                    run: async function () {
                        await T.api('/api/tickets/' + encodeURIComponent(id), { method: 'DELETE' });
                        state.selectedIds.delete(id);
                    }
                }, btn);
            }
        }

        [dom.queueBody, dom.triageBody, dom.ticketsBody, dom.ticketsGrid, dom.escalations].forEach(function (container) {
            if (container) container.addEventListener('click', handleRowAction);
        });

        document.addEventListener('click', function () {
            closeAllActionMenus(null);
            if (dom.filterPopover && !dom.filterPopover.hidden) {
                dom.filterPopover.hidden = true;
                if (dom.filterBtn) dom.filterBtn.setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('keydown', function (event) {
            const activeMenu = document.querySelector('.action-menu:not([hidden])');
            if (activeMenu && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End')) {
                const items = Array.from(activeMenu.querySelectorAll('[role="menuitem"]'));
                if (items.length) {
                    event.preventDefault();
                    const idx = items.indexOf(document.activeElement);
                    let nextIdx = 0;
                    if (event.key === 'ArrowDown') nextIdx = (idx + 1) % items.length;
                    else if (event.key === 'ArrowUp') nextIdx = (idx - 1 + items.length) % items.length;
                    else if (event.key === 'End') nextIdx = items.length - 1;
                    items[nextIdx].focus();
                    return;
                }
            }
            if (event.key === '/' && isVisible(views.tickets) && !T.activeDialog()) {
                const tag = document.activeElement && document.activeElement.tagName;
                if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !document.activeElement.isContentEditable) {
                    if (dom.ticketsSearch) {
                        event.preventDefault();
                        dom.ticketsSearch.focus();
                    }
                }
                return;
            }
            if (event.key === 'Escape') {
                const openMenu = document.querySelector('.action-menu:not([hidden])');
                const trigger = openMenu && openMenu.parentElement && openMenu.parentElement.querySelector('[data-action="toggle-menu"]');
                closeAllActionMenus(null);
                if (trigger) trigger.focus();
                if (dom.filterPopover && !dom.filterPopover.hidden) {
                    dom.filterPopover.hidden = true;
                    if (dom.filterBtn) {
                        dom.filterBtn.setAttribute('aria-expanded', 'false');
                        dom.filterBtn.focus();
                    }
                }
            }
        });

        window.addEventListener('resize', function () { closeAllActionMenus(null); });
        if (dom.ticketsTableWrap) {
            dom.ticketsTableWrap.addEventListener('scroll', function () { closeAllActionMenus(null); }, { passive: true });
        }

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
