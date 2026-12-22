/**
 * Sub End Users of one project: the list and the "Add a Sub End User" form
 * shown in a project's details, in the End User portal (accounts I added) and
 * in the Admin portal (every account of the project, with who added it).
 *
 * Needs window.SynqTickets (synq-tickets.js). Exposes window.SynqSubEndUsers.init.
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    // Same rules as the server (backend/controllers/subEndUserController.js)
    const SUBUSER_LIMITS = { name: 120, username: 60, email: 254, passwordMin: 6, passwordMax: 128 };
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const SUBUSER_FIELDS = ['displayName', 'username', 'email', 'password'];

    function byId(id) {
        return document.getElementById(id);
    }

    /**
     * Wires the Sub End Users section of a project dialog (fixed ids, same
     * markup in both portals). Call show(project) each time the dialog opens.
     * @param {{canAdd: function(object): boolean, showAddedBy?: boolean}} options
     *   canAdd decides per project whether the section shows at all;
     *   showAddedBy lists who added each account (staff view).
     */
    function init(options) {
        const canAdd = options && typeof options.canAdd === 'function' ? options.canAdd : function () { return false; };
        const showAddedBy = Boolean(options && options.showAddedBy);
        const section = byId('project-subusers');
        const layout = byId('project-detail-layout');
        const listPanel = byId('project-subusers-list-panel');
        const listEl = byId('project-subusers-list');
        const metaEl = byId('project-subusers-meta');
        const form = byId('project-subuser-form');
        const submit = byId('subuser-submit');
        const formError = byId('subuser-form-error');
        const openButton = byId('project-subusers-open');
        const dialog = byId('project-subusers-modal');
        const closeButton = byId('project-subusers-close');
        const parentModal = byId('project-detail-modal');
        const fields = {
            displayName: { input: byId('subuser-name'), error: byId('subuser-name-error') },
            username: { input: byId('subuser-username'), error: byId('subuser-username-error') },
            email: { input: byId('subuser-email'), error: byId('subuser-email-error') },
            password: { input: byId('subuser-password'), error: byId('subuser-password-error') }
        };
        const noop = { show: function () {}, closeDialog: function () { return false; } };
        if (!section || !listEl || !form || !submit) return noop;

        // `token` drops answers for a project the dialog no longer shows
        const state = { project: null, users: [], busy: false, token: 0, returnFocus: null };

        function endpoint(projectId) {
            return '/api/workspace/projects/' + encodeURIComponent(projectId) + '/sub-end-users';
        }

        function value(field) {
            const input = fields[field].input;
            if (!input) return '';
            return field === 'password' ? input.value : input.value.trim();
        }

        function message(field) {
            const text = value(field);
            const L = SUBUSER_LIMITS;
            switch (field) {
                case 'displayName':
                    if (!text) return 'Enter the person\'s full name.';
                    return text.length > L.name ? 'Keep the name to ' + L.name + ' characters or fewer.' : '';
                case 'username':
                    if (!text) return 'Choose a username.';
                    if (/\s/.test(text)) return 'A username cannot contain spaces.';
                    return text.length > L.username ? 'Keep the username to ' + L.username + ' characters or fewer.' : '';
                case 'email':
                    return EMAIL_PATTERN.test(text) && text.length <= L.email ? '' : 'Enter a valid email, like name@company.com.';
                case 'password':
                    if (text.length < L.passwordMin) return 'Use at least ' + L.passwordMin + ' characters.';
                    return text.length > L.passwordMax ? 'Keep the password to ' + L.passwordMax + ' characters or fewer.' : '';
                default:
                    return '';
            }
        }

        function showError(field, text) {
            T.setFieldError(fields[field].input, fields[field].error, text);
        }

        function clearForm() {
            form.reset();
            SUBUSER_FIELDS.forEach(function (f) { showError(f, ''); });
            T.setFormError(formError, '');
        }

        function renderList() {
            const fragment = document.createDocumentFragment();
            state.users.forEach(function (user) {
                const li = T.el('li', 'subuser-item');
                const who = T.el('div', 'subuser-item__who');
                who.appendChild(T.el('span', 'cell-primary', user.displayName));
                who.appendChild(T.el('span', 'cell-secondary', '@' + user.username + ' • ' + user.email));
                li.appendChild(who);
                const side = T.el('div', 'subuser-item__side');
                const active = user.status === 'active';
                side.appendChild(T.el('span', active ? 'badge badge--success-soft' : 'badge badge--neutral-soft', active ? 'Active' : 'Disabled'));
                const by = showAddedBy && user.addedBy ? ' by ' + user.addedBy : '';
                const added = T.el('span', 'cell-secondary', 'Added ' + T.timeAgo(user.createdAt) + by);
                added.title = T.formatDateTime(user.createdAt);
                side.appendChild(added);
                li.appendChild(side);
                fragment.appendChild(li);
            });
            if (!state.users.length) {
                fragment.appendChild(T.el('li', 'subuser-list__empty', 'No Sub End Users yet. Add the first one below.'));
            }
            listEl.textContent = '';
            listEl.appendChild(fragment);
            if (metaEl) metaEl.textContent = state.users.length ? T.plural(state.users.length, 'Sub End User') : '';
        }

        function showListMessage(text, isError) {
            listEl.textContent = '';
            listEl.appendChild(T.el('li', 'subuser-list__empty' + (isError ? ' subuser-list__empty--error' : ''), text));
            if (metaEl) metaEl.textContent = '';
        }

        async function loadList(project) {
            const token = ++state.token;
            showListMessage('Loading Sub End Users...', false);
            try {
                const data = await T.api(endpoint(project.id));
                if (token !== state.token) return;
                state.users = Array.isArray(data.users) ? data.users : [];
                renderList();
            } catch (err) {
                if (token !== state.token) return;
                showListMessage('Could not load Sub End Users: ' + err.message, true);
            }
        }

        // Called each time the dialog opens; Sub End Users never see this part
        function show(project) {
            closeDialog(false);
            state.project = project;
            clearForm();
            section.hidden = !canAdd(project);
            if (listPanel) listPanel.hidden = section.hidden;
            if (openButton) openButton.hidden = section.hidden;
            if (layout) layout.classList.toggle('project-detail-layout--with-subusers', !section.hidden);
            if (section.hidden) {
                state.token += 1;
                return;
            }
            loadList(project);
        }

        function openDialog() {
            if (!dialog || !openButton || section.hidden) return;
            state.returnFocus = document.activeElement;
            dialog.hidden = false;
            if (closeButton) closeButton.focus();
            if (parentModal) {
                parentModal.inert = true;
                parentModal.setAttribute('aria-hidden', 'true');
            }
            openButton.setAttribute('aria-expanded', 'true');
        }

        function closeDialog(restoreFocus) {
            if (!dialog || dialog.hidden) return false;
            dialog.hidden = true;
            if (parentModal) {
                parentModal.inert = false;
                parentModal.removeAttribute('aria-hidden');
            }
            if (openButton) openButton.setAttribute('aria-expanded', 'false');
            const target = state.returnFocus;
            state.returnFocus = null;
            if (restoreFocus !== false && target && target.getClientRects().length > 0) target.focus();
            return true;
        }

        if (openButton) openButton.addEventListener('click', openDialog);
        if (closeButton) closeButton.addEventListener('click', function () { closeDialog(); });
        if (dialog) {
            dialog.addEventListener('click', function (event) {
                if (event.target === dialog) closeDialog();
            });
        }

        document.addEventListener('keydown', function (event) {
            if (!dialog || dialog.hidden || event.key !== 'Tab') return;
            const focusableItems = Array.from(dialog.querySelectorAll(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
            )).filter(function (node) { return !node.hidden && node.getClientRects().length > 0; });
            if (!focusableItems.length) return;
            const first = focusableItems[0];
            const last = focusableItems[focusableItems.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            } else if (!dialog.contains(document.activeElement)) {
                event.preventDefault();
                first.focus();
            }
        });

        // Re-check a field as soon as the person fixes it
        SUBUSER_FIELDS.forEach(function (field) {
            const input = fields[field].input;
            if (!input) return;
            input.addEventListener('input', function () {
                if (input.getAttribute('aria-invalid') === 'true') showError(field, message(field));
            });
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            if (state.busy || !state.project) return;
            T.setFormError(formError, '');
            let first = null;
            SUBUSER_FIELDS.forEach(function (field) {
                const text = message(field);
                showError(field, text);
                if (text && !first) first = fields[field].input;
            });
            if (first) {
                first.focus();
                return;
            }

            const project = state.project;
            state.busy = true;
            submit.disabled = true;
            submit.textContent = 'Adding...';
            try {
                const data = await T.api(endpoint(project.id), {
                    method: 'POST',
                    body: {
                        displayName: value('displayName'),
                        username: value('username'),
                        email: value('email'),
                        password: value('password')
                    }
                });
                T.toast('success', data.user.displayName + ' can now sign in as "' + data.user.username + '" and test ' + project.name + '.');
                // The dialog may have moved on to another project meanwhile
                if (state.project !== project) return;
                state.users.unshift(data.user);
                renderList();
                clearForm();
                if (fields.displayName.input) fields.displayName.input.focus();
            } catch (err) {
                const fe = err.fieldErrors || {};
                let firstBad = null;
                SUBUSER_FIELDS.forEach(function (field) {
                    if (!fe[field]) return;
                    showError(field, fe[field]);
                    if (!firstBad) firstBad = fields[field].input;
                });
                if (firstBad) firstBad.focus();
                else T.setFormError(formError, err.message);
            } finally {
                state.busy = false;
                submit.disabled = false;
                submit.textContent = 'Add Sub End User';
            }
        });

        return { show: show, closeDialog: closeDialog };
    }

    window.SynqSubEndUsers = Object.freeze({ init: init });
})();
