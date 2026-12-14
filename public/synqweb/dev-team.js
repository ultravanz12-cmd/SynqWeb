/**
 * Dev Team module for the Lead Tech dashboard (#dev-team), the Dashboard's
 * "Dev Team Capacity" card, and the Admin review card for specialty change
 * requests in App Settings (#settings).
 *
 * Data comes from GET /api/workspace/team: developers on the team (account
 * joined with team profile and their ticket workload) and the active
 * developer accounts that can still be added. Tabs and the top-bar search
 * filter that cached data in the browser, so typing never triggers a request.
 *
 * A Lead Tech creates developer accounts here ("Add Developer"). A developer's
 * specialty is locked afterwards: a Lead Tech files a change request and an
 * Admin approves or rejects it in App Settings.
 *
 * Requests go through window.SynqTickets.api, which sends the login token.
 */
(function () {
    'use strict';

    const API_BASE = '/api/workspace/team';
    const SEARCH_DEBOUNCE_MS = 150;
    const CAPACITY_CARD_LIMIT = 5;
    const USERNAME_PATTERN = /^[A-Za-z0-9._@-]{3,60}$/;
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const TOAST_MS = 5000;
    const MAX_REASON_LENGTH = 200;
    const AVATAR_TONES = ['blue', 'amber', 'teal', 'slate', 'indigo', 'rose'];
    const FILTERS = ['all', 'available', 'at-capacity', 'out-of-office', 'pending-requests'];

    const STATUS_PILLS = {
        available: { className: 'status-pill status-pill--success', label: 'Active' },
        at_capacity: { className: 'status-pill status-pill--warning', label: 'At Capacity' },
        out_of_office: { className: 'status-pill status-pill--muted', label: 'Out of Office' },
        disabled: { className: 'status-pill status-pill--danger', label: 'Disabled' }
    };

    function byId(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function initials(name) {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        const letters = parts.slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('');
        return letters || 'DV';
    }

    function avatarTone(key) {
        let hash = 0;
        const s = String(key || '');
        for (let i = 0; i < s.length; i += 1) {
            hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
        }
        return AVATAR_TONES[hash % AVATAR_TONES.length];
    }

    function timeAgo(iso) {
        const then = Date.parse(iso);
        if (Number.isNaN(then)) return '';
        const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
        if (mins < 1) return 'just now';
        if (mins < 60) return mins + 'm ago';
        const hours = Math.round(mins / 60);
        if (hours < 24) return hours + 'h ago';
        return Math.round(hours / 24) + 'd ago';
    }

    function plural(n, word) {
        return n + ' ' + word + (n === 1 ? '' : 's');
    }

    // Authenticated JSON request (shared helper adds the login token)
    function requestJson(url, options) {
        if (!window.SynqTickets) {
            return Promise.reject(new Error('Page scripts did not load. Refresh the page.'));
        }
        return window.SynqTickets.api(url, options);
    }

    function setFieldError(input, errorEl, message) {
        if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (errorEl) errorEl.textContent = message || '';
    }

    function setFormError(node, message) {
        if (!node) return;
        node.textContent = message || '';
        node.hidden = !message;
    }

    // Shared fixed-position toast: never shifts the layout
    const toast = (function () {
        const node = byId('team-toast');
        let timer = null;
        return function showToast(type, message) {
            if (!node) return;
            window.clearTimeout(timer);
            node.className = 'team-toast ' + (type === 'error' ? 'team-toast--error' : 'team-toast--success');
            node.setAttribute('role', type === 'error' ? 'alert' : 'status');
            node.textContent = message;
            node.hidden = false;
            timer = window.setTimeout(function () {
                node.hidden = true;
            }, TOAST_MS);
        };
    })();

    // =====================================================================
    // Dev Team (Lead Tech)
    // =====================================================================
    function initDevTeam() {
        const view = byId('view-dev-team');
        const rosterBody = byId('team-roster-body');
        if (!view || !rosterBody) {
            return;
        }

        const dom = {
            addBtn: byId('team-add-dev-btn'),
            tabs: Array.from(document.querySelectorAll('#team-filter-tabs [data-team-filter]')),
            panel: byId('team-roster-panel'),
            rosterTitle: byId('team-roster-title'),
            rosterMeta: byId('team-roster-meta'),
            search: byId('global-search-input'),
            dashboardView: byId('view-dashboard'),
            capacityList: byId('dev-capacity-list'),
            dashboardAddBtn: byId('add-dev-btn'),
            health: {
                load: byId('team-health-load'),
                loadSub: byId('team-health-load-sub'),
                backlog: byId('team-health-backlog'),
                duty: byId('team-health-duty'),
                expertise: byId('team-health-expertise')
            },
            add: {
                modal: byId('team-add-modal'),
                form: byId('team-add-form'),
                intro: byId('team-add-intro'),
                modeNew: byId('team-add-mode-new'),
                modeExisting: byId('team-add-mode-existing'),
                existingCount: byId('team-add-existing-count'),
                newFields: byId('team-add-new-fields'),
                fields: byId('team-add-fields'),
                summary: byId('team-add-summary'),
                developer: byId('team-add-developer'),
                developerError: byId('team-add-developer-error'),
                name: byId('team-add-name'),
                email: byId('team-add-email'),
                specialty: byId('team-add-specialty'),
                capacity: byId('team-add-capacity'),
                capacityError: byId('team-add-capacity-error'),
                formError: byId('team-add-error'),
                submit: byId('team-add-submit'),
                cancel: byId('team-add-cancel'),
                close: byId('team-add-close')
            },
            newDev: {
                name: byId('team-new-name'),
                nameError: byId('team-new-name-error'),
                username: byId('team-new-username'),
                usernameError: byId('team-new-username-error'),
                email: byId('team-new-email'),
                emailError: byId('team-new-email-error'),
                specialty: byId('team-new-specialty'),
                specialtyError: byId('team-new-specialty-error'),
                password: byId('team-new-password'),
                passwordError: byId('team-new-password-error')
            },
            menu: byId('team-action-menu'),
            member: {
                modal: byId('team-member-modal'),
                subtitle: byId('team-member-subtitle'),
                title: byId('team-member-title'),
                form: byId('team-member-form'),
                specialty: byId('team-member-specialty'),
                capacity: byId('team-member-capacity'),
                capacityError: byId('team-member-capacity-error'),
                availability: byId('team-member-availability'),
                note: byId('team-member-note'),
                error: byId('team-member-error'),
                submit: byId('team-member-submit'),
                cancel: byId('team-member-cancel'),
                close: byId('team-member-close')
            },
            specialty: {
                modal: byId('team-specialty-modal'),
                title: byId('team-specialty-title'),
                form: byId('team-specialty-form'),
                current: byId('team-specialty-current'),
                requested: byId('team-specialty-requested'),
                requestedError: byId('team-specialty-requested-error'),
                reason: byId('team-specialty-reason'),
                reasonError: byId('team-specialty-reason-error'),
                error: byId('team-specialty-error'),
                submit: byId('team-specialty-submit'),
                cancel: byId('team-specialty-cancel'),
                close: byId('team-specialty-close')
            },
            confirm: {
                modal: byId('team-confirm-modal'),
                title: byId('team-confirm-title'),
                message: byId('team-confirm-message'),
                error: byId('team-confirm-error'),
                btn: byId('team-confirm-btn'),
                cancel: byId('team-confirm-cancel'),
                close: byId('team-confirm-close')
            },
            tickets: {
                modal: byId('team-tickets-modal'),
                title: byId('team-tickets-title'),
                summary: byId('team-tickets-summary'),
                list: byId('team-tickets-list'),
                queue: byId('team-tickets-queue'),
                done: byId('team-tickets-done'),
                close: byId('team-tickets-close')
            }
        };

        const state = {
            members: [],
            candidates: [],
            summary: null,
            openTickets: [],
            openCount: 0,
            addMode: 'new',
            loaded: false,
            loading: false,
            filter: 'all',
            query: '',
            menuOwner: null,
            menuItems: [],
            activeDialog: null,
            returnFocus: null,
            editingMember: null,
            confirmAction: null,
            busy: false
        };

        let searchTimer = null;

        // ------------------------------------------------------------------
        // Filtering
        // ------------------------------------------------------------------
        function memberMatchesFilter(m, filter) {
            if (filter === 'available') return m.teamStatus === 'available';
            if (filter === 'at-capacity') return m.teamStatus === 'at_capacity';
            if (filter === 'out-of-office') return m.teamStatus === 'out_of_office';
            if (filter === 'pending-requests') return Boolean(m.pendingSpecialtyRequest);
            return true;
        }

        function visibleMembers() {
            const q = state.query;
            return state.members.filter(function (m) {
                if (!memberMatchesFilter(m, state.filter)) return false;
                if (!q) return true;
                const parts = [m.displayName, m.email, m.username, m.specialty, m.roleLabel];
                return parts.some(function (p) {
                    return String(p || '').toLowerCase().indexOf(q) !== -1;
                });
            });
        }

        // ------------------------------------------------------------------
        // Rendering
        // ------------------------------------------------------------------
        function buildUserCell(name, email, toneKey) {
            const wrap = el('div', 'user-cell');
            const avatar = el('span', 'avatar avatar--' + avatarTone(toneKey), initials(name));
            avatar.setAttribute('aria-hidden', 'true');
            const text = el('div');
            text.appendChild(el('div', 'cell-primary', name));
            text.appendChild(el('div', 'cell-secondary', email));
            wrap.appendChild(avatar);
            wrap.appendChild(text);
            return wrap;
        }

        function buildLoadCell(m) {
            const td = el('td');
            if (m.teamStatus === 'disabled' || m.teamStatus === 'out_of_office') {
                td.className = 'text-muted';
                td.textContent = '—';
                return td;
            }
            const pct = m.capacity > 0 ? Math.min(100, Math.round((m.activeTickets / m.capacity) * 100)) : 0;
            let tone = 'success';
            if (pct >= 100) tone = 'danger';
            else if (pct >= 80) tone = 'warning';
            else if (pct === 0) tone = 'neutral';

            const cell = el('div', 'load-cell');
            cell.appendChild(el('span', 'load-cell__text', m.activeTickets + ' / ' + m.capacity + ' tickets active'));
            const row = el('div', 'load-cell__row');
            const track = el('div', 'progress-track');
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', 'Workload for ' + m.displayName);
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', String(m.capacity));
            track.setAttribute('aria-valuenow', String(Math.min(m.activeTickets, m.capacity)));
            const fill = el('span', 'progress-fill progress-fill--' + tone);
            fill.style.width = pct + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(el('span', 'load-cell__pct', pct + '%'));
            cell.appendChild(row);
            td.appendChild(cell);
            return td;
        }

        function buildMemberRow(m) {
            const tr = el('tr');
            tr.dataset.memberId = m.id;

            const who = el('td');
            who.appendChild(buildUserCell(m.displayName, m.email, m.id));

            const spec = el('td');
            spec.appendChild(el('span', 'tag-neutral', m.specialty));
            if (m.pendingSpecialtyRequest) {
                spec.appendChild(el('div', 'status-note',
                    'Requested: ' + m.pendingSpecialtyRequest.requestedSpecialty + ' (awaiting Admin)'));
            }

            const critical = el('td');
            if (m.teamStatus === 'disabled' || m.teamStatus === 'out_of_office') {
                critical.className = 'text-muted';
                critical.textContent = '—';
            } else {
                critical.appendChild(el(
                    'span',
                    m.criticalTickets > 0 ? 'badge badge--danger-soft' : 'badge badge--neutral-soft',
                    m.criticalTickets + ' Critical'
                ));
            }

            const sla = el('td');
            if (typeof m.slaOnTimePct === 'number') {
                sla.className = 'text-medium';
                sla.textContent = m.slaOnTimePct + '% on-time';
            } else {
                sla.className = 'text-muted';
                sla.textContent = 'No data yet';
            }

            const status = el('td');
            const pill = STATUS_PILLS[m.teamStatus] || STATUS_PILLS.available;
            status.appendChild(el('span', pill.className, pill.label));
            if (m.teamStatus === 'out_of_office' && m.availabilityNote) {
                status.appendChild(el('div', 'status-note', m.availabilityNote));
            }

            const actions = el('td');
            const group = el('div', 'action-group');
            const viewBtn = el('button', 'btn btn--outline btn--xs', 'View Tickets');
            viewBtn.type = 'button';
            viewBtn.dataset.action = 'view-tickets';
            viewBtn.dataset.focusKey = 'view:' + m.id;
            viewBtn.setAttribute('aria-label', 'View tickets for ' + m.displayName);
            group.appendChild(viewBtn);

            const kebab = el('button', 'btn-kebab', '⋮');
            kebab.type = 'button';
            kebab.dataset.action = 'member-menu';
            kebab.dataset.focusKey = 'menu:' + m.id;
            kebab.setAttribute('aria-label', 'More actions for ' + m.displayName);
            kebab.setAttribute('aria-haspopup', 'menu');
            kebab.setAttribute('aria-expanded', 'false');
            kebab.setAttribute('aria-controls', 'team-action-menu');
            group.appendChild(kebab);
            actions.appendChild(group);

            tr.appendChild(who);
            tr.appendChild(spec);
            tr.appendChild(buildLoadCell(m));
            tr.appendChild(critical);
            tr.appendChild(sla);
            tr.appendChild(status);
            tr.appendChild(actions);
            return tr;
        }

        function emptyRow(message) {
            const tr = el('tr', 'empty-state-row');
            const td = el('td', null, message);
            td.colSpan = 7;
            tr.appendChild(td);
            return tr;
        }

        function emptyMessage() {
            if (state.query) return 'No team members match "' + state.query + '".';
            switch (state.filter) {
                case 'available': return 'No developers are available right now.';
                case 'at-capacity': return 'Nobody is at capacity.';
                case 'out-of-office': return 'Nobody is out of office.';
                case 'pending-requests': return 'No specialty change requests are waiting for an Admin.';
                default: return 'No developers on the team yet. Use "Add Developer" to create their account.';
            }
        }

        function renderRoster() {
            const rows = visibleMembers();
            const fragment = document.createDocumentFragment();
            rows.forEach(function (m) { fragment.appendChild(buildMemberRow(m)); });
            if (!rows.length) fragment.appendChild(emptyRow(emptyMessage()));
            rosterBody.textContent = '';
            rosterBody.appendChild(fragment);

            if (dom.rosterMeta) {
                const total = state.members.length;
                const people = total === 1 ? '1 person' : total + ' people';
                dom.rosterMeta.textContent = rows.length === total ? people : 'Showing ' + rows.length + ' of ' + people;
            }
        }

        function renderCounts() {
            const s = state.summary || {};
            const counts = {
                all: s.members || 0,
                available: s.available || 0,
                'at-capacity': s.atCapacity || 0,
                'out-of-office': s.outOfOffice || 0,
                'pending-requests': s.pendingRequests || 0
            };
            dom.tabs.forEach(function (tab) {
                const badge = tab.querySelector('[data-team-count]');
                if (badge) badge.textContent = '(' + (counts[tab.dataset.teamFilter] || 0) + ')';
            });
        }

        function renderHealth() {
            const h = dom.health;
            const s = state.summary;
            if (!s) return;

            if (h.load) {
                h.load.textContent = s.onDutyCapacity > 0
                    ? s.onDutyActiveTickets + ' / ' + s.onDutyCapacity + ' max capacity'
                    : 'No on-duty capacity';
            }
            if (h.loadSub) {
                h.loadSub.textContent = s.onDutyCapacity > 0
                    ? Math.round((s.onDutyActiveTickets / s.onDutyCapacity) * 100) + '% total load'
                    : 'Add developers or mark them available';
            }

            if (h.backlog) {
                h.backlog.textContent = plural(state.openCount, 'ticket') + ' waiting';
            }
            if (h.duty) {
                const onDuty = (s.available || 0) + (s.atCapacity || 0);
                h.duty.textContent = plural(onDuty, 'dev') + ' active, ' + (s.outOfOffice || 0) + ' out of office' +
                    (s.disabled ? ', ' + s.disabled + ' disabled' : '');
            }
            if (h.expertise) {
                const tally = new Map();
                state.openTickets.forEach(function (t) {
                    if (t.category) tally.set(t.category, (tally.get(t.category) || 0) + 1);
                });
                const top = Array.from(tally.entries())
                    .sort(function (a, b) { return b[1] - a[1]; })
                    .slice(0, 2)
                    .map(function (entry) { return entry[0]; });
                h.expertise.textContent = top.length ? top.join(', ') : 'No unassigned tickets';
            }
        }

        // Dashboard "Dev Team Capacity" card: the busiest on-duty developers
        function renderCapacityCard() {
            const list = dom.capacityList;
            if (!list) return;
            const onDuty = state.members.filter(function (m) {
                return m.teamStatus === 'available' || m.teamStatus === 'at_capacity';
            }).sort(function (a, b) {
                return (b.activeTickets / b.capacity) - (a.activeTickets / a.capacity) ||
                    a.displayName.localeCompare(b.displayName);
            });
            const fragment = document.createDocumentFragment();
            onDuty.slice(0, CAPACITY_CARD_LIMIT).forEach(function (m) {
                const li = el('li', 'capacity-item');
                const who = el('div', 'capacity-item__user');
                const avatar = el('span', 'avatar avatar--' + avatarTone(m.id), initials(m.displayName));
                avatar.setAttribute('aria-hidden', 'true');
                const text = el('div');
                text.appendChild(el('div', 'cell-primary', m.displayName));
                text.appendChild(el('div', 'cell-secondary', m.specialty));
                who.appendChild(avatar);
                who.appendChild(text);

                const pct = Math.min(100, Math.round((m.activeTickets / m.capacity) * 100));
                const meter = el('div', 'capacity-item__meter');
                meter.appendChild(el('span', 'meter-label', m.activeTickets + '/' + m.capacity + ' active'));
                const track = el('div', 'progress-track');
                track.setAttribute('role', 'progressbar');
                track.setAttribute('aria-label', 'Workload for ' + m.displayName);
                track.setAttribute('aria-valuemin', '0');
                track.setAttribute('aria-valuemax', String(m.capacity));
                track.setAttribute('aria-valuenow', String(Math.min(m.activeTickets, m.capacity)));
                const fill = el('span', 'progress-fill progress-fill--' + (pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'success'));
                fill.style.width = pct + '%';
                track.appendChild(fill);
                meter.appendChild(track);

                const pill = STATUS_PILLS[m.teamStatus] || STATUS_PILLS.available;
                li.appendChild(who);
                li.appendChild(meter);
                li.appendChild(el('span', pill.className, pill.label));
                fragment.appendChild(li);
            });
            if (!onDuty.length) {
                fragment.appendChild(el('li', 'capacity-empty', state.members.length
                    ? 'Nobody is on duty right now.'
                    : 'No developers yet. Use "+ Add Dev" to create one.'));
            } else if (onDuty.length > CAPACITY_CARD_LIMIT) {
                fragment.appendChild(el('li', 'capacity-empty',
                    '+ ' + (onDuty.length - CAPACITY_CARD_LIMIT) + ' more on duty. See Dev Team.'));
            }
            list.textContent = '';
            list.appendChild(fragment);
        }

        // ------------------------------------------------------------------
        // Add Developer dialog: create a developer account (default) or add an
        // existing developer account. Name, email and specialty of an existing
        // account come from the account and cannot be changed here.
        // ------------------------------------------------------------------
        function findCandidate(id) {
            return state.candidates.find(function (c) { return c.id === id; }) || null;
        }

        function showCandidateSummary() {
            const a = dom.add;
            const candidate = a.developer ? findCandidate(a.developer.value) : null;
            if (a.summary) a.summary.hidden = !candidate;
            if (a.name) a.name.textContent = candidate ? candidate.displayName : '';
            if (a.email) a.email.textContent = candidate ? candidate.email : '';
            if (a.specialty) a.specialty.textContent = candidate ? candidate.specialty : '';
        }

        function applyAddMode(mode, moveFocus) {
            const a = dom.add;
            const existing = mode === 'existing' && state.candidates.length > 0;
            state.addMode = existing ? 'existing' : 'new';
            if (a.modeNew) a.modeNew.checked = !existing;
            if (a.modeExisting) a.modeExisting.checked = existing;
            if (a.newFields) a.newFields.hidden = existing;
            if (a.fields) a.fields.hidden = !existing;
            if (a.intro) {
                a.intro.textContent = existing
                    ? 'Pick a developer account that is not on the team yet.'
                    : 'They can sign in right away and will only see the tickets you assign to them.';
            }
            if (a.submit) a.submit.textContent = existing ? 'Add to Team' : 'Create Account';
            setFormError(a.formError, '');
            if (moveFocus) {
                const target = existing ? a.developer : dom.newDev.name;
                if (target) target.focus();
            }
        }

        function renderCandidates() {
            const a = dom.add;
            if (!a.developer) return;
            const selected = a.developer.value;
            const fragment = document.createDocumentFragment();

            const placeholder = el('option', null, 'Select a developer...');
            placeholder.value = '';
            fragment.appendChild(placeholder);
            state.candidates.forEach(function (c) {
                const option = el('option', null, c.displayName + ' \u2014 ' + c.email);
                option.value = c.id;
                fragment.appendChild(option);
            });
            a.developer.textContent = '';
            a.developer.appendChild(fragment);
            a.developer.value = findCandidate(selected) ? selected : '';

            if (a.existingCount) a.existingCount.textContent = '(' + state.candidates.length + ' available)';
            if (a.modeExisting) a.modeExisting.disabled = state.candidates.length === 0;
            if (state.addMode === 'existing' && !state.candidates.length) applyAddMode('new', false);
            showCandidateSummary();
        }

        function readCapacity(input, errorEl) {
            const raw = input ? input.value.trim() : '';
            const value = Number(raw);
            const ok = raw !== '' && Number.isInteger(value) && value >= 1 && value <= 20;
            setFieldError(input, errorEl, ok ? '' : 'Use a whole number from 1 to 20.');
            return ok ? value : null;
        }

        const NEW_DEV_FIELDS = ['name', 'username', 'email', 'specialty', 'password'];
        const NEW_DEV_SERVER_KEYS = { displayName: 'name', username: 'username', email: 'email', specialty: 'specialty', password: 'password' };

        function newDevMessage(field) {
            const f = dom.newDev;
            const value = f[field] ? f[field].value.trim() : '';
            if (field === 'name') return value ? '' : "Enter the developer's full name.";
            if (field === 'username') {
                if (!value) return 'Choose a username they will sign in with.';
                return USERNAME_PATTERN.test(value) ? '' : 'Use 3 to 60 letters, numbers, dots, dashes or underscores, with no spaces.';
            }
            if (field === 'email') {
                if (!value) return 'Enter their work email.';
                return EMAIL_PATTERN.test(value) ? '' : 'Enter a valid email address, like name@company.com.';
            }
            if (field === 'specialty') return value ? '' : 'Choose a specialty.';
            if (field === 'password') {
                return f.password && f.password.value.length >= 6 ? '' : 'Use at least 6 characters.';
            }
            return '';
        }

        // Returns the first invalid input, or null
        function validateNewDev() {
            let first = null;
            NEW_DEV_FIELDS.forEach(function (field) {
                const message = newDevMessage(field);
                setFieldError(dom.newDev[field], dom.newDev[field + 'Error'], message);
                if (message && !first) first = dom.newDev[field];
            });
            return first;
        }

        function resetAddForm() {
            const a = dom.add;
            if (!a.form) return;
            a.form.reset();
            setFieldError(a.developer, a.developerError, '');
            setFieldError(a.capacity, a.capacityError, '');
            NEW_DEV_FIELDS.forEach(function (field) {
                setFieldError(dom.newDev[field], dom.newDev[field + 'Error'], '');
            });
            setFormError(a.formError, '');
            showCandidateSummary();
        }

        let addOpener = null;

        async function openAddModal(event) {
            const a = dom.add;
            if (!a.modal || !a.form) return;
            addOpener = event && event.currentTarget ? event.currentTarget : dom.addBtn;
            resetAddForm();
            applyAddMode('new', false);
            renderCandidates();
            openDialog(a.modal, dom.newDev.name, addOpener);
            // Refresh in the background so "existing account" includes accounts created a moment ago
            loadTeam();
        }

        if (dom.addBtn) dom.addBtn.addEventListener('click', openAddModal);
        if (dom.dashboardAddBtn) {
            dom.dashboardAddBtn.setAttribute('aria-haspopup', 'dialog');
            dom.dashboardAddBtn.setAttribute('aria-controls', 'team-add-modal');
            dom.dashboardAddBtn.addEventListener('click', openAddModal);
        }
        if (dom.add.cancel) dom.add.cancel.addEventListener('click', closeDialog);
        if (dom.add.close) dom.add.close.addEventListener('click', closeDialog);
        [dom.add.modeNew, dom.add.modeExisting].forEach(function (radio) {
            if (radio) {
                radio.addEventListener('change', function () {
                    if (radio.checked) applyAddMode(radio.value, false);
                });
            }
        });

        // Re-check a field as soon as the person corrects it
        NEW_DEV_FIELDS.forEach(function (field) {
            const input = dom.newDev[field];
            if (!input) return;
            input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', function () {
                if (input.getAttribute('aria-invalid') === 'true') {
                    setFieldError(input, dom.newDev[field + 'Error'], newDevMessage(field));
                }
            });
        });

        function showServerErrors(err) {
            const a = dom.add;
            const fieldErrors = err.fieldErrors || {};
            let first = null;
            Object.keys(fieldErrors).forEach(function (key) {
                const field = NEW_DEV_SERVER_KEYS[key];
                if (field && dom.newDev[field]) {
                    setFieldError(dom.newDev[field], dom.newDev[field + 'Error'], fieldErrors[key]);
                    first = first || dom.newDev[field];
                } else if (key === 'userId') {
                    setFieldError(a.developer, a.developerError, fieldErrors[key]);
                    first = first || a.developer;
                } else if (key === 'capacity') {
                    setFieldError(a.capacity, a.capacityError, fieldErrors[key]);
                    first = first || a.capacity;
                }
            });
            if (first) first.focus();
            else setFormError(a.formError, err.message);
        }

        async function submitNewDeveloper(capacity) {
            const f = dom.newDev;
            const data = await requestJson(API_BASE + '/developers', {
                method: 'POST',
                body: {
                    displayName: f.name.value.trim(),
                    username: f.username.value.trim(),
                    email: f.email.value.trim(),
                    specialty: f.specialty.value,
                    password: f.password.value,
                    capacity: capacity
                }
            });
            return data.member;
        }

        async function submitExistingDeveloper(candidate, capacity) {
            const data = await requestJson(API_BASE + '/members', {
                method: 'POST',
                body: { userId: candidate.id, capacity: capacity }
            });
            return data.member;
        }

        if (dom.add.form && dom.add.developer) {
            dom.add.developer.addEventListener('change', function () {
                showCandidateSummary();
                if (dom.add.developer.value) setFieldError(dom.add.developer, dom.add.developerError, '');
            });
            dom.add.capacity.addEventListener('input', function () {
                if (dom.add.capacity.getAttribute('aria-invalid') === 'true') {
                    readCapacity(dom.add.capacity, dom.add.capacityError);
                }
            });

            dom.add.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const a = dom.add;
                if (state.busy) return;
                setFormError(a.formError, '');
                const isNew = state.addMode === 'new';

                let invalid = null;
                let candidate = null;
                if (isNew) {
                    invalid = validateNewDev();
                } else {
                    candidate = findCandidate(a.developer.value);
                    setFieldError(a.developer, a.developerError, candidate ? '' : 'Choose a developer from the list.');
                    if (!candidate) invalid = a.developer;
                }
                const capacity = readCapacity(a.capacity, a.capacityError);
                if (!invalid && capacity === null) invalid = a.capacity;
                if (invalid) {
                    invalid.focus();
                    return;
                }

                const label = a.submit.textContent;
                state.busy = true;
                a.submit.disabled = true;
                a.submit.textContent = isNew ? 'Creating...' : 'Adding...';
                try {
                    const member = isNew
                        ? await submitNewDeveloper(capacity)
                        : await submitExistingDeveloper(candidate, capacity);
                    await loadTeam();
                    // Land on the new developer's row when the dialog closes (Dev Team screen)
                    const row = rosterBody.querySelector('[data-focus-key="' + CSS.escape('menu:' + member.id) + '"]');
                    if (row && isViewVisible()) state.returnFocus = row;
                    closeDialog();
                    toast('success', isNew
                        ? member.displayName + "'s account was created. They can sign in as \"" + member.username + '" now.'
                        : member.displayName + ' was added to the team.');
                } catch (err) {
                    showServerErrors(err);
                    loadTeam();
                } finally {
                    state.busy = false;
                    a.submit.disabled = false;
                    a.submit.textContent = label;
                }
            });
        }

        // ------------------------------------------------------------------
        // Data loading
        // ------------------------------------------------------------------
        function renderAll() {
            renderCounts();
            renderRoster();
            renderHealth();
            renderCandidates();
            renderCapacityCard();
        }

        async function loadTeam() {
            if (state.loading) return;
            state.loading = true;
            if (!state.loaded && dom.rosterMeta) dom.rosterMeta.textContent = 'Loading team...';
            try {
                // Team and the unassigned backlog in parallel (one request each)
                const results = await Promise.all([
                    requestJson(API_BASE),
                    requestJson('/api/tickets?status=open&limit=100').catch(function () { return null; })
                ]);
                const data = results[0];
                state.members = Array.isArray(data.members) ? data.members : [];
                state.candidates = Array.isArray(data.candidates) ? data.candidates : [];
                state.summary = data.summary || null;
                if (results[1]) {
                    state.openTickets = results[1].tickets || [];
                    state.openCount = results[1].counts ? results[1].counts.open : state.openTickets.length;
                }
                state.loaded = true;
                renderAll();
            } catch (err) {
                if (!state.loaded) {
                    rosterBody.textContent = '';
                    rosterBody.appendChild(emptyRow('Could not load the team. Check that the server is running, then reopen Dev Team.'));
                    if (dom.rosterMeta) dom.rosterMeta.textContent = '';
                    if (dom.capacityList) {
                        dom.capacityList.textContent = '';
                        dom.capacityList.appendChild(el('li', 'capacity-empty', 'Could not load the team.'));
                    }
                }
                if (isViewVisible()) toast('error', err.message || 'Could not load the team.');
            } finally {
                state.loading = false;
            }
        }

        function isViewVisible() {
            return !view.hidden;
        }

        // ------------------------------------------------------------------
        // Tabs (roving tabindex, arrow keys)
        // ------------------------------------------------------------------
        function selectTab(tab, moveFocus) {
            state.filter = FILTERS.indexOf(tab.dataset.teamFilter) !== -1 ? tab.dataset.teamFilter : 'all';
            dom.tabs.forEach(function (t) {
                const selected = t === tab;
                t.classList.toggle('is-active', selected);
                t.setAttribute('aria-selected', String(selected));
                t.tabIndex = selected ? 0 : -1;
            });
            if (dom.panel) dom.panel.setAttribute('aria-labelledby', tab.id);
            if (moveFocus) tab.focus();
            closeMenu(false);
            renderRoster();
        }

        dom.tabs.forEach(function (tab, index) {
            tab.addEventListener('click', function () {
                selectTab(tab, false);
            });
            tab.addEventListener('keydown', function (event) {
                let next = null;
                if (event.key === 'ArrowRight') next = dom.tabs[(index + 1) % dom.tabs.length];
                else if (event.key === 'ArrowLeft') next = dom.tabs[(index - 1 + dom.tabs.length) % dom.tabs.length];
                else if (event.key === 'Home') next = dom.tabs[0];
                else if (event.key === 'End') next = dom.tabs[dom.tabs.length - 1];
                if (next) {
                    event.preventDefault();
                    selectTab(next, true);
                }
            });
        });

        // ------------------------------------------------------------------
        // Search (shared top-bar input, only while Dev Team is open)
        // ------------------------------------------------------------------
        if (dom.search) {
            dom.search.addEventListener('input', function () {
                if (!isViewVisible()) return;
                window.clearTimeout(searchTimer);
                searchTimer = window.setTimeout(function () {
                    state.query = dom.search.value.trim().toLowerCase();
                    renderRoster();
                }, SEARCH_DEBOUNCE_MS);
            });
        }

        // ------------------------------------------------------------------
        // Dialogs: open/close with focus return and a Tab focus trap
        // ------------------------------------------------------------------
        function focusables(container) {
            return Array.from(container.querySelectorAll(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            )).filter(function (node) { return !node.hidden && node.offsetParent !== null; });
        }

        function openDialog(modal, focusTarget, opener) {
            if (!modal) return;
            closeMenu(false);
            if (state.activeDialog && state.activeDialog !== modal) {
                state.activeDialog.hidden = true;
            } else {
                state.returnFocus = opener || document.activeElement;
            }
            state.activeDialog = modal;
            modal.hidden = false;
            const target = focusTarget || focusables(modal)[0];
            if (target) target.focus();
        }

        function restoreFocus(target) {
            if (target && document.contains(target) && target.offsetParent !== null) {
                target.focus();
                return;
            }
            const key = target && target.dataset ? target.dataset.focusKey : '';
            if (key) {
                const match = rosterBody.querySelector('[data-focus-key="' + CSS.escape(key) + '"]');
                if (match) {
                    match.focus();
                    return;
                }
            }
            if (dom.rosterTitle) dom.rosterTitle.focus();
        }

        function closeDialog() {
            const modal = state.activeDialog;
            if (!modal) return;
            modal.hidden = true;
            state.activeDialog = null;
            state.editingMember = null;
            state.confirmAction = null;
            const target = state.returnFocus;
            state.returnFocus = null;
            restoreFocus(target);
        }

        [dom.add, dom.member, dom.specialty, dom.confirm, dom.tickets].forEach(function (group) {
            if (!group.modal) return;
            group.modal.addEventListener('click', function (event) {
                if (event.target === group.modal) closeDialog();
            });
        });
        [dom.member.close, dom.member.cancel, dom.specialty.close, dom.specialty.cancel, dom.confirm.close,
            dom.confirm.cancel, dom.tickets.close, dom.tickets.done].forEach(function (btn) {
            if (btn) btn.addEventListener('click', closeDialog);
        });

        // ------------------------------------------------------------------
        // Row action menu
        // ------------------------------------------------------------------
        function positionMenu(anchor) {
            const rect = anchor.getBoundingClientRect();
            const menuRect = dom.menu.getBoundingClientRect();
            const margin = 8;
            let top = rect.bottom + 4;
            if (top + menuRect.height > window.innerHeight - margin) {
                top = Math.max(margin, rect.top - menuRect.height - 4);
            }
            let left = rect.right - menuRect.width;
            left = Math.min(Math.max(margin, left), window.innerWidth - menuRect.width - margin);
            dom.menu.style.top = Math.round(top) + 'px';
            dom.menu.style.left = Math.round(left) + 'px';
        }

        function openMenu(anchor, items) {
            if (!dom.menu) return;
            closeMenu(false);
            const fragment = document.createDocumentFragment();
            state.menuItems = [];
            items.forEach(function (item) {
                if (item.separator) {
                    const sep = el('div', 'action-menu__sep');
                    sep.setAttribute('role', 'separator');
                    fragment.appendChild(sep);
                    return;
                }
                const btn = el('button', 'action-menu__item' + (item.danger ? ' action-menu__item--danger' : ''), item.label);
                btn.type = 'button';
                btn.setAttribute('role', 'menuitem');
                btn.tabIndex = -1;
                btn.addEventListener('click', function () {
                    closeMenu(true);
                    item.run(anchor);
                });
                state.menuItems.push(btn);
                fragment.appendChild(btn);
            });
            dom.menu.textContent = '';
            dom.menu.appendChild(fragment);
            dom.menu.hidden = false;
            positionMenu(anchor);
            anchor.setAttribute('aria-expanded', 'true');
            state.menuOwner = anchor;
            if (state.menuItems[0]) state.menuItems[0].focus();
        }

        function closeMenu(returnFocus) {
            if (!dom.menu || dom.menu.hidden) return;
            dom.menu.hidden = true;
            dom.menu.textContent = '';
            const owner = state.menuOwner;
            state.menuOwner = null;
            state.menuItems = [];
            if (owner) {
                owner.setAttribute('aria-expanded', 'false');
                if (returnFocus) owner.focus();
            }
        }

        if (dom.menu) {
            dom.menu.addEventListener('keydown', function (event) {
                const items = state.menuItems;
                const idx = items.indexOf(document.activeElement);
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const step = event.key === 'ArrowDown' ? 1 : -1;
                    const next = items[(idx + step + items.length) % items.length];
                    if (next) next.focus();
                } else if (event.key === 'Home' || event.key === 'End') {
                    event.preventDefault();
                    const edge = event.key === 'Home' ? items[0] : items[items.length - 1];
                    if (edge) edge.focus();
                } else if (event.key === 'Tab') {
                    closeMenu(true);
                }
            });
        }

        document.addEventListener('click', function (event) {
            if (!dom.menu || dom.menu.hidden) return;
            if (dom.menu.contains(event.target) || (state.menuOwner && state.menuOwner.contains(event.target))) return;
            closeMenu(false);
        });

        // Keep the menu attached to its button while the page or table scrolls;
        // close it only once the button has scrolled out of sight
        let menuFrame = 0;
        function followAnchor() {
            menuFrame = 0;
            const owner = state.menuOwner;
            if (!owner || !dom.menu || dom.menu.hidden) return;
            const rect = owner.getBoundingClientRect();
            const offscreen = rect.bottom < 0 || rect.top > window.innerHeight ||
                rect.right < 0 || rect.left > window.innerWidth || !owner.isConnected;
            if (offscreen) closeMenu(false);
            else positionMenu(owner);
        }
        function scheduleFollow() {
            if (!menuFrame) menuFrame = window.requestAnimationFrame(followAnchor);
        }
        window.addEventListener('resize', scheduleFollow);
        document.addEventListener('scroll', scheduleFollow, { capture: true, passive: true });

        // ------------------------------------------------------------------
        // Member actions
        // ------------------------------------------------------------------
        function findMember(id) {
            return state.members.find(function (m) { return m.id === id; }) || null;
        }

        async function patchMember(member, body, successMessage, anchor) {
            try {
                await requestJson(API_BASE + '/members/' + encodeURIComponent(member.id), { method: 'PATCH', body: body });
                toast('success', successMessage);
                await loadTeam();
            } catch (err) {
                toast('error', err.message);
            }
            // The row was re-rendered: put focus back on its menu button
            restoreFocus(anchor);
        }

        function openMemberModal(member, opener, focusField) {
            const f = dom.member;
            if (!f.modal || !f.form) return;
            state.editingMember = member;
            if (f.subtitle) f.subtitle.textContent = member.email;
            if (f.title) f.title.textContent = 'Edit ' + member.displayName;
            if (f.specialty) f.specialty.value = member.specialty;
            if (f.capacity) f.capacity.value = String(member.capacity);
            if (f.availability) f.availability.value = member.availability;
            if (f.note) f.note.value = member.availabilityNote || '';
            setFieldError(f.capacity, f.capacityError, '');
            setFormError(f.error, '');
            openDialog(f.modal, focusField || f.capacity, opener);
        }

        function openSpecialtyModal(member, opener) {
            const f = dom.specialty;
            if (!f.modal || !f.form) return;
            f.form.reset();
            if (f.title) f.title.textContent = 'Request change for ' + member.displayName;
            if (f.current) f.current.value = member.specialty;
            Array.from(f.requested.options).forEach(function (option) {
                option.disabled = option.value === member.specialty;
            });
            setFieldError(f.requested, f.requestedError, '');
            setFieldError(f.reason, f.reasonError, '');
            setFormError(f.error, '');
            openDialog(f.modal, f.requested, opener);
            state.editingMember = member;
        }

        async function openTicketsModal(member, opener) {
            const t = dom.tickets;
            if (!t.modal || !t.list) return;
            let tickets = [];
            try {
                const data = await requestJson('/api/tickets?status=unfinished&sort=priority&limit=50&assigneeId=' +
                    encodeURIComponent(member.id));
                tickets = data.tickets || [];
            } catch (err) {
                toast('error', err.message);
                return;
            }
            state.ticketsMember = member;
            if (t.title) t.title.textContent = member.displayName;
            if (t.summary) {
                t.summary.textContent = member.activeTickets + ' of ' + member.capacity + ' active tickets. ' +
                    (member.slaOnTimePct === null ? 'No resolved tickets yet.' : member.slaOnTimePct + '% of resolved tickets met the SLA.');
            }
            const T = window.SynqTickets;
            const fragment = document.createDocumentFragment();
            if (!tickets.length) {
                fragment.appendChild(el('li', 'ticket-mini-empty',
                    'Nothing assigned right now. Assign tickets from the Triage Queue.'));
            }
            tickets.forEach(function (ticket) {
                const li = el('li', 'ticket-mini-item');
                const main = el('div');
                main.appendChild(el('div', 'cell-primary', ticket.title));
                main.appendChild(el('div', 'cell-secondary cell-mono', ticket.code));
                const meta = el('div', 'ticket-mini-item__meta');
                meta.appendChild(T.priorityBadge(ticket.priority));
                meta.appendChild(T.statusBadge(ticket.status));
                meta.appendChild(T.slaNode(ticket));
                li.appendChild(main);
                li.appendChild(meta);
                fragment.appendChild(li);
            });
            t.list.textContent = '';
            t.list.appendChild(fragment);
            openDialog(t.modal, t.done, opener);
        }

        function openConfirm(options, opener) {
            const c = dom.confirm;
            if (!c.modal) return;
            if (c.title) c.title.textContent = options.title;
            if (c.message) c.message.textContent = options.message;
            if (c.btn) {
                c.btn.textContent = options.confirmLabel;
                c.btn.disabled = false;
            }
            setFormError(c.error, '');
            openDialog(c.modal, c.cancel, opener);
            state.confirmAction = options.run;
        }

        function memberMenuItems(member) {
            const items = [{
                label: 'Edit capacity & availability',
                run: function (anchor) { openMemberModal(member, anchor); }
            }];
            if (member.accountStatus === 'active') {
                items.push(member.availability === 'out_of_office'
                    ? {
                        label: 'Mark as available',
                        run: function (anchor) {
                            patchMember(member, { availability: 'available', availabilityNote: '' },
                                member.displayName + ' is now available.', anchor);
                        }
                    }
                    : {
                        label: 'Set out of office...',
                        run: function (anchor) {
                            openMemberModal(member, anchor, dom.member.note);
                            if (dom.member.availability) dom.member.availability.value = 'out_of_office';
                        }
                    });
            }
            const pending = member.pendingSpecialtyRequest;
            items.push(pending
                ? {
                    label: 'Cancel specialty request',
                    run: function (anchor) {
                        openConfirm({
                            title: 'Cancel Specialty Request',
                            message: 'Cancel the request to change ' + member.displayName + ' from ' + member.specialty +
                                ' to ' + pending.requestedSpecialty + '? The Admin will no longer see it.',
                            confirmLabel: 'Cancel Request',
                            run: async function () {
                                await requestJson(API_BASE + '/specialty-requests/' + encodeURIComponent(pending.id), { method: 'DELETE' });
                                return 'Specialty request for ' + member.displayName + ' cancelled.';
                            }
                        }, anchor);
                    }
                }
                : {
                    label: 'Request specialty change...',
                    run: function (anchor) { openSpecialtyModal(member, anchor); }
                });
            items.push({ separator: true });
            items.push(member.accountStatus === 'active'
                ? {
                    label: 'Disable sign-in',
                    run: function (anchor) {
                        patchMember(member, { accountStatus: 'disabled' },
                            member.displayName + ' can no longer sign in.', anchor);
                    }
                }
                : {
                    label: 'Enable sign-in',
                    run: function (anchor) {
                        patchMember(member, { accountStatus: 'active' }, member.displayName + ' can sign in again.', anchor);
                    }
                });
            items.push({
                label: 'Remove from team',
                danger: true,
                run: function (anchor) {
                    openConfirm({
                        title: 'Remove From Team',
                        message: 'Remove ' + member.displayName + ' (' + member.email + ') from the team? Their account stays, ' +
                            'and you can add them back later with "Add Developer".',
                        confirmLabel: 'Remove From Team',
                        run: async function () {
                            await requestJson(API_BASE + '/members/' + encodeURIComponent(member.id), { method: 'DELETE' });
                            return member.displayName + ' was removed from the team.';
                        }
                    }, anchor);
                }
            });
            return items;
        }

        // ------------------------------------------------------------------
        // Roster click delegation
        // ------------------------------------------------------------------
        rosterBody.addEventListener('click', function (event) {
            const btn = event.target.closest('button[data-action]');
            if (!btn || !rosterBody.contains(btn)) return;
            const row = btn.closest('tr');
            const member = row ? findMember(row.dataset.memberId) : null;
            if (!member) return;

            if (btn.dataset.action === 'view-tickets') {
                openTicketsModal(member, btn);
            } else if (btn.dataset.action === 'member-menu') {
                if (state.menuOwner === btn) closeMenu(true);
                else openMenu(btn, memberMenuItems(member));
            }
        });

        // ------------------------------------------------------------------
        // Edit capacity & availability
        // ------------------------------------------------------------------
        if (dom.member.form) {
            dom.member.capacity.addEventListener('input', function () {
                if (dom.member.capacity.getAttribute('aria-invalid') === 'true') {
                    readCapacity(dom.member.capacity, dom.member.capacityError);
                }
            });
            dom.member.availability.addEventListener('change', function () {
                if (dom.member.availability.value === 'available' && dom.member.note) {
                    dom.member.note.value = '';
                }
            });
            dom.member.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const member = state.editingMember;
                if (!member || state.busy) return;
                const f = dom.member;
                setFormError(f.error, '');
                const capacity = readCapacity(f.capacity, f.capacityError);
                if (capacity === null) {
                    f.capacity.focus();
                    return;
                }
                state.busy = true;
                f.submit.disabled = true;
                f.submit.textContent = 'Saving...';
                try {
                    await requestJson(API_BASE + '/members/' + encodeURIComponent(member.id), {
                        method: 'PATCH',
                        body: {
                            capacity: capacity,
                            availability: f.availability.value,
                            availabilityNote: f.availability.value === 'out_of_office' ? f.note.value.trim() : ''
                        }
                    });
                    await loadTeam();
                    closeDialog();
                    toast('success', 'Saved changes for ' + member.displayName + '.');
                } catch (err) {
                    setFormError(f.error, err.message);
                } finally {
                    state.busy = false;
                    f.submit.disabled = false;
                    f.submit.textContent = 'Save Changes';
                }
            });
        }

        // ------------------------------------------------------------------
        // Specialty change request
        // ------------------------------------------------------------------
        function validateSpecialtyRequest(member) {
            const f = dom.specialty;
            const requested = f.requested.value;
            const reason = f.reason.value.trim();
            let requestedMsg = '';
            let reasonMsg = '';
            if (!requested) requestedMsg = 'Choose the new specialty.';
            else if (requested === member.specialty) requestedMsg = 'Pick a different specialty.';
            if (!reason) reasonMsg = 'Explain why the change is needed.';
            else if (reason.length > MAX_REASON_LENGTH) reasonMsg = 'Keep the reason to 200 characters or fewer.';
            setFieldError(f.requested, f.requestedError, requestedMsg);
            setFieldError(f.reason, f.reasonError, reasonMsg);
            if (requestedMsg) return f.requested;
            if (reasonMsg) return f.reason;
            return null;
        }

        if (dom.specialty.form) {
            [dom.specialty.requested, dom.specialty.reason].forEach(function (input) {
                input.addEventListener('input', function () {
                    if (input.getAttribute('aria-invalid') === 'true' && state.editingMember) {
                        validateSpecialtyRequest(state.editingMember);
                    }
                });
            });
            dom.specialty.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                const member = state.editingMember;
                if (!member || state.busy) return;
                const f = dom.specialty;
                setFormError(f.error, '');
                const invalid = validateSpecialtyRequest(member);
                if (invalid) {
                    invalid.focus();
                    return;
                }
                state.busy = true;
                f.submit.disabled = true;
                f.submit.textContent = 'Sending...';
                try {
                    await requestJson(API_BASE + '/members/' + encodeURIComponent(member.id) + '/specialty-requests', {
                        method: 'POST',
                        body: {
                            requestedSpecialty: f.requested.value,
                            reason: f.reason.value.trim()
                        }
                    });
                    await loadTeam();
                    closeDialog();
                    toast('success', 'Request sent. An Admin will review the change to ' + f.requested.value + '.');
                } catch (err) {
                    const fieldErrors = err.fieldErrors || {};
                    if (fieldErrors.requestedSpecialty) setFieldError(f.requested, f.requestedError, fieldErrors.requestedSpecialty);
                    if (fieldErrors.reason) setFieldError(f.reason, f.reasonError, fieldErrors.reason);
                    if (!fieldErrors.requestedSpecialty && !fieldErrors.reason) setFormError(f.error, err.message);
                } finally {
                    state.busy = false;
                    f.submit.disabled = false;
                    f.submit.textContent = 'Send Request';
                }
            });
        }

        // ------------------------------------------------------------------
        // Confirm dialog
        // ------------------------------------------------------------------
        if (dom.confirm.btn) {
            dom.confirm.btn.addEventListener('click', async function () {
                const run = state.confirmAction;
                if (!run || state.busy) return;
                state.busy = true;
                dom.confirm.btn.disabled = true;
                try {
                    const message = await run();
                    await loadTeam();
                    closeDialog();
                    toast('success', message);
                } catch (err) {
                    setFormError(dom.confirm.error, err.message);
                    dom.confirm.btn.disabled = false;
                } finally {
                    state.busy = false;
                }
            });
        }

        // ------------------------------------------------------------------
        // Tickets dialog: open the Tickets screen filtered to this developer
        // ------------------------------------------------------------------
        if (dom.tickets.queue) {
            dom.tickets.queue.addEventListener('click', function () {
                const member = state.ticketsMember;
                state.returnFocus = null;
                closeDialog();
                document.dispatchEvent(new CustomEvent('synqweb:show-tickets', {
                    detail: { query: member ? member.displayName : '' }
                }));
            });
        }

        // ------------------------------------------------------------------
        // Keyboard: Escape closes the menu first, then an open dialog; Tab is
        // kept inside an open dialog
        // ------------------------------------------------------------------
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                if (dom.menu && !dom.menu.hidden) {
                    event.preventDefault();
                    closeMenu(true);
                    return;
                }
                if (state.activeDialog) {
                    event.preventDefault();
                    closeDialog();
                }
                return;
            }
            if (event.key === 'Tab' && state.activeDialog) {
                const items = focusables(state.activeDialog);
                if (!items.length) return;
                const first = items[0];
                const last = items[items.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                } else if (!state.activeDialog.contains(document.activeElement)) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });

        // ------------------------------------------------------------------
        // Refresh whenever Dev Team or the Dashboard is opened, and after a
        // ticket is assigned or closed (workload changes)
        // ------------------------------------------------------------------
        function isDashboardVisible() {
            return Boolean(dom.dashboardView && !dom.dashboardView.hidden);
        }

        const observer = new MutationObserver(function () {
            if (isViewVisible()) {
                state.query = dom.search ? dom.search.value.trim().toLowerCase() : '';
                loadTeam();
            } else {
                closeMenu(false);
            }
        });
        observer.observe(view, { attributes: true, attributeFilter: ['hidden'] });

        if (dom.dashboardView) {
            new MutationObserver(function () {
                if (isDashboardVisible()) loadTeam();
            }).observe(dom.dashboardView, { attributes: true, attributeFilter: ['hidden'] });
        }

        document.addEventListener('synqweb:tickets-changed', function () {
            if (isViewVisible() || isDashboardVisible()) loadTeam();
        });

        if (isViewVisible() || isDashboardVisible()) {
            loadTeam();
        }
    }

    // =====================================================================
    // Specialty change review (Admin, App Settings)
    // =====================================================================
    function initSpecialtyReview() {
        const view = byId('view-settings');
        const body = byId('specialty-requests-body');
        const countBadge = byId('specialty-requests-count');
        if (!view || !body) {
            return;
        }

        let loading = false;
        let busy = false;

        function emptyRow(message) {
            const tr = el('tr', 'empty-state-row');
            const td = el('td', null, message);
            td.colSpan = 5;
            tr.appendChild(td);
            return tr;
        }

        function buildRow(r) {
            const tr = el('tr');
            tr.dataset.requestId = r.id;

            const who = el('td');
            who.appendChild(el('div', 'cell-primary', r.displayName));
            who.appendChild(el('div', 'cell-secondary', r.email));

            const change = el('td');
            const wrap = el('span', 'request-change');
            wrap.appendChild(el('span', 'tag-neutral', r.currentSpecialty));
            const arrow = el('span', 'text-muted', '→');
            arrow.setAttribute('aria-hidden', 'true');
            wrap.appendChild(arrow);
            wrap.appendChild(el('span', 'visually-hidden', 'to'));
            wrap.appendChild(el('span', 'badge badge--primary-soft', r.requestedSpecialty));
            change.appendChild(wrap);

            const reason = el('td', 'cell-reason', r.reason);

            const when = el('td');
            when.appendChild(el('div', 'cell-primary', r.requestedBy || 'Lead Tech'));
            when.appendChild(el('div', 'cell-secondary', timeAgo(r.createdAt)));

            const actions = el('td');
            const group = el('div', 'btn-group');
            const approve = el('button', 'btn btn--primary btn--xs', 'Approve');
            approve.type = 'button';
            approve.dataset.decision = 'approve';
            approve.setAttribute('aria-label', 'Approve ' + r.requestedSpecialty + ' for ' + r.displayName);
            const reject = el('button', 'btn btn--outline btn--xs text-danger', 'Reject');
            reject.type = 'button';
            reject.dataset.decision = 'reject';
            reject.setAttribute('aria-label', 'Reject specialty request for ' + r.displayName);
            group.appendChild(approve);
            group.appendChild(reject);
            actions.appendChild(group);

            tr.appendChild(who);
            tr.appendChild(change);
            tr.appendChild(reason);
            tr.appendChild(when);
            tr.appendChild(actions);
            return tr;
        }

        function render(requests) {
            const fragment = document.createDocumentFragment();
            requests.forEach(function (r) { fragment.appendChild(buildRow(r)); });
            if (!requests.length) fragment.appendChild(emptyRow('No specialty change requests are waiting.'));
            body.textContent = '';
            body.appendChild(fragment);
            if (countBadge) countBadge.textContent = requests.length + ' pending';
        }

        async function loadRequests() {
            if (loading) return;
            loading = true;
            try {
                const data = await requestJson(API_BASE + '/specialty-requests?status=pending');
                render(Array.isArray(data.requests) ? data.requests : []);
            } catch (err) {
                body.textContent = '';
                body.appendChild(emptyRow('Could not load requests: ' + err.message));
            } finally {
                loading = false;
            }
        }

        body.addEventListener('click', async function (event) {
            const btn = event.target.closest('button[data-decision]');
            if (!btn || busy) return;
            const row = btn.closest('tr');
            const requestId = row ? row.dataset.requestId : '';
            if (!requestId) return;
            const name = row.querySelector('.cell-primary') ? row.querySelector('.cell-primary').textContent : 'the developer';
            const decision = btn.dataset.decision;

            busy = true;
            row.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
            try {
                const data = await requestJson(API_BASE + '/specialty-requests/' + encodeURIComponent(requestId), {
                    method: 'PATCH',
                    body: { decision: decision }
                });
                toast('success', decision === 'approve'
                    ? name + ' is now ' + data.request.requestedSpecialty + '.'
                    : 'Request for ' + name + ' rejected. Their specialty stays ' + data.request.currentSpecialty + '.');
                // The user accounts table shows specialty too
                document.dispatchEvent(new CustomEvent('synqweb:users-changed'));
            } catch (err) {
                toast('error', err.message);
            } finally {
                busy = false;
                await loadRequests();
                const heading = byId('specialty-requests-title');
                const nextBtn = body.querySelector('button[data-decision]');
                if (nextBtn) nextBtn.focus();
                else if (heading) {
                    heading.tabIndex = -1;
                    heading.focus();
                }
            }
        });

        const observer = new MutationObserver(function () {
            if (!view.hidden) loadRequests();
        });
        observer.observe(view, { attributes: true, attributeFilter: ['hidden'] });
        if (!view.hidden) loadRequests();
    }

    function init() {
        initDevTeam();
        initSpecialtyReview();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
