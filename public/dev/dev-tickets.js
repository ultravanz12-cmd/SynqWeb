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
            resolved: byId('view-resolved-history'),
            portfolio: byId('view-portfolio')
        };
        if (!views.dashboard) return;

        const dom = {
            search: byId('global-search-input'),
            searchStatus: byId('global-search-status'),
            dutyStatusPill: byId('dev-duty-status-pill'),
            averageTurnaround: byId('dev-average-turnaround'),
            turnaroundSub: byId('dev-turnaround-sub'),
            dutyStatus: byId('dev-duty-status'),
            dutyNote: byId('dev-duty-note'),
            handoffNote: byId('dev-handoff-note'),
            portfolioNavCount: byId('dev-portfolio-nav-count'),
            profileName: byId('dev-profile-name'),
            profileSpecialty: byId('dev-profile-specialty'),
            profileDuty: byId('dev-profile-duty'),
            profileActive: byId('dev-profile-active'),
            profileCapacity: byId('dev-profile-capacity'),
            profileNote: byId('dev-profile-note'),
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
            portfolioCount: byId('dev-portfolio-count'),
            portfolioPreview: byId('dev-portfolio-preview'),
            portfolioList: byId('dev-portfolio-list'),
            portfolioMeta: byId('dev-portfolio-meta'),
            generatePortfolioButtons: Array.from(document.querySelectorAll(
                '#generate-portfolio-btn, #download-portfolio-btn, [data-generate-portfolio]'
            )),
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
            portfolio: [],
            portfolioRequest: null,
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
            if (k.active) k.active.textContent = String(c.active || 0);
            if (k.critical) k.critical.textContent = String(c.criticalActive || 0);
            if (k.due) k.due.textContent = String((c.overdue || 0) + (c.atRisk || 0));
            if (k.resolved) k.resolved.textContent = String(c.done || c.resolved || 0);
            // Map tab filter values to counts keys (follows same pattern as tickets.js renderKpis)
            const tabCounts = {
                assigned: c.assigned || 0,
                active: c.active || 0,
                'in_progress': c.in_progress || 0
            };
            dom.recentTabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-dev-count]');
                if (badge) badge.textContent = '(' + (tabCounts[tab.dataset.devFilter] || 0) + ')';
            });
            if (dom.queueCount) dom.queueCount.textContent = (c.active || 0) + ' active';
        }

        function formatDutyStatus(status) {
            const labels = {
                Available: 'Available',
                'At Capacity': 'At Capacity',
                'Out of Office': 'Out of Office',
                Disabled: 'Disabled',
                Unassigned: 'Not on Team'
            };
            return labels[status] || status || 'Unavailable';
        }

        function renderDeveloperStats(data) {
            const summary = data.summary || {};
            const profile = data.profile || null;
            const duty = formatDutyStatus(summary.dutyStatus);

            if (dom.averageTurnaround) {
                dom.averageTurnaround.textContent = summary.averageTurnaroundHours === null
                    ? 'No completed data'
                    : T.plural(summary.averageTurnaroundHours, 'hour');
            }
            if (dom.turnaroundSub) {
                dom.turnaroundSub.textContent = summary.resolved
                    ? summary.resolved + ' completed ticket' + (summary.resolved === 1 ? '' : 's') + ' measured'
                    : 'Based on completed assigned tickets';
            }
            if (dom.dutyStatus) dom.dutyStatus.textContent = duty;
            if (dom.dutyStatusPill) {
                dom.dutyStatusPill.textContent = 'Status: ' + duty;
                dom.dutyStatusPill.classList.toggle('status-pill--success', summary.dutyStatus === 'Available');
                dom.dutyStatusPill.classList.toggle('status-pill--warning', summary.dutyStatus === 'At Capacity');
            }
            if (dom.dutyNote) {
                dom.dutyNote.textContent = profile && profile.availabilityNote
                    ? profile.availabilityNote
                    : summary.dutyStatus === 'Available'
                        ? 'Available for new assignments'
                        : summary.dutyStatus === 'At Capacity'
                            ? 'Active ticket capacity reached'
                            : '';
            }
            if (dom.handoffNote) {
                const handoff = summary.latestHandoff;
                dom.handoffNote.textContent = handoff
                    ? (handoff.ticketCode + ': ' + (handoff.note || 'Assigned by ' + handoff.actorName))
                    : 'No recent admin handoff notes';
            }
            if (dom.profileName) dom.profileName.textContent = profile ? profile.displayName : (T.getSession().displayName || 'Developer');
            if (dom.profileSpecialty) dom.profileSpecialty.textContent = profile ? profile.specialty : 'Not set';
            if (dom.profileDuty) dom.profileDuty.textContent = duty;
            if (dom.profileActive) dom.profileActive.textContent = String(summary.active || 0);
            if (dom.profileCapacity) {
                dom.profileCapacity.textContent = profile && profile.capacity !== null
                    ? String(profile.capacity)
                    : 'Not set';
            }
            if (dom.profileNote) dom.profileNote.textContent = profile && profile.availabilityNote ? profile.availabilityNote : 'No note';
        }

        async function loadDeveloperStats() {
            try {
                const data = await T.api('/api/tickets/dev-stats');
                renderDeveloperStats(data);
            } catch (err) {
                if (dom.dutyStatus) dom.dutyStatus.textContent = 'Unavailable';
                if (dom.averageTurnaround) dom.averageTurnaround.textContent = 'Unavailable';
                if (dom.handoffNote) dom.handoffNote.textContent = 'Could not load: ' + err.message;
                if (dom.dutyStatusPill) {
                    dom.dutyStatusPill.textContent = 'Status: Unavailable';
                    dom.dutyStatusPill.className = 'status-pill';
                }
            }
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
        // Personal portfolio, built only from resolved tickets assigned to
        // the signed-in developer.
        // ------------------------------------------------------------------
        function portfolioItem(ticket) {
            const item = T.el('li', 'portfolio-item');
            const details = T.el('div');
            const heading = (ticket.code ? ticket.code + ' - ' : '') + (ticket.title || 'Untitled ticket');
            details.appendChild(T.el('div', 'cell-primary', heading));

            const resolvedDate = ticket.resolvedAt ? T.formatDateTime(ticket.resolvedAt) : '';
            const metadata = [ticket.category || 'Uncategorized', resolvedDate ? 'Completed ' + resolvedDate : 'Completed'];
            details.appendChild(T.el('div', 'cell-secondary', metadata.join(' · ')));
            if (ticket.resolutionNote) {
                details.appendChild(T.el('p', 'portfolio-card__impact', ticket.resolutionNote));
            }

            item.appendChild(details);
            item.appendChild(T.el('span', 'portfolio-item__tag', ticket.priority || 'Completed'));
            return item;
        }

        function renderPortfolioList(list, tickets, emptyMessage) {
            if (!list) return;
            const fragment = document.createDocumentFragment();
            if (tickets.length) {
                tickets.forEach(function (ticket) {
                    fragment.appendChild(portfolioItem(ticket));
                });
            } else {
                const item = T.el('li', 'portfolio-item');
                item.appendChild(T.el('span', 'cell-secondary', emptyMessage));
                fragment.appendChild(item);
            }
            list.textContent = '';
            list.appendChild(fragment);
        }

        function renderPortfolio() {
            const items = state.portfolio;
            if (dom.portfolioCount) dom.portfolioCount.textContent = String(items.length);
            if (dom.portfolioNavCount) dom.portfolioNavCount.textContent = String(items.length);
            renderPortfolioList(
                dom.portfolioPreview,
                items.slice(0, 2),
                'Completed tickets assigned to you will appear here.'
            );
            renderPortfolioList(
                dom.portfolioList,
                items,
                'No completed tickets have been assigned to you yet.'
            );
            if (dom.portfolioMeta) {
                dom.portfolioMeta.textContent = items.length
                    ? T.plural(items.length, 'completed ticket') + ' assigned to you'
                    : 'No completed tickets assigned to you yet.';
            }
        }

        async function fetchPortfolioTickets() {
            const session = T.getSession();
            if (!session || typeof session.userId !== 'string' || !session.userId) {
                throw new Error('Your developer session could not be verified. Please sign in again.');
            }

            const query = '/api/tickets?status=done&limit=' + LIST_LIMIT + '&sort=newest&page=';
            const firstPage = await T.api(query + '1');
            const pages = [firstPage];
            const totalPages = Number(firstPage.pagination && firstPage.pagination.totalPages);
            if (!Number.isSafeInteger(totalPages) || totalPages < 1) {
                throw new Error('The server returned invalid portfolio pagination data.');
            }

            for (let startPage = 2; startPage <= totalPages; startPage += 5) {
                const pageNumbers = [];
                const lastPage = Math.min(totalPages, startPage + 4);
                for (let page = startPage; page <= lastPage; page += 1) {
                    pageNumbers.push(page);
                }
                const batch = await Promise.all(pageNumbers.map(function (page) {
                    return T.api(query + page);
                }));
                batch.forEach(function (result) {
                    pages.push(result);
                });
            }

            const tickets = [];
            pages.forEach(function (page) {
                (page.tickets || []).forEach(function (ticket) {
                    if (ticket.assignee && ticket.assignee.id === session.userId) tickets.push(ticket);
                });
            });
            return tickets;
        }

        function loadPortfolio() {
            if (state.portfolioRequest) return state.portfolioRequest;

            if (dom.portfolioMeta) dom.portfolioMeta.textContent = 'Loading your completed tickets...';
            state.portfolioRequest = fetchPortfolioTickets()
                .then(function (tickets) {
                    state.portfolio = tickets;
                    renderPortfolio();
                    return tickets;
                })
                .catch(function (err) {
                    state.portfolio = [];
                    renderPortfolio();
                    if (dom.portfolioMeta) dom.portfolioMeta.textContent = 'Could not load your portfolio: ' + err.message;
                    renderPortfolioList(dom.portfolioList, [], 'Could not load your completed tickets.');
                    renderPortfolioList(dom.portfolioPreview, [], 'Could not load your completed tickets.');
                    throw err;
                })
                .finally(function () {
                    state.portfolioRequest = null;
                });
            return state.portfolioRequest;
        }

        function escapeHtml(value) {
            return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
                return {
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;'
                }[character];
            });
        }

        function createPortfolioDocument(tickets, displayName) {
            const generatedAt = new Date().toLocaleDateString();
            const ticketMarkup = tickets.map(function (ticket) {
                const resolvedAt = ticket.resolvedAt ? T.formatDateTime(ticket.resolvedAt) : '';
                const summary = ticket.resolutionNote
                    ? '<p class="summary">' + escapeHtml(ticket.resolutionNote) + '</p>'
                    : '';
                return '<article class="work-item">' +
                    '<p class="category">' + escapeHtml(ticket.category || 'Uncategorized') +
                    ' · ' + escapeHtml(ticket.priority || 'Completed') + '</p>' +
                    '<h2>' + escapeHtml((ticket.code ? ticket.code + ' - ' : '') + (ticket.title || 'Untitled ticket')) + '</h2>' +
                    (resolvedAt ? '<p class="date">Completed ' + escapeHtml(resolvedAt) + '</p>' : '') +
                    summary +
                    '</article>';
            }).join('');

            return '<!doctype html><html lang="en"><head><meta charset="UTF-8">' +
                '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
                '<title>' + escapeHtml(displayName) + ' - Developer Portfolio</title>' +
                '<style>' +
                '*,*::before,*::after{box-sizing:border-box}body{max-width:900px;margin:48px auto;padding:0 24px;color:#172033;font:16px/1.6 Arial,sans-serif}' +
                'header{padding-bottom:20px;border-bottom:2px solid #244291}h1{margin:0;font-size:2rem}header p,.date,.category{color:#5d687b}' +
                '.work-item{padding:20px 0;border-bottom:1px solid #dce1ea;break-inside:avoid}h2{margin:4px 0;font-size:1.2rem}.category{margin:0;font-size:.88rem;font-weight:700;text-transform:uppercase}.summary{margin:8px 0 0}.date{margin:0;font-size:.9rem}' +
                '@media print{body{margin:0 auto;padding:0}a{color:inherit}}' +
                '</style></head><body><header><h1>' + escapeHtml(displayName) +
                ' - Developer Portfolio</h1><p>' + escapeHtml(String(tickets.length)) +
                ' completed projects · Generated ' + escapeHtml(generatedAt) +
                '</p></header><main>' + ticketMarkup + '</main></body></html>';
        }

        async function generatePortfolio() {
            const buttons = dom.generatePortfolioButtons;
            if (buttons.some(function (button) { return button.disabled; })) return;

            buttons.forEach(function (button) {
                button.disabled = true;
                button.dataset.originalLabel = button.textContent;
                button.textContent = 'Generating...';
            });

            try {
                const tickets = await loadPortfolio();
                if (!tickets.length) {
                    throw new Error('Resolve an assigned ticket before generating your portfolio.');
                }
                const session = T.getSession();
                const displayName = session.displayName || 'Developer';
                const safeName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'developer';
                const file = new Blob([createPortfolioDocument(tickets, displayName)], { type: 'text/html;charset=utf-8' });
                const fileUrl = URL.createObjectURL(file);
                const link = document.createElement('a');
                link.href = fileUrl;
                link.download = safeName + '-portfolio.html';
                link.hidden = true;
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.setTimeout(function () { URL.revokeObjectURL(fileUrl); }, 1000);
                T.toast('success', 'Your portfolio was downloaded as a standalone HTML file.');
            } catch (err) {
                T.toast('error', err.message);
            } finally {
                buttons.forEach(function (button) {
                    button.disabled = false;
                    button.textContent = button.dataset.originalLabel;
                    delete button.dataset.originalLabel;
                });
            }
        }

        dom.generatePortfolioButtons.forEach(function (button) {
            button.addEventListener('click', generatePortfolio);
        });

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
            const loads = [loadActive(), loadDeveloperStats()];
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
        [[views.dashboard, loadActive], [views.queue, loadActive], [views.all, loadAll], [views.resolved, loadResolved], [views.portfolio, loadPortfolio]]
            .forEach(function (pair) {
                const view = pair[0];
                const load = pair[1];
                if (!view) return;
                new MutationObserver(function () {
                    if (!view.hidden) {
                        load().catch(function (err) { T.toast('error', err.message); });
                    }
                }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
                if (!view.hidden) {
                    load().catch(function (err) { T.toast('error', err.message); });
                }
            });
        loadPortfolio().catch(function (err) { T.toast('error', err.message); });
        loadDeveloperStats();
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
