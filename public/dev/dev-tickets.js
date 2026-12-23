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
            portfolioEntryButtons: Array.from(document.querySelectorAll('[data-generate-portfolio]')),
            portfolioModal: byId('developer-portfolio-modal'),
            portfolioModalClose: byId('portfolio-modal-close'),
            portfolioModalCancel: byId('portfolio-modal-cancel'),
            portfolioEditInfo: byId('portfolio-edit-info'),
            portfolioEditModal: byId('developer-portfolio-edit-modal'),
            portfolioEditModalClose: byId('portfolio-edit-modal-close'),
            portfolioEditModalCancel: byId('portfolio-edit-modal-cancel'),
            portfolioEditError: byId('portfolio-edit-error'),
            portfolioEditSubmit: byId('portfolio-edit-submit'),
            portfolioProfileMode: byId('portfolio-profile-mode'),
            portfolioDataError: byId('portfolio-data-error'),
            portfolioRetry: byId('portfolio-retry'),
            portfolioEmptyProfile: byId('portfolio-empty-profile'),
            portfolioForm: byId('developer-portfolio-form'),
            portfolioFields: {
                fullName: byId('portfolio-full-name'),
                professionalTitle: byId('portfolio-title'),
                email: byId('portfolio-email'),
                contactNumber: byId('portfolio-contact'),
                location: byId('portfolio-location'),
                bio: byId('portfolio-bio'),
                technicalSkills: byId('portfolio-skills')
            },
            portfolioPicture: byId('portfolio-picture'),
            portfolioPicturePreview: byId('portfolio-picture-preview'),
            portfolioTicketList: byId('portfolio-ticket-list'),
            portfolioTicketMeta: byId('portfolio-tickets-meta'),
            portfolioReview: byId('portfolio-review'),
            portfolioReviewPicture: byId('portfolio-review-picture'),
            portfolioReviewPictureEmpty: byId('portfolio-review-picture-empty'),
            portfolioGenerationError: byId('portfolio-generation-error'),
            portfolioGenerationHelp: byId('portfolio-generation-help'),
            portfolioGenerateSubmit: byId('portfolio-generate-submit'),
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
            portfolioPictureData: '',
            portfolioPhotoLoading: false,
            portfolioPhotoInvalid: false,
            portfolioProfileLoaded: false,
            portfolioTicketsLoaded: false,
            portfolioProfile: null,
            portfolioBusy: false,
            portfolioSaveBusy: false,
            portfolioOpener: null,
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
        const recentPager = T.createPager(dom.recentBody, { label: 'Recent assigned ticket pages', pageSize: 10, onChange: renderRecent });
        const queuePager = T.createPager(dom.queueBody, { label: 'Queue ticket pages', pageSize: 10, onChange: renderQueue });
        const allPager = T.createPager(dom.allBody, { label: 'All assigned ticket pages', pageSize: 10, onChange: renderAll });
        const resolvedPager = T.createPager(dom.resolvedBody, { label: 'Resolved history pages', pageSize: 10, onChange: renderResolved });
        const portfolioPager = T.createPager(dom.portfolioList, { label: 'Portfolio ticket pages', pageSize: 10, onChange: renderPortfolio });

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
            if (profile) fillPortfolioProfile(profile);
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
            document.dispatchEvent(new CustomEvent('synq:dev-stats', { detail: { profile: profile } }));
        }

        async function loadDeveloperStats() {
            try {
                const data = await T.api('/api/tickets/dev-stats');
                renderDeveloperStats(data);
            } catch (err) {
                document.dispatchEvent(new CustomEvent('synq:dev-stats', { detail: { error: err.message } }));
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
            fill(dom.recentBody, recentPager.slice(rows), 7, empty);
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
            fill(dom.queueBody, queuePager.slice(rows), 6, state.active.length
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
                recentPager.setPage(1);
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
            fill(dom.allBody, allPager.slice(rows), 6, state.all.length ? noMatchMessage() : 'No tickets with this status.');
            if (dom.allMeta) dom.allMeta.textContent = rows.length ? 'Showing ' + T.plural(rows.length, 'ticket') : '';
        }

        async function loadAll() {
            const status = dom.allStatus ? dom.allStatus.value : 'all';
            try {
                const data = await T.api('/api/tickets?status=' + encodeURIComponent(status) + '&limit=' + LIST_LIMIT);
                state.all = data.tickets || [];
                allPager.setPage(1);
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
            fill(dom.resolvedBody, resolvedPager.slice(rows), 7, state.resolved.length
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
                portfolioPager.slice(items),
                'No completed tickets have been assigned to you yet.'
            );
            if (dom.portfolioMeta) {
                dom.portfolioMeta.textContent = items.length
                    ? T.plural(items.length, 'completed ticket') + ' assigned to you'
                    : 'No completed tickets assigned to you yet.';
            }
            renderPortfolioFormTickets();
        }

        async function fetchPortfolioTickets() {
            const session = T.getSession();
            if (!session || typeof session.userId !== 'string' || !session.userId) {
                throw new Error('Your developer session could not be verified. Please sign in again.');
            }

            const query = '/api/tickets/portfolio?limit=' + LIST_LIMIT + '&page=';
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
                    tickets.push(ticket);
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
                    if (dom.portfolioTicketMeta) dom.portfolioTicketMeta.textContent = 'Could not load resolved tickets: ' + err.message;
                    renderPortfolioFormTickets(err.message);
                    throw err;
                })
                .finally(function () {
                    state.portfolioRequest = null;
                });
            return state.portfolioRequest;
        }

        function portfolioSkills() {
            const field = dom.portfolioFields.technicalSkills;
            return field ? field.value.split(',').map(function (skill) {
                return skill.trim();
            }).filter(Boolean) : [];
        }

        function setPortfolioFieldError(name, message) {
            const input = dom.portfolioFields[name];
            if (!input) return;
            const error = byId(input.id + '-error');
            if (error) error.textContent = message || '';
            input.setAttribute('aria-invalid', String(Boolean(message)));
        }

        function safeImageDataUrl(value) {
            return typeof value === 'string'
                && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
        }

        function setPortfolioPicture(dataUrl) {
            state.portfolioPictureData = safeImageDataUrl(dataUrl) ? dataUrl : '';
            if (!dom.portfolioPicturePreview) return;
            dom.portfolioPicturePreview.hidden = !state.portfolioPictureData;
            if (state.portfolioPictureData) {
                dom.portfolioPicturePreview.src = state.portfolioPictureData;
            } else {
                dom.portfolioPicturePreview.removeAttribute('src');
            }
        }

        function fillPortfolioProfile(profile) {
            const saved = profile || {};
            const session = T.getSession() || {};
            state.portfolioProfile = profile || null;
            const values = {
                fullName: saved.fullName || session.displayName || '',
                professionalTitle: saved.professionalTitle || '',
                email: saved.email || session.email || '',
                contactNumber: saved.contactNumber || '',
                location: saved.location || '',
                bio: saved.bio || '',
                technicalSkills: Array.isArray(saved.technicalSkills) ? saved.technicalSkills.join(', ') : ''
            };
            Object.keys(dom.portfolioFields).forEach(function (name) {
                const input = dom.portfolioFields[name];
                input.value = values[name];
                delete input.dataset.touched;
            });
            if (dom.portfolioPicture) dom.portfolioPicture.value = '';
            state.portfolioPhotoInvalid = false;
            const pictureError = byId('portfolio-picture-error');
            if (pictureError) pictureError.textContent = '';
            if (dom.portfolioPicture) dom.portfolioPicture.setAttribute('aria-invalid', 'false');
            setPortfolioPicture(saved.profilePicture || '');
            updatePortfolioForm();
        }

        function renderPortfolioFormTickets(errorMessage) {
            if (!dom.portfolioTicketList) return;
            const fragment = document.createDocumentFragment();
            if (errorMessage) {
                fragment.appendChild(T.el('li', 'portfolio-form__empty', 'Could not load resolved tickets. ' + errorMessage));
            } else if (!state.portfolio.length) {
                fragment.appendChild(T.el(
                    'li',
                    'portfolio-form__empty',
                    'No resolved tickets are available. You can still generate your portfolio.'
                ));
            } else {
                state.portfolio.forEach(function (ticket) {
                    const item = T.el('li', 'portfolio-form__ticket');
                    const details = T.el('div', 'portfolio-form__ticket-details');
                    details.appendChild(T.el(
                        'h3',
                        'portfolio-form__ticket-title',
                        ticket.title || 'Untitled ticket'
                    ));
                    details.appendChild(T.el(
                        'p',
                        'portfolio-form__ticket-copy',
                        'Ticket ID: ' + (ticket.code || ticket.id || 'Not available')
                    ));
                    details.appendChild(T.el(
                        'p',
                        'portfolio-form__ticket-copy',
                        'Description: ' + (ticket.description || 'No description provided.')
                    ));
                    details.appendChild(T.el(
                        'p',
                        'portfolio-form__ticket-copy',
                        'Resolution: ' + (ticket.resolutionNote || 'No resolution details provided.')
                    ));
                    const resolvedDate = ticket.resolvedAt ? T.formatDateTime(ticket.resolvedAt) : 'Date not available';
                    details.appendChild(T.el('p', 'portfolio-form__ticket-date', 'Date resolved: ' + resolvedDate));
                    item.appendChild(details);
                    fragment.appendChild(item);
                });
            }
            dom.portfolioTicketList.textContent = '';
            dom.portfolioTicketList.appendChild(fragment);
            if (dom.portfolioTicketMeta) {
                dom.portfolioTicketMeta.textContent = errorMessage
                    ? 'Ticket list could not be loaded.'
                    : state.portfolio.length
                        ? T.plural(state.portfolio.length, 'resolved ticket') + ' available for review'
                        : 'No resolved tickets available; you can still generate your portfolio.';
            }
            updatePortfolioForm();
        }

        // The profile row also holds the photo and description from the one-time
        // setup, so it can exist before the Portfolio form was ever saved. Only that
        // form saves the full name (and requires it).
        function portfolioInfoSaved(profile) {
            return Boolean(profile && typeof profile.fullName === 'string' && profile.fullName.trim());
        }

        function renderPortfolioReview() {
            const saved = portfolioInfoSaved(state.portfolioProfile);
            const profile = saved ? state.portfolioProfile : null;
            if (dom.portfolioEmptyProfile) {
                dom.portfolioEmptyProfile.hidden = !state.portfolioProfileLoaded || saved;
            }
            if (dom.portfolioEditInfo) dom.portfolioEditInfo.disabled = !state.portfolioProfileLoaded;
            if (dom.portfolioReview) {
                dom.portfolioReview.hidden = !profile;
                dom.portfolioReview.querySelectorAll('[data-review]').forEach(function (item) {
                    const key = item.dataset.review;
                    const value = key === 'technicalSkills'
                        ? profile && Array.isArray(profile.technicalSkills) ? profile.technicalSkills.join(', ') : ''
                        : profile && profile[key];
                    item.textContent = value || 'Not provided';
                });
            }
            const picture = profile && safeImageDataUrl(profile.profilePicture) ? profile.profilePicture : '';
            if (dom.portfolioReviewPicture) {
                dom.portfolioReviewPicture.hidden = !picture;
                if (picture) {
                    dom.portfolioReviewPicture.src = picture;
                    dom.portfolioReviewPicture.alt = 'Profile picture of ' + (profile.fullName || 'developer');
                } else {
                    dom.portfolioReviewPicture.removeAttribute('src');
                    dom.portfolioReviewPicture.alt = '';
                }
            }
            if (dom.portfolioReviewPictureEmpty) dom.portfolioReviewPictureEmpty.hidden = Boolean(picture) || !profile;
            const dataReady = state.portfolioProfileLoaded && state.portfolioTicketsLoaded;
            const profileReady = portfolioProfileIsComplete(profile);
            if (dom.portfolioGenerateSubmit) {
                dom.portfolioGenerateSubmit.disabled = !dataReady || !profileReady || state.portfolioBusy;
            }
            if (dom.portfolioGenerationHelp) {
                dom.portfolioGenerationHelp.textContent = !state.portfolioProfileLoaded
                    ? 'Wait for your saved profile to load.'
                    : !profileReady
                        ? 'Add your personal information with Edit Info before generating.'
                        : !state.portfolioTicketsLoaded
                            ? 'Wait for your latest resolved tickets to load.'
                            : 'Your portfolio will include every resolved ticket currently assigned to you.';
            }
        }

        function portfolioProfileIsComplete(profile) {
            return Boolean(profile
                && ['fullName', 'professionalTitle', 'email', 'contactNumber', 'location', 'bio']
                    .every(function (key) { return typeof profile[key] === 'string' && profile[key].trim(); })
                && Array.isArray(profile.technicalSkills)
                && profile.technicalSkills.length > 0
                && safeImageDataUrl(profile.profilePicture));
        }

        function portfolioFieldMessage(name, input) {
            if (!input.value.trim() || input.validity.valueMissing) return 'This field is required.';
            if (input.validity.typeMismatch) return 'Enter a valid email address.';
            if (name === 'technicalSkills' && !portfolioSkills().length) {
                return 'Enter at least one skill, separated by commas.';
            }
            if (name === 'technicalSkills' && portfolioSkills().length > 20) {
                return 'Enter no more than 20 technical skills.';
            }
            if (name === 'technicalSkills' && portfolioSkills().some(function (skill) { return skill.length > 60; })) {
                return 'Keep each technical skill to 60 characters or fewer.';
            }
            return '';
        }

        function portfolioFieldsAreValid() {
            return Object.keys(dom.portfolioFields).every(function (name) {
                return !portfolioFieldMessage(name, dom.portfolioFields[name]);
            });
        }

        function updatePortfolioForm(showAllErrors) {
            if (!dom.portfolioForm) return;
            Object.keys(dom.portfolioFields).forEach(function (name) {
                const input = dom.portfolioFields[name];
                const message = portfolioFieldMessage(name, input);
                const showError = showAllErrors || input.dataset.touched === 'true';
                setPortfolioFieldError(name, showError ? message : '');
            });
            const pictureError = byId('portfolio-picture-error');
            const pictureMessage = state.portfolioPhotoInvalid
                ? (pictureError && pictureError.textContent) || 'Choose a supported profile picture.'
                : state.portfolioPictureData ? '' : 'Choose a profile picture.';
            if (pictureError && (showAllErrors || state.portfolioPhotoInvalid || state.portfolioPictureData)) {
                pictureError.textContent = pictureMessage;
            }
            if (dom.portfolioPicture) {
                dom.portfolioPicture.setAttribute(
                    'aria-invalid',
                    String(Boolean(state.portfolioPhotoInvalid || (showAllErrors && !state.portfolioPictureData)))
                );
            }
            if (dom.portfolioEditSubmit) {
                dom.portfolioEditSubmit.disabled = state.portfolioSaveBusy || state.portfolioPhotoLoading;
            }
            renderPortfolioReview();
        }

        async function choosePortfolioPicture() {
            const input = dom.portfolioPicture;
            const file = input && input.files ? input.files[0] : null;
            if (!file) return;
            state.portfolioPhotoLoading = true;
            state.portfolioPhotoInvalid = false;
            const pictureError = byId('portfolio-picture-error');
            if (pictureError) pictureError.textContent = '';
            input.setAttribute('aria-invalid', 'false');
            updatePortfolioForm();
            try {
                setPortfolioPicture(await T.resizeAvatar(file));
            } catch (err) {
                state.portfolioPhotoInvalid = true;
                if (pictureError) pictureError.textContent = err.message;
                input.setAttribute('aria-invalid', 'true');
            } finally {
                input.value = '';
                state.portfolioPhotoLoading = false;
                updatePortfolioForm();
            }
        }

        async function loadPortfolioModalData() {
            if (dom.portfolioProfileMode) dom.portfolioProfileMode.textContent = 'Loading your saved information and latest tickets...';
            if (dom.portfolioDataError) {
                dom.portfolioDataError.hidden = true;
                dom.portfolioDataError.textContent = '';
            }
            if (dom.portfolioRetry) dom.portfolioRetry.hidden = true;
            state.portfolioProfileLoaded = false;
            state.portfolioTicketsLoaded = false;
            state.portfolioProfile = null;
            renderPortfolioReview();
            if (dom.portfolioTicketMeta) dom.portfolioTicketMeta.textContent = 'Loading the latest resolved tickets...';
            if (dom.portfolioTicketList) {
                dom.portfolioTicketList.textContent = '';
                dom.portfolioTicketList.appendChild(T.el('li', 'portfolio-form__empty', 'Loading your resolved tickets...'));
            }
            updatePortfolioForm();

            const failures = [];
            await Promise.all([
                T.api('/api/dev/portfolio/profile').then(function (data) {
                    if (!data || !Object.prototype.hasOwnProperty.call(data, 'profile')
                        || (data.profile !== null
                            && (typeof data.profile !== 'object' || Array.isArray(data.profile)))) {
                        throw new Error('The server returned invalid portfolio profile data.');
                    }
                    fillPortfolioProfile(data.profile);
                    state.portfolioProfileLoaded = true;
                    renderPortfolioReview();
                    if (dom.portfolioProfileMode) {
                        dom.portfolioProfileMode.textContent = portfolioInfoSaved(data.profile)
                            ? 'Your saved information is ready to review or update.'
                            : 'First time here? Add your details once and they will be saved for next time.';
                    }
                }).catch(function (err) {
                    failures.push('Profile: ' + err.message);
                }),
                fetchPortfolioTickets().then(function (tickets) {
                    state.portfolio = tickets;
                    state.portfolioTicketsLoaded = true;
                    renderPortfolio();
                    renderPortfolioFormTickets();
                }).catch(function (err) {
                    state.portfolio = [];
                    renderPortfolioFormTickets(err.message);
                    failures.push('Resolved tickets: ' + err.message);
                })
            ]);

            if (failures.length) {
                if (dom.portfolioDataError) {
                    dom.portfolioDataError.textContent = failures.join(' ');
                    dom.portfolioDataError.hidden = false;
                }
                if (dom.portfolioRetry) dom.portfolioRetry.hidden = false;
                if (dom.portfolioProfileMode) dom.portfolioProfileMode.textContent = 'Some portfolio information could not be loaded.';
            }
            updatePortfolioForm();
        }

        function openPortfolioForm(opener) {
            if (!dom.portfolioModal) return;
            state.portfolioOpener = opener || document.activeElement;
            T.openDialog(dom.portfolioModal, byId('portfolio-modal-title'), state.portfolioOpener);
            loadPortfolioModalData();
        }

        function closePortfolioEdit() {
            T.closeDialog(byId('portfolio-modal-title'));
        }

        function openPortfolioEdit() {
            if (!state.portfolioProfileLoaded || !dom.portfolioEditModal) return;
            fillPortfolioProfile(state.portfolioProfile);
            if (dom.portfolioEditError) {
                dom.portfolioEditError.hidden = true;
                dom.portfolioEditError.textContent = '';
            }
            if (dom.portfolioGenerationError) dom.portfolioGenerationError.hidden = true;
            T.openDialog(
                dom.portfolioEditModal,
                dom.portfolioFields.fullName,
                dom.portfolioEditInfo,
                function () {
                    T.openDialog(
                        dom.portfolioModal,
                        byId('portfolio-modal-title'),
                        state.portfolioOpener
                    );
                }
            );
        }

        function initPortfolioForm() {
            if (!dom.portfolioForm || !dom.portfolioModal || !dom.portfolioEditModal) return;
            T.bindDialog(dom.portfolioModal, [dom.portfolioModalClose, dom.portfolioModalCancel]);
            dom.portfolioEditModal.addEventListener('click', function (event) {
                if (event.target === dom.portfolioEditModal) closePortfolioEdit();
            });
            dom.portfolioEditModal.addEventListener('keydown', function (event) {
                if (event.key === 'Escape' && T.activeDialog() === dom.portfolioEditModal) {
                    event.preventDefault();
                    event.stopPropagation();
                    closePortfolioEdit();
                }
            });
            [dom.portfolioEditModalClose, dom.portfolioEditModalCancel].forEach(function (button) {
                if (button) button.addEventListener('click', closePortfolioEdit);
            });
            Object.keys(dom.portfolioFields).forEach(function (name) {
                const input = dom.portfolioFields[name];
                input.addEventListener('input', function () {
                    input.dataset.touched = 'true';
                    if (dom.portfolioEditError) dom.portfolioEditError.hidden = true;
                    updatePortfolioForm();
                });
                input.addEventListener('blur', function () {
                    input.dataset.touched = 'true';
                    updatePortfolioForm();
                });
            });
            if (dom.portfolioPicture) dom.portfolioPicture.addEventListener('change', choosePortfolioPicture);
            dom.portfolioForm.addEventListener('submit', savePortfolioInformation);
            if (dom.portfolioEditInfo) dom.portfolioEditInfo.addEventListener('click', openPortfolioEdit);
            if (dom.portfolioGenerateSubmit) {
                dom.portfolioGenerateSubmit.addEventListener('click', generatePortfolioFromReview);
            }
            dom.portfolioEntryButtons.forEach(function (button) {
                button.addEventListener('click', function () { openPortfolioForm(button); });
            });
            if (dom.portfolioRetry) dom.portfolioRetry.addEventListener('click', loadPortfolioModalData);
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

        function createPortfolioDocument(profile, tickets) {
            const generatedAt = new Date().toLocaleDateString();
            const skillsMarkup = profile.technicalSkills.map(function (skill) {
                return '<li>' + escapeHtml(skill) + '</li>';
            }).join('');
            const ticketMarkup = tickets.map(function (ticket) {
                const resolvedAt = ticket.resolvedAt ? T.formatDateTime(ticket.resolvedAt) : '';
                return '<article class="work-item">' +
                    '<h3>' + escapeHtml((ticket.code ? ticket.code + ' — ' : '') + (ticket.title || 'Untitled ticket')) + '</h3>' +
                    '<p><strong>Description:</strong> ' + escapeHtml(ticket.description || 'No description provided.') + '</p>' +
                    '<p><strong>Resolution:</strong> ' + escapeHtml(ticket.resolutionNote || 'No resolution details provided.') + '</p>' +
                    '<p class="date"><strong>Date resolved:</strong> ' + escapeHtml(resolvedAt || 'Date not available') + '</p>' +
                    '</article>';
            }).join('');
            const pictureMarkup = safeImageDataUrl(profile.profilePicture)
                ? '<img class="profile-picture" src="' + escapeHtml(profile.profilePicture) + '" alt="Profile picture of ' + escapeHtml(profile.fullName) + '">'
                : '';

            return '<!doctype html><html lang="en"><head><meta charset="UTF-8">' +
                '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
                '<title>' + escapeHtml(profile.fullName) + ' - Developer Portfolio</title>' +
                '<style>' +
                '*,*::before,*::after{box-sizing:border-box}body{max-width:900px;margin:48px auto;padding:0 24px;color:#172033;font:16px/1.6 Arial,sans-serif}' +
                'header{padding-bottom:20px;border-bottom:2px solid #244291}h1{margin:0;font-size:2rem}h2{margin:32px 0 8px}p,.date{color:#465266}' +
                '.profile{display:flex;align-items:center;gap:20px}.profile-picture{width:96px;height:96px;object-fit:cover;border-radius:50%}.contact{margin:4px 0}.work-item{padding:20px 0;border-bottom:1px solid #dce1ea;break-inside:avoid}.work-item h3{margin:0 0 8px;font-size:1.2rem}.work-item p{margin:6px 0}.date{font-size:.9rem}ul{padding-left:22px}' +
                '@media print{body{margin:0 auto;padding:0}a{color:inherit}}' +
                '@media(max-width:600px){body{margin:24px auto;padding:0 16px}.profile{align-items:flex-start;flex-direction:column}}' +
                '</style></head><body><header><div class="profile">' + pictureMarkup + '<div><h1>' +
                escapeHtml(profile.fullName) + '</h1><p>' + escapeHtml(profile.professionalTitle) +
                '</p></div></div><p class="contact">' + escapeHtml(profile.email) + ' · ' +
                escapeHtml(profile.contactNumber) + ' · ' + escapeHtml(profile.location) +
                '</p><p>' + escapeHtml(String(tickets.length)) + ' resolved support tickets · Generated ' +
                escapeHtml(generatedAt) + '</p></header><main><section><h2>Professional summary</h2><p>' +
                escapeHtml(profile.bio) + '</p></section><section><h2>Technical skills</h2><ul>' +
                skillsMarkup + '</ul></section><section><h2>Resolved support tickets</h2>' +
                ticketMarkup + '</section></main></body></html>';
        }

        function portfolioProfileFromForm() {
            return {
                fullName: dom.portfolioFields.fullName.value.trim(),
                professionalTitle: dom.portfolioFields.professionalTitle.value.trim(),
                email: dom.portfolioFields.email.value.trim(),
                contactNumber: dom.portfolioFields.contactNumber.value.trim(),
                location: dom.portfolioFields.location.value.trim(),
                bio: dom.portfolioFields.bio.value.trim(),
                technicalSkills: portfolioSkills(),
                profilePicture: state.portfolioPictureData
            };
        }

        async function savePortfolioInformation(event) {
            event.preventDefault();
            if (!dom.portfolioForm || state.portfolioSaveBusy) return;
            updatePortfolioForm(true);
            if (dom.portfolioForm.checkValidity() === false
                || !portfolioFieldsAreValid()
                || !portfolioSkills().length
                || !state.portfolioPictureData
                || state.portfolioPhotoLoading
                || state.portfolioPhotoInvalid) {
                const firstInvalid = dom.portfolioForm.querySelector('[aria-invalid="true"]');
                if (firstInvalid) firstInvalid.focus();
                return;
            }

            const profile = portfolioProfileFromForm();
            state.portfolioSaveBusy = true;
            if (dom.portfolioEditError) dom.portfolioEditError.hidden = true;
            if (dom.portfolioEditSubmit) dom.portfolioEditSubmit.textContent = 'Saving...';
            updatePortfolioForm();

            try {
                const data = await T.api('/api/dev/portfolio/profile', {
                    method: 'PUT',
                    body: profile
                });
                if (!data || !data.profile || typeof data.profile !== 'object' || Array.isArray(data.profile)) {
                    throw new Error('The server did not return the saved portfolio information.');
                }
                fillPortfolioProfile(data.profile);
                state.portfolioProfileLoaded = true;
                if (dom.portfolioProfileMode) {
                    dom.portfolioProfileMode.textContent = 'Your saved personal information is ready to review.';
                }
                renderPortfolioReview();
                // Same photo and description as Profile & Availability: refresh the
                // top bar (dev-profile.js) and the profile card (via the stats)
                document.dispatchEvent(new CustomEvent('synq:avatar-changed', {
                    detail: { avatarUrl: data.profile.profilePicture || '' }
                }));
                document.dispatchEvent(new CustomEvent('synq:profile-updated'));
                T.closeDialog(byId('portfolio-modal-title'));
                T.toast('success', 'Your portfolio information has been saved.');
            } catch (err) {
                const fieldErrors = err.fieldErrors || {};
                Object.keys(fieldErrors).forEach(function (name) {
                    if (name === 'profilePicture') {
                        const pictureError = byId('portfolio-picture-error');
                        if (pictureError) pictureError.textContent = fieldErrors[name];
                        state.portfolioPhotoInvalid = true;
                        if (dom.portfolioPicture) dom.portfolioPicture.setAttribute('aria-invalid', 'true');
                    } else if (dom.portfolioFields[name]) {
                        dom.portfolioFields[name].dataset.touched = 'true';
                        setPortfolioFieldError(name, fieldErrors[name]);
                    }
                });
                if (dom.portfolioEditError) {
                    dom.portfolioEditError.textContent = err.message;
                    dom.portfolioEditError.hidden = false;
                }
                T.toast('error', err.message);
            } finally {
                state.portfolioSaveBusy = false;
                if (dom.portfolioEditSubmit) dom.portfolioEditSubmit.textContent = 'Save Info';
                updatePortfolioForm();
            }
        }

        async function generatePortfolioFromReview() {
            if (state.portfolioBusy) return;
            const profile = state.portfolioProfile;
            if (!state.portfolioProfileLoaded || !state.portfolioTicketsLoaded || !portfolioProfileIsComplete(profile)) {
                if (dom.portfolioGenerationError) {
                    dom.portfolioGenerationError.textContent = 'Load your saved profile and resolved tickets before generating.';
                    dom.portfolioGenerationError.hidden = false;
                }
                return;
            }

            const submit = dom.portfolioGenerateSubmit;
            state.portfolioBusy = true;
            if (dom.portfolioGenerationError) dom.portfolioGenerationError.hidden = true;
            if (submit) submit.textContent = 'Generating...';
            renderPortfolioReview();

            try {
                const safeName = profile.fullName.toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '') || 'developer';
                const file = new Blob(
                    [createPortfolioDocument(profile, state.portfolio)],
                    { type: 'text/html;charset=utf-8' }
                );
                const fileUrl = URL.createObjectURL(file);
                const link = document.createElement('a');
                link.href = fileUrl;
                link.download = safeName + '-portfolio.html';
                link.hidden = true;
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.setTimeout(function () { URL.revokeObjectURL(fileUrl); }, 1000);
                T.closeDialog();
                T.toast('success', 'Your portfolio was downloaded as a standalone HTML file.');
            } catch (err) {
                if (dom.portfolioGenerationError) {
                    dom.portfolioGenerationError.textContent = 'Could not generate the portfolio. ' + err.message;
                    dom.portfolioGenerationError.hidden = false;
                }
                T.toast('error', err.message);
            } finally {
                state.portfolioBusy = false;
                if (submit) submit.textContent = 'Generate Portfolio';
                renderPortfolioReview();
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
                    document.dispatchEvent(new CustomEvent('synq:ticket-resolved', {
                        detail: { ticketId: ticket.id }
                    }));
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
            recentPager.setPage(1);
            queuePager.setPage(1);
            allPager.setPage(1);
            resolvedPager.setPage(1);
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
        initPortfolioForm();
        document.addEventListener('synq:ticket-resolved', function () {
            if (dom.portfolioModal && !dom.portfolioModal.hidden) loadPortfolioModalData();
        });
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
        // dev-profile.js saved the developer's own profile
        document.addEventListener('synq:profile-updated', loadDeveloperStats);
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
