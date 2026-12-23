/**
 * End User Accounts screen of the Developer portal (#enduser-accounts).
 *
 * A Developer can create End User accounts and see the existing ones. Editing,
 * disabling and removing accounts stays with the Admin and the Super Admin, so
 * the list is read-only here.
 *
 * Data: GET /api/settings/users?role=enduser (the server shows a Developer
 * End User accounts only) and POST /api/settings/users with role "enduser".
 * Requests go through window.SynqTickets.api, which sends the login token.
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const API_USERS = '/api/settings/users';
    const PAGE_SIZE = 10;
    const SEARCH_DELAY_MS = 300;
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const LIMITS = { name: 120, username: 60, email: 254, passwordMin: 6, passwordMax: 128 };

    function byId(id) {
        return document.getElementById(id);
    }

    function initEndUserAccounts() {
        const session = T.getSession();
        if (!session || session.role !== 'dev') return;

        const view = byId('view-enduser-accounts');
        const form = byId('enduser-form');
        if (!view || !form) return;

        const fields = {
            displayName: { input: byId('enduser-name'), error: byId('enduser-name-error') },
            username: { input: byId('enduser-username'), error: byId('enduser-username-error') },
            email: { input: byId('enduser-email'), error: byId('enduser-email-error') },
            password: { input: byId('enduser-password'), error: byId('enduser-password-error') }
        };
        const dom = {
            formError: byId('enduser-form-error'),
            submit: byId('enduser-submit'),
            search: byId('enduser-search'),
            meta: byId('enduser-list-meta'),
            body: byId('enduser-list-body'),
            pager: byId('enduser-pager'),
            prev: byId('enduser-prev'),
            next: byId('enduser-next'),
            pageLabel: byId('enduser-page-label')
        };
        const state = { page: 1, totalPages: 1, query: '', loaded: false, requestId: 0, saving: false };

        // -----------------------------------------------------------------
        // Create form
        // -----------------------------------------------------------------
        function value(name) {
            const input = fields[name].input;
            return input ? input.value.trim() : '';
        }

        function validateField(name) {
            const text = value(name);
            switch (name) {
                case 'displayName':
                    if (!text) return 'Enter the person\'s full name.';
                    if (text.length > LIMITS.name) return 'Keep the name under ' + LIMITS.name + ' characters.';
                    return '';
                case 'username':
                    if (!text) return 'Choose a username.';
                    if (/\s/.test(text)) return 'A username cannot contain spaces.';
                    if (text.length > LIMITS.username) return 'Keep the username under ' + LIMITS.username + ' characters.';
                    return '';
                case 'email':
                    if (!text) return 'Enter an email address.';
                    if (!EMAIL_PATTERN.test(text) || text.length > LIMITS.email) return 'Enter a valid email, like name@company.com.';
                    return '';
                case 'password': {
                    // Passwords are not trimmed: spaces may be part of them
                    const raw = fields.password.input ? fields.password.input.value : '';
                    if (!raw) return 'Enter a password.';
                    if (raw.length < LIMITS.passwordMin) return 'Use at least ' + LIMITS.passwordMin + ' characters.';
                    if (raw.length > LIMITS.passwordMax) return 'Keep the password under ' + LIMITS.passwordMax + ' characters.';
                    return '';
                }
                default:
                    return '';
            }
        }

        function showFieldError(name, message) {
            T.setFieldError(fields[name].input, fields[name].error, message);
        }

        function clearErrors() {
            Object.keys(fields).forEach(function (name) { showFieldError(name, ''); });
            T.setFormError(dom.formError, '');
        }

        // Returns the first invalid input, or null when everything is valid
        function validateForm() {
            let firstInvalid = null;
            Object.keys(fields).forEach(function (name) {
                const message = validateField(name);
                showFieldError(name, message);
                if (message && !firstInvalid) firstInvalid = fields[name].input;
            });
            return firstInvalid;
        }

        // Route a server message to the field it is about, or show it for the form
        function showServerError(err) {
            const message = err && err.message ? err.message : 'Could not create the account. Please try again.';
            if (err && err.status === 409) {
                T.setFormError(dom.formError, 'This username or email is already used by another account. Choose a different one.');
                if (fields.username.input) fields.username.input.focus();
                return;
            }
            if (/password/i.test(message)) {
                showFieldError('password', message);
                if (fields.password.input) fields.password.input.focus();
                return;
            }
            if (/email/i.test(message)) {
                showFieldError('email', message);
                if (fields.email.input) fields.email.input.focus();
                return;
            }
            T.setFormError(dom.formError, message);
        }

        function setSaving(isSaving) {
            state.saving = isSaving;
            if (!dom.submit) return;
            dom.submit.disabled = isSaving;
            dom.submit.textContent = isSaving ? 'Creating...' : 'Create Account';
        }

        async function submitForm(event) {
            event.preventDefault();
            if (state.saving) return;
            T.setFormError(dom.formError, '');

            const firstInvalid = validateForm();
            if (firstInvalid) {
                firstInvalid.focus();
                return;
            }

            const payload = {
                role: 'enduser',
                displayName: value('displayName'),
                username: value('username'),
                email: value('email').toLowerCase(),
                password: fields.password.input.value
            };

            setSaving(true);
            try {
                const data = await T.api(API_USERS, { method: 'POST', body: payload });
                const created = data && data.user ? data.user : payload;
                form.reset();
                clearErrors();
                T.toast('success', 'Account created for ' + (created.displayName || payload.displayName) +
                    '. They can sign in now.');
                state.page = 1;
                loadAccounts();
                if (fields.displayName.input) fields.displayName.input.focus();
            } catch (err) {
                showServerError(err);
            } finally {
                setSaving(false);
            }
        }

        form.addEventListener('submit', submitForm);
        form.addEventListener('reset', function () {
            // Runs before the browser clears the inputs; errors go with them
            clearErrors();
        });

        // Clear a field's message as soon as the person corrects it
        Object.keys(fields).forEach(function (name) {
            const input = fields[name].input;
            if (!input) return;
            input.addEventListener('input', function () {
                if (input.getAttribute('aria-invalid') === 'true' && !validateField(name)) {
                    showFieldError(name, '');
                }
                T.setFormError(dom.formError, '');
            });
        });

        // -----------------------------------------------------------------
        // Read-only account list
        // -----------------------------------------------------------------
        function formatDate(iso) {
            const date = new Date(iso);
            if (Number.isNaN(date.getTime())) return '\u2014';
            return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        }

        function accountRow(user) {
            const tr = T.el('tr');

            const nameTd = T.el('td');
            nameTd.appendChild(T.el('div', 'cell-primary', user.displayName || user.username));
            nameTd.appendChild(T.el('div', 'cell-secondary cell-mono', '@' + user.username));

            const emailTd = T.el('td', null, user.email || '\u2014');

            const statusTd = T.el('td');
            const active = user.status === 'active';
            statusTd.appendChild(T.el('span', active ? 'badge badge--success-soft' : 'badge badge--danger-soft',
                active ? 'Active' : 'Disabled'));

            const createdTd = T.el('td', 'cell-secondary', formatDate(user.createdAt));

            tr.appendChild(nameTd);
            tr.appendChild(emailTd);
            tr.appendChild(statusTd);
            tr.appendChild(createdTd);
            return tr;
        }

        function renderAccounts(users) {
            if (!dom.body) return;
            const fragment = document.createDocumentFragment();
            if (!users.length) {
                fragment.appendChild(T.emptyRow(4, state.query
                    ? 'No End User accounts match your search.'
                    : 'No End User accounts yet. Create the first one above.'));
            } else {
                users.forEach(function (user) { fragment.appendChild(accountRow(user)); });
            }
            dom.body.textContent = '';
            dom.body.appendChild(fragment);
        }

        function renderPager(pagination) {
            const total = pagination && Number.isFinite(pagination.total) ? pagination.total : 0;
            state.totalPages = pagination && pagination.totalPages ? pagination.totalPages : 1;
            if (dom.meta) dom.meta.textContent = T.plural(total, 'account');
            if (!dom.pager) return;
            dom.pager.hidden = state.totalPages <= 1;
            if (dom.pageLabel) dom.pageLabel.textContent = 'Page ' + state.page + ' of ' + state.totalPages;
            if (dom.prev) dom.prev.disabled = state.page <= 1;
            if (dom.next) dom.next.disabled = state.page >= state.totalPages;
        }

        async function loadAccounts() {
            const requestId = ++state.requestId;
            const params = new URLSearchParams({ role: 'enduser', page: String(state.page), limit: String(PAGE_SIZE) });
            if (state.query) params.set('search', state.query);
            if (dom.meta) dom.meta.textContent = 'Loading...';

            try {
                const data = await T.api(API_USERS + '?' + params.toString());
                if (requestId !== state.requestId) return; // a newer search replaced this one
                state.loaded = true;
                renderAccounts(Array.isArray(data.users) ? data.users : []);
                renderPager(data.pagination);
            } catch (err) {
                if (requestId !== state.requestId) return;
                if (dom.body) {
                    dom.body.textContent = '';
                    dom.body.appendChild(T.emptyRow(4, err.message || 'Could not load the accounts.'));
                }
                if (dom.meta) dom.meta.textContent = '';
                if (dom.pager) dom.pager.hidden = true;
            }
        }

        if (dom.search) {
            dom.search.addEventListener('input', T.debounce(function () {
                const next = dom.search.value.trim();
                if (next === state.query) return;
                state.query = next;
                state.page = 1;
                loadAccounts();
            }, SEARCH_DELAY_MS));
        }
        if (dom.prev) {
            dom.prev.addEventListener('click', function () {
                if (state.page <= 1) return;
                state.page -= 1;
                loadAccounts();
            });
        }
        if (dom.next) {
            dom.next.addEventListener('click', function () {
                if (state.page >= state.totalPages) return;
                state.page += 1;
                loadAccounts();
            });
        }

        // Load the list the first time the screen is opened
        const observer = new MutationObserver(function () {
            if (!view.hidden && !state.loaded) loadAccounts();
        });
        observer.observe(view, { attributes: true, attributeFilter: ['hidden'] });
        if (!view.hidden) loadAccounts();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initEndUserAccounts);
    } else {
        initEndUserAccounts();
    }
})();
