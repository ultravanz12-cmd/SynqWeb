'use strict';

/**
 * Audit Logs & Login Sessions Module (Super Admin, staff portal).
 *
 * Backed by PostgreSQL via:
 *   GET /api/audit/logs      (paginated events + KPI summary + facets)
 *   GET /api/audit/sessions  (account login/logout sessions + IP + duration)
 *   GET /api/audit/export    (CSV download with current filters)
 *
 * Uses DocumentFragment batching, debounced search, zero innerHTML (XSS-safe),
 * and SynqTickets accessible dialog helpers.
 */
(function () {
    const view = document.getElementById('view-audit-logs');
    if (!view) return;

    const T = window.SynqTickets;
    const SESSION_KEY = 'ticketing_active_session';

    // Only the Super Admin reads the audit trail (the API answers 403 to others)
    function signedInRole() {
        try {
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && parsed.role ? parsed.role : '';
        } catch (_err) {
            return '';
        }
    }
    if (signedInRole() !== 'leadtech') return;

    const els = {
        tabEvents: document.getElementById('audit-tab-events'),
        tabSessions: document.getElementById('audit-tab-sessions'),
        panelEvents: document.getElementById('audit-panel-events'),
        panelSessions: document.getElementById('audit-panel-sessions'),
        refreshBtn: document.getElementById('audit-refresh-btn'),

        // KPI cards
        kpiTotal: document.getElementById('audit-kpi-total'),
        kpiTotalSub: document.getElementById('audit-kpi-total-sub'),
        kpiSessions: document.getElementById('audit-kpi-sessions'),
        kpiSessionsSub: document.getElementById('audit-kpi-sessions-sub'),
        kpiIps: document.getElementById('audit-kpi-ips'),
        kpiIpsSub: document.getElementById('audit-kpi-ips-sub'),
        kpiCritical: document.getElementById('audit-kpi-critical'),
        kpiCriticalSub: document.getElementById('audit-kpi-critical-sub'),

        // Activity filters & table
        sessionBanner: document.getElementById('audit-session-banner'),
        sessionBannerText: document.getElementById('audit-session-banner-text'),
        clearSessionBtn: document.getElementById('audit-clear-session-btn'),
        filterRange: document.getElementById('audit-filter-range'),
        filterCategory: document.getElementById('audit-filter-category'),
        filterActor: document.getElementById('audit-filter-actor'),
        filterSeverity: document.getElementById('audit-filter-severity'),
        searchInput: document.getElementById('audit-search-input'),
        exportBtn: document.getElementById('audit-export-btn'),
        resetBtn: document.getElementById('audit-reset-btn'),
        lastUpdated: document.getElementById('audit-last-updated'),
        tbody: view.querySelector('#audit-logs-tbody'),
        paginationInfo: document.getElementById('audit-pagination-info'),
        paginationNav: document.getElementById('audit-pagination-nav'),

        // Sessions filters & table
        sessionsStatus: document.getElementById('audit-sessions-status'),
        sessionsSearch: document.getElementById('audit-sessions-search'),
        sessionsTbody: document.getElementById('audit-sessions-tbody'),
        sessionsPageInfo: document.getElementById('audit-sessions-pagination-info'),
        sessionsPageNav: document.getElementById('audit-sessions-pagination-nav'),

        // Event Detail Modal
        detailModal: document.getElementById('audit-detail-modal'),
        detailTitle: document.getElementById('audit-detail-title'),
        detailClose: document.getElementById('audit-detail-close'),
        detailDone: document.getElementById('audit-detail-done'),
        detailFacts: document.getElementById('audit-detail-facts'),
        detailDesc: document.getElementById('audit-detail-description'),
        detailUa: document.getElementById('audit-detail-ua'),
        detailMeta: document.getElementById('audit-detail-meta'),
        detailSessionBtn: document.getElementById('audit-detail-session-btn'),
    };

    const ACTION_LABELS = {
        'auth.login': 'Signed In',
        'auth.logout': 'Signed Out',
        'auth.login_failed': 'Failed Login',
        'auth.login_disabled': 'Disabled Login Blocked',
        'auth.login_locked': 'Account Locked',
        'view.page': 'Page Viewed',
        'view.module': 'Module Viewed',
        'ui.click': 'Clicked Control',
        'ui.filter': 'Changed Filter',
        'ui.search': 'Searched',
        'ui.submit': 'Submitted Form',
        'audit.exported': 'Exported Audit CSV',
        'ticket.created': 'Ticket Reported',
        'ticket.viewed': 'Ticket Viewed',
        'ticket.assigned': 'Ticket Assigned',
        'ticket.reassigned': 'Ticket Reassigned',
        'ticket.priority_changed': 'Priority Changed',
        'ticket.started': 'Work Started',
        'ticket.resolved': 'Ticket Resolved',
        'ticket.confirmed': 'Fix Confirmed',
        'ticket.reopened': 'Ticket Reopened',
        'ticket.closed': 'Ticket Closed',
        'team.developer_created': 'Dev Account Created',
        'team.member_added': 'Added to Dev Team',
        'team.member_updated': 'Dev Profile Updated',
        'team.profile_self_updated': 'Dev Edited Own Profile',
        'team.profile_setup_completed': 'Dev Profile Set Up',
        'team.member_removed': 'Removed from Team',
        'team.specialty_requested': 'Specialty Requested',
        'team.specialty_cancelled': 'Specialty Cancelled',
        'team.specialty_approved': 'Specialty Approved',
        'team.specialty_rejected': 'Specialty Rejected',
        'account.created': 'Account Created',
        'account.updated': 'Account Updated',
        'account.disabled': 'Account Disabled',
        'account.deleted': 'Account Deleted',
        'settings.updated': 'Settings Updated',
        'project.created': 'Project Created',
        'project.updated': 'Project Updated',
        'project.deleted': 'Project Deleted',
        'portfolio.created': 'Portfolio Added',
        'portfolio.deleted': 'Portfolio Deleted',
    };

    const PORTAL_LABELS = {
        leadtech: 'Super Admin Console',
        admin: 'Admin Console',
        dev: 'Dev Portal',
        enduser: 'End User Portal',
        login: 'Login Page',
        api: 'API',
    };

    const state = {
        activeTab: 'events',
        eventsPage: 1,
        eventsLimit: 10,
        sessionsPage: 1,
        sessionsLimit: 10,
        sessionId: '',
        sessionLabel: '',
        eventsById: new Map(),
        activeEvent: null,
        actorsLoaded: false,
        eventsReqSeq: 0,
        sessionsReqSeq: 0,
    };

    function getToken() {
        try {
            if (T && typeof T.getSession === 'function') {
                const s = T.getSession();
                if (s && s.token) return s.token;
            }
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && parsed.token ? parsed.token : '';
        } catch (_err) {
            return '';
        }
    }

    function formatTime(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '—';
        return d.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    }

    function formatDuration(seconds) {
        const s = Number(seconds || 0);
        if (s < 60) return s + 's';
        const mins = Math.floor(s / 60);
        if (mins < 60) return mins + 'm ' + (s % 60) + 's';
        const hrs = Math.floor(mins / 60);
        return hrs + 'h ' + (mins % 60) + 'm';
    }

    function initials(name) {
        const parts = String(name || 'SY').trim().split(/\s+/);
        return ((parts[0] ? parts[0][0] : '') + (parts[1] ? parts[1][0] : (parts[0] && parts[0][1]) || '')).toUpperCase() || 'SY';
    }

    function formatAction(action) {
        return ACTION_LABELS[action] || String(action || 'Event');
    }

    function actionBadgeClass(ev) {
        if (ev.severity === 'critical' || ev.action === 'auth.login_locked' || ev.action === 'account.deleted') {
            return 'badge badge--danger-solid';
        }
        if (ev.severity === 'warning' || ev.action === 'auth.login_failed' || ev.action === 'account.disabled' || ev.action === 'ticket.reopened') {
            return 'badge badge--warning-solid';
        }
        if (ev.action === 'auth.login' || ev.action === 'ticket.resolved' || ev.action === 'ticket.confirmed' || ev.action === 'ticket.closed') {
            return 'badge badge--success-soft';
        }
        if (ev.action === 'auth.logout') {
            return 'badge badge--neutral-soft';
        }
        if (ev.category === 'navigation') {
            return 'badge badge--tertiary-soft';
        }
        if (ev.category === 'ui') {
            return 'badge badge--neutral-soft';
        }
        return 'badge badge--primary-soft';
    }

    function avatarClass(role) {
        if (role === 'leadtech' || role === 'admin') return 'avatar avatar--xs avatar--lead';
        if (role === 'dev') return 'avatar avatar--xs avatar--blue';
        return 'avatar avatar--xs avatar--neutral';
    }

    function summarizeBrowser(ua) {
        const text = String(ua || '');
        if (!text) return 'Unknown Client';
        let browser = 'Browser';
        if (/Edg\//i.test(text)) browser = 'Edge';
        else if (/Chrome\//i.test(text)) browser = 'Chrome';
        else if (/Firefox\//i.test(text)) browser = 'Firefox';
        else if (/Safari\//i.test(text) && !/Chrome\//i.test(text)) browser = 'Safari';
        else if (/curl|node|fetch/i.test(text)) browser = 'API Client';

        let os = '';
        if (/Windows/i.test(text)) os = 'Windows';
        else if (/Mac OS X/i.test(text)) os = 'macOS';
        else if (/Android/i.test(text)) os = 'Android';
        else if (/iPhone|iPad/i.test(text)) os = 'iOS';
        else if (/Linux/i.test(text)) os = 'Linux';

        return os ? browser + ' · ' + os : browser;
    }

    function buildQueryParams() {
        const params = new URLSearchParams();
        params.set('page', String(state.eventsPage));
        params.set('limit', String(state.eventsLimit));

        const range = els.filterRange ? els.filterRange.value : '0';
        const category = els.filterCategory ? els.filterCategory.value : 'all';
        const actor = els.filterActor ? els.filterActor.value : 'all';
        const severity = els.filterSeverity ? els.filterSeverity.value : 'all';
        const search = els.searchInput ? els.searchInput.value.trim() : '';

        if (range && range !== '0') params.set('rangeDays', range);
        if (category && category !== 'all') params.set('category', category);
        if (actor && actor !== 'all') params.set('actor', actor);
        if (severity && severity !== 'all') params.set('severity', severity);
        if (search) params.set('search', search);
        if (state.sessionId) params.set('sessionId', state.sessionId);

        return params;
    }

    function renderKpis(summary) {
        if (!summary) return;
        if (els.kpiTotal) els.kpiTotal.textContent = String(summary.totalEvents || 0);
        if (els.kpiTotalSub) {
            els.kpiTotalSub.textContent = (summary.events24h || 0) + ' in last 24h · ' + (summary.authEvents || 0) + ' auth';
        }
        if (els.kpiSessions) els.kpiSessions.textContent = String(summary.activeSessions || 0);
        if (els.kpiSessionsSub) {
            els.kpiSessionsSub.textContent = (summary.logins24h || 0) + ' logins in 24h · ' + (summary.totalSessions || 0) + ' total';
        }
        if (els.kpiIps) els.kpiIps.textContent = String(summary.uniqueIps || 0);
        if (els.kpiIpsSub) {
            els.kpiIpsSub.textContent = (summary.uiEvents || 0) + ' views & clicks tracked';
        }
        if (els.kpiCritical) els.kpiCritical.textContent = String(summary.criticalEvents || 0);
        if (els.kpiCriticalSub) {
            els.kpiCriticalSub.textContent = (summary.securityAlerts || 0) + ' warnings & security alerts';
        }
    }

function syncActorOptions(actors) {
    const select = els.filterActor;
    // The activity toolbar (and this filter) is optional markup.
    if (!select) return;
    if (!(select instanceof HTMLSelectElement)) {
        console.warn('[Audit Logs] #audit-filter-actor is not a <select>:', select);
        return;
    }
    if (!Array.isArray(actors)) return;

    const previous = select.value || 'all';
    const frag = document.createDocumentFragment();

    const def = document.createElement('option');
    def.value = 'all';
    def.textContent = 'Actor: All Users';
    frag.appendChild(def);

    for (const actor of actors) {
        if (!actor) continue;
        const value = actor.id || actor.name;
        if (!value) continue;

        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = (actor.name || value) + (actor.role ? ' (' + actor.role + ')' : '');
        frag.appendChild(opt);
    }

    select.textContent = '';
    select.appendChild(frag);
    const stillExists = Array.from(select.options).some((o) => o.value === String(previous));
    select.value = stillExists ? previous : 'all';
}
    function renderPagination(navEl, infoEl, pagination, label, onPage) {
        if (!navEl || !infoEl || !pagination) return;
        const { page, limit, total, totalPages } = pagination;
        if (total === 0) {
            infoEl.textContent = 'Showing 0 ' + label;
        } else {
            const start = (page - 1) * limit + 1;
            const end = Math.min(total, page * limit);
            infoEl.textContent = 'Showing ' + start + ' to ' + end + ' of ' + total + ' ' + label;
        }

        navEl.textContent = '';
        if (totalPages <= 1) return;

        const frag = document.createDocumentFragment();

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'page-btn';
        prevBtn.textContent = 'Previous';
        prevBtn.disabled = page <= 1;
        prevBtn.addEventListener('click', () => onPage(page - 1));
        frag.appendChild(prevBtn);

        const pages = [];
        for (let p = 1; p <= totalPages; p += 1) {
            if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) {
                pages.push(p);
            } else if (pages[pages.length - 1] !== '...') {
                pages.push('...');
            }
        }

        for (const p of pages) {
            if (p === '...') {
                const dots = document.createElement('span');
                dots.className = 'page-ellipsis';
                dots.setAttribute('aria-hidden', 'true');
                dots.textContent = '\u2026';
                frag.appendChild(dots);
            } else {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'page-btn' + (p === page ? ' is-active' : '');
                if (p === page) btn.setAttribute('aria-current', 'page');
                btn.textContent = String(p);
                btn.addEventListener('click', () => onPage(p));
                frag.appendChild(btn);
            }
        }

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'page-btn';
        nextBtn.textContent = 'Next';
        nextBtn.disabled = page >= totalPages;
        nextBtn.addEventListener('click', () => onPage(page + 1));
        frag.appendChild(nextBtn);

        navEl.appendChild(frag);
    }

    const EVENT_COLUMNS = 5;
    const SESSION_COLUMNS = 9;

    // One full-width row for an empty table or a load error (announced to screen readers).
    function renderMessageRow(tbody, colSpan, message, isError) {
        if (!tbody) return;
        tbody.textContent = '';
        const tr = document.createElement('tr');
        tr.className = isError ? 'empty-state-row empty-state-row--error' : 'empty-state-row';
        const td = document.createElement('td');
        td.colSpan = colSpan;
        const text = document.createElement('span');
        if (isError) text.setAttribute('role', 'alert');
        text.textContent = message;
        td.appendChild(text);
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    async function readErrorMessage(res, fallback) {
        try {
            const data = await res.json();
            if (data && typeof data.error === 'string' && data.error) return data.error;
        } catch (_err) {
            // Not JSON; use the fallback below
        }
        return fallback;
    }

    function renderEventRows(events) {
        if (!els.tbody) return;
        els.tbody.textContent = '';
        state.eventsById.clear();

        if (!events || events.length === 0) {
            renderMessageRow(els.tbody, EVENT_COLUMNS, 'No audit events match the selected filters.', false);
            return;
        }

        const frag = document.createDocumentFragment();
        for (const ev of events) {
            state.eventsById.set(ev.id, ev);
            const tr = document.createElement('tr');
            tr.className = 'audit-row--clickable';
            tr.title = 'Click to view full event details';

            // 1. Timestamp
            const tdTime = document.createElement('td');
            tdTime.className = 'cell-nowrap';
            tdTime.textContent = formatTime(ev.createdAt);
            tr.appendChild(tdTime);

            // 2. Actor
            const tdActor = document.createElement('td');
            const actorWrap = document.createElement('div');
            actorWrap.className = 'actor-cell';
            const avatar = document.createElement('span');
            avatar.className = avatarClass(ev.actorRole);
            avatar.setAttribute('aria-hidden', 'true');
            avatar.textContent = initials(ev.actorName);
            const actorCopy = document.createElement('div');
            actorCopy.className = 'audit-actor-copy';
            const actorName = document.createElement('span');
            actorName.className = 'cell-primary';
            actorName.textContent = ev.actorName || 'System';
            const actorRole = document.createElement('span');
            actorRole.className = 'cell-secondary';
            actorRole.textContent = ev.actorRole ? ev.actorRole.toUpperCase() : 'SYSTEM';
            actorCopy.appendChild(actorName);
            actorCopy.appendChild(actorRole);
            actorWrap.appendChild(avatar);
            actorWrap.appendChild(actorCopy);
            tdActor.appendChild(actorWrap);
            tr.appendChild(tdActor);

            // 3. Action badge
            const tdAction = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = actionBadgeClass(ev);
            badge.textContent = formatAction(ev.action);
            tdAction.appendChild(badge);
            tr.appendChild(tdAction);

            // 4. Target (includes native keyboard-focusable button trigger)
            const tdTarget = document.createElement('td');
            const targetText = ev.targetLabel || ev.targetId || '—';
            const triggerBtn = document.createElement('button');
            triggerBtn.type = 'button';
            triggerBtn.className = 'audit-row-trigger ' + (ev.targetType === 'ticket' ? 'link-ref' : 'cell-mono');
            triggerBtn.textContent = targetText.length > 36 ? targetText.slice(0, 35) + '\u2026' : targetText;
            triggerBtn.setAttribute('aria-label', 'Inspect ' + formatAction(ev.action) + ' on ' + targetText);
            triggerBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const fromKeyboard = e.detail === 0;
                if (!fromKeyboard) triggerBtn.blur();
                openEventModal(ev, triggerBtn, fromKeyboard);
            });
            tdTarget.appendChild(triggerBtn);
            tr.appendChild(tdTarget);

            // 5. Details
            const tdDetails = document.createElement('td');
            tdDetails.className = 'audit-details-cell';
            tdDetails.textContent = ev.details || ev.path || '—';
            tr.appendChild(tdDetails);

            // Clicking anywhere on the row opens the Event Details popup
            tr.addEventListener('click', () => {
                const selection = window.getSelection ? String(window.getSelection()) : '';
                if (selection.trim()) return;
                openEventModal(ev, triggerBtn, false);
            });

            frag.appendChild(tr);
        }

        els.tbody.appendChild(frag);
    }

    function renderSessionRows(sessions) {
        if (!els.sessionsTbody) return;
        els.sessionsTbody.textContent = '';

        if (!sessions || sessions.length === 0) {
            renderMessageRow(
                els.sessionsTbody,
                SESSION_COLUMNS,
                'No login sessions recorded yet. Sign in or out to populate session history.',
                false
            );
            return;
        }

        const frag = document.createDocumentFragment();
        for (const s of sessions) {
            const tr = document.createElement('tr');
            tr.className = 'audit-row--clickable';
            tr.title = 'Click to view all events from this session';

            // 1. Account
            const tdAcct = document.createElement('td');
            const wrap = document.createElement('div');
            wrap.className = 'actor-cell';
            const av = document.createElement('span');
            av.className = avatarClass(s.role);
            av.setAttribute('aria-hidden', 'true');
            av.textContent = initials(s.displayName || s.username);
            const info = document.createElement('div');
            info.className = 'audit-actor-copy';
            const nameEl = document.createElement('span');
            nameEl.className = 'cell-primary';
            nameEl.textContent = s.displayName || s.username;
            const subEl = document.createElement('span');
            subEl.className = 'cell-secondary';
            subEl.textContent = '@' + s.username;
            info.appendChild(nameEl);
            info.appendChild(subEl);
            wrap.appendChild(av);
            wrap.appendChild(info);
            tdAcct.appendChild(wrap);
            tr.appendChild(tdAcct);

            // 2. Role
            const tdRole = document.createElement('td');
            const roleBadge = document.createElement('span');
            roleBadge.className = s.role === 'leadtech' || s.role === 'admin' ? 'badge badge--primary-soft' : s.role === 'dev' ? 'badge badge--tertiary-soft' : 'badge badge--neutral-soft';
            roleBadge.textContent = ({ leadtech: 'SUPER ADMIN', admin: 'ADMIN', dev: 'DEVELOPER', enduser: 'END USER' })[s.role] || String(s.role || '').toUpperCase();
            tdRole.appendChild(roleBadge);
            tr.appendChild(tdRole);

            // 3. Status
            const tdStatus = document.createElement('td');
            const stBadge = document.createElement('span');
            stBadge.className = s.status === 'active' ? 'badge badge--success-soft' : 'badge badge--neutral-soft';
            stBadge.textContent = s.status === 'active' ? 'Active' : s.status === 'logged_out' ? 'Logged Out' : 'Expired';
            tdStatus.appendChild(stBadge);
            tr.appendChild(tdStatus);

            // 4. IP Address
            const tdIp = document.createElement('td');
            tdIp.className = 'cell-nowrap';
            const ipEl = document.createElement('span');
            ipEl.className = 'audit-ip-pill';
            ipEl.textContent = s.ipAddress || 'unknown';
            tdIp.appendChild(ipEl);
            tr.appendChild(tdIp);

            // 5. Client / Browser
            const tdClient = document.createElement('td');
            tdClient.textContent = summarizeBrowser(s.userAgent);
            tr.appendChild(tdClient);

            // 6. Login Time
            const tdLogin = document.createElement('td');
            tdLogin.className = 'cell-nowrap';
            tdLogin.textContent = formatTime(s.loginAt);
            tr.appendChild(tdLogin);

            // 7. Last Activity / Logout
            const tdEnd = document.createElement('td');
            tdEnd.className = 'cell-nowrap';
            tdEnd.textContent = s.logoutAt ? formatTime(s.logoutAt) : formatTime(s.lastSeenAt);
            const dur = document.createElement('span');
            dur.className = 'cell-secondary audit-portal-sub';
            dur.textContent = 'Duration: ' + formatDuration(s.durationSeconds);
            tdEnd.appendChild(dur);
            tr.appendChild(tdEnd);

            // 8. Event count
            const tdEvents = document.createElement('td');
            tdEvents.className = 'cell-nowrap';
            tdEvents.textContent = String(s.eventCount || 0) + ' actions';
            tr.appendChild(tdEvents);

            // 9. Trail button
            const tdTrail = document.createElement('td');
            tdTrail.className = 'text-right cell-nowrap';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn btn--outline btn--xs';
            btn.textContent = 'View Events';
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                filterBySession(s.id, (s.displayName || s.username) + ' (' + s.ipAddress + ')');
            });
            tdTrail.appendChild(btn);
            tr.appendChild(tdTrail);

            tr.addEventListener('click', () => {
                const selection = window.getSelection ? String(window.getSelection()) : '';
                if (selection.trim()) return;
                filterBySession(s.id, (s.displayName || s.username) + ' (' + s.ipAddress + ')');
            });

            frag.appendChild(tr);
        }

        els.sessionsTbody.appendChild(frag);
    }

    function openEventModal(ev, opener, fromKeyboard) {
        if (!els.detailModal) return;
        state.activeEvent = ev;

        if (els.detailTitle) {
            els.detailTitle.textContent = formatAction(ev.action) + ' (#' + ev.id + ')';
        }
        if (els.detailFacts) {
            els.detailFacts.textContent = '';
            const pairs = [
                ['Timestamp', formatTime(ev.createdAt)],
                ['Actor', (ev.actorName || 'System') + (ev.actorEmail ? ' (' + ev.actorEmail + ')' : '')],
                ['Role', (ev.actorRole || 'system').toUpperCase()],
                ['Category', ev.category || 'system'],
                ['Action Code', ev.action || '—'],
                ['Severity', (ev.severity || 'info').toUpperCase()],
                ['IP Address', ev.ipAddress || 'unknown'],
                ['Portal / Source', PORTAL_LABELS[ev.portal] || ev.portal || 'System'],
                ['Session ID', ev.sessionId || 'None'],
                ['Target', [ev.targetType, ev.targetLabel || ev.targetId].filter(Boolean).join(': ') || '—'],
                ['Request', [ev.httpMethod, ev.path].filter(Boolean).join(' ') || '—'],
            ];
            for (const [label, value] of pairs) {
                const pair = document.createElement('div');
                const dt = document.createElement('dt');
                dt.className = 'detail-label';
                dt.textContent = label;
                const dd = document.createElement('dd');
                dd.className = 'detail-value detail-value--wrap';
                dd.textContent = value;
                pair.appendChild(dt);
                pair.appendChild(dd);
                els.detailFacts.appendChild(pair);
            }
        }
        if (els.detailDesc) els.detailDesc.textContent = ev.details || 'No additional description recorded.';
        if (els.detailUa) els.detailUa.textContent = ev.userAgent || 'Not captured';
        if (els.detailMeta) {
            try {
                els.detailMeta.textContent = JSON.stringify(ev.metadata || {}, null, 2);
            } catch (_err) {
                els.detailMeta.textContent = '{}';
            }
        }
        if (els.detailSessionBtn) {
            els.detailSessionBtn.hidden = !ev.sessionId;
        }

        if (T && typeof T.openDialog === 'function') {
            T.openDialog(
                els.detailModal,
                els.detailClose,
                fromKeyboard ? opener : null,
                fromKeyboard
                    ? null
                    : () => {
                          window.requestAnimationFrame(() => {
                              if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                  document.activeElement.blur();
                              }
                          });
                      }
            );
        } else {
            els.detailModal.hidden = false;
        }
    }

    function closeEventModal() {
        if (!els.detailModal) return;
        if (T && typeof T.closeDialog === 'function') {
            T.closeDialog();
        } else {
            els.detailModal.hidden = true;
        }
    }

    function setSessionBanner() {
        if (!els.sessionBanner) return;
        if (!state.sessionId) {
            els.sessionBanner.hidden = true;
            return;
        }
        if (els.sessionBannerText) {
            els.sessionBannerText.textContent = 'Showing activity for session ' + state.sessionId + (state.sessionLabel ? ' — ' + state.sessionLabel : '');
        }
        els.sessionBanner.hidden = false;
    }

    function filterBySession(sessionId, label) {
        state.sessionId = sessionId || '';
        state.sessionLabel = label || '';
        state.eventsPage = 1;
        setSessionBanner();
        switchTab('events');
        loadAuditLogs();
    }

    function switchTab(tab) {
        state.activeTab = tab === 'sessions' ? 'sessions' : 'events';
        const isEvents = state.activeTab === 'events';
        if (els.tabEvents) {
            els.tabEvents.classList.toggle('is-active', isEvents);
            els.tabEvents.setAttribute('aria-selected', String(isEvents));
        }
        if (els.tabSessions) {
            els.tabSessions.classList.toggle('is-active', !isEvents);
            els.tabSessions.setAttribute('aria-selected', String(!isEvents));
        }
        if (els.panelEvents) els.panelEvents.hidden = !isEvents;
        if (els.panelSessions) els.panelSessions.hidden = isEvents;

        if (isEvents) {
            loadAuditLogs();
        } else {
            loadSessions();
        }
    }

    async function loadAuditLogs() {
        const token = getToken();
        if (!token) return;
        const reqId = ++state.eventsReqSeq;

        // Flush pending UI events first so the latest actions appear immediately
        if (window.SynqAudit && typeof window.SynqAudit.flush === 'function') {
            await window.SynqAudit.flush(false);
        }

        try {
            const params = buildQueryParams();
            const res = await fetch('/api/audit/logs?' + params.toString(), {
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-SynqWeb-Portal': 'leadtech',
                },
            });
            if (reqId !== state.eventsReqSeq) return;
            if (!res.ok) {
                const message = await readErrorMessage(res, 'Audit logs could not be loaded.');
                state.eventsById.clear();
                renderMessageRow(els.tbody, EVENT_COLUMNS, 'Could not load audit logs: ' + message, true);
                return;
            }
            const data = await res.json();
            if (reqId !== state.eventsReqSeq) return;

            renderKpis(data.summary);
            if (data.facets && Array.isArray(data.facets.actors)) {
                syncActorOptions(data.facets.actors);
            }
            renderEventRows(Array.isArray(data.events) ? data.events : []);
            renderPagination(els.paginationNav, els.paginationInfo, data.pagination, 'events', (nextPage) => {
                state.eventsPage = nextPage;
                loadAuditLogs();
            });
            if (els.lastUpdated) {
                els.lastUpdated.textContent = 'Updated ' + new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            }
        } catch (err) {
            console.error('[Audit Logs] Failed to load:', err);
            state.eventsById.clear();
            renderMessageRow(
                els.tbody,
                EVENT_COLUMNS,
                'Could not reach the server to load audit logs. Check your connection, then select Refresh.',
                true
            );
        }
    }

    async function loadSessions() {
        const token = getToken();
        if (!token) return;
        const reqId = ++state.sessionsReqSeq;

        const params = new URLSearchParams();
        params.set('page', String(state.sessionsPage));
        params.set('limit', String(state.sessionsLimit));
        if (els.sessionsStatus && els.sessionsStatus.value !== 'all') {
            params.set('status', els.sessionsStatus.value);
        }
        if (els.sessionsSearch && els.sessionsSearch.value.trim()) {
            params.set('search', els.sessionsSearch.value.trim());
        }

        try {
            const res = await fetch('/api/audit/sessions?' + params.toString(), {
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                    'X-SynqWeb-Portal': 'leadtech',
                },
            });
            if (reqId !== state.sessionsReqSeq) return;
            if (!res.ok) {
                const message = await readErrorMessage(res, 'Login sessions could not be loaded.');
                renderMessageRow(els.sessionsTbody, SESSION_COLUMNS, 'Could not load login sessions: ' + message, true);
                return;
            }
            const data = await res.json();
            if (reqId !== state.sessionsReqSeq) return;
            renderSessionRows(Array.isArray(data.sessions) ? data.sessions : []);
            renderPagination(els.sessionsPageNav, els.sessionsPageInfo, data.pagination, 'sessions', (nextPage) => {
                state.sessionsPage = nextPage;
                loadSessions();
            });
        } catch (err) {
            console.error('[Audit Sessions] Failed to load:', err);
            renderMessageRow(
                els.sessionsTbody,
                SESSION_COLUMNS,
                'Could not reach the server to load login sessions. Check your connection, then select Refresh.',
                true
            );
        }
    }

    async function exportCsv() {
        const token = getToken();
        if (!token) return;
        try {
            const params = buildQueryParams();
            params.delete('page');
            params.delete('limit');
            const res = await fetch('/api/audit/export?' + params.toString(), {
                headers: {
                    Authorization: 'Bearer ' + token,
                    'X-SynqWeb-Portal': 'leadtech',
                },
            });
            if (!res.ok) throw new Error('Export failed.');
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'synqweb-audit-logs-' + new Date().toISOString().slice(0, 10) + '.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            if (T && typeof T.toast === 'function') {
                T.toast('success', 'Audit logs exported to CSV.');
            }
            loadAuditLogs();
        } catch (_err) {
            if (T && typeof T.toast === 'function') {
                T.toast('error', 'Unable to export audit logs.');
            }
        }
    }

    // Wire tabs & refresh
    if (els.tabEvents) els.tabEvents.addEventListener('click', () => switchTab('events'));
    if (els.tabSessions) els.tabSessions.addEventListener('click', () => switchTab('sessions'));
    if (els.refreshBtn) {
        els.refreshBtn.addEventListener('click', () => {
            if (state.activeTab === 'sessions') {
                loadSessions();
                loadAuditLogs();
            } else {
                loadAuditLogs();
            }
        });
    }

    // Wire activity filters
    [els.filterRange, els.filterCategory, els.filterActor, els.filterSeverity].forEach((sel) => {
        if (!sel) return;
        sel.addEventListener('change', () => {
            state.eventsPage = 1;
            loadAuditLogs();
        });
    });

    if (els.searchInput) {
        let timer = null;
        const triggerEventSearch = () => {
            window.clearTimeout(timer);
            state.eventsPage = 1;
            loadAuditLogs();
        };
        els.searchInput.addEventListener('input', () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => {
                state.eventsPage = 1;
                loadAuditLogs();
            }, 220);
        });
        els.searchInput.addEventListener('search', triggerEventSearch);
        els.searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                triggerEventSearch();
            }
        });
    }

    if (els.clearSessionBtn) {
        els.clearSessionBtn.addEventListener('click', () => {
            state.sessionId = '';
            state.sessionLabel = '';
            state.eventsPage = 1;
            setSessionBanner();
            loadAuditLogs();
        });
    }

    if (els.resetBtn) {
        els.resetBtn.addEventListener('click', () => {
            state.eventsPage = 1;
            state.sessionId = '';
            state.sessionLabel = '';
            setSessionBanner();
            if (els.filterRange) els.filterRange.value = '0';
            if (els.filterCategory) els.filterCategory.value = 'all';
            if (els.filterActor) els.filterActor.value = 'all';
            if (els.filterSeverity) els.filterSeverity.value = 'all';
            if (els.searchInput) els.searchInput.value = '';
            loadAuditLogs();
        });
    }

    if (els.exportBtn) {
        els.exportBtn.addEventListener('click', exportCsv);
    }

    // Wire sessions filters
    if (els.sessionsStatus) {
        els.sessionsStatus.addEventListener('change', () => {
            state.sessionsPage = 1;
            loadSessions();
        });
    }
    if (els.sessionsSearch) {
        let sTimer = null;
        const triggerSessionSearch = () => {
            window.clearTimeout(sTimer);
            state.sessionsPage = 1;
            loadSessions();
        };
        els.sessionsSearch.addEventListener('input', () => {
            window.clearTimeout(sTimer);
            sTimer = window.setTimeout(() => {
                state.sessionsPage = 1;
                loadSessions();
            }, 220);
        });
        els.sessionsSearch.addEventListener('search', triggerSessionSearch);
        els.sessionsSearch.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                triggerSessionSearch();
            }
        });
    }

    // Wire Event Detail modal
    if (T && typeof T.bindDialog === 'function') {
        T.bindDialog(els.detailModal, [els.detailClose, els.detailDone]);
    } else {
        if (els.detailClose) els.detailClose.addEventListener('click', closeEventModal);
        if (els.detailDone) els.detailDone.addEventListener('click', closeEventModal);
    }

    if (els.detailSessionBtn) {
        els.detailSessionBtn.addEventListener('click', () => {
            const ev = state.activeEvent;
            closeEventModal();
            if (ev && ev.sessionId) {
                filterBySession(ev.sessionId, (ev.actorName || 'User') + ' (' + (ev.ipAddress || 'unknown') + ')');
            }
        });
    }

    // Refresh automatically whenever the Audit Logs module is opened
    const auditNav = document.querySelector('[data-module="audit-logs"]');
    if (auditNav) {
        auditNav.addEventListener('click', () => {
            window.setTimeout(() => {
                loadAuditLogs();
                if (state.activeTab === 'sessions') loadSessions();
            }, 120);
        });
    }

    window.addEventListener('hashchange', () => {
        if (window.location.hash === '#audit-logs') {
            loadAuditLogs();
        }
    });

    loadAuditLogs();
})();