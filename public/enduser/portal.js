/**
 * End User support portal: report an issue, follow your reports, and confirm
 * or reject a developer's fix.
 *
 * The server only returns tickets this account reported. Flow:
 *   POST /api/tickets                          report an issue ("open")
 *   GET  /api/tickets, GET /api/tickets/:id    follow progress
 *   PATCH /api/tickets/:id/status confirm      a resolved fix works ("closed")
 *   PATCH /api/tickets/:id/status reopen       still broken, back to the developer
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const ROLE_HOME = {
        leadtech: '../synqweb/dashboard.html',
        admin: '../synqweb/dashboard.html',
        dev: '../dev/dev-dashboard.html'
    };
    const MODULES = {
        'report-issue': { page: 'Report an Issue', title: 'Report an Issue | SynqWeb Support' },
        projects: { page: 'Projects', title: 'Projects | SynqWeb Support' },
        'my-reports': { page: 'My Reports', title: 'My Reports | SynqWeb Support' },
        updates: { page: 'Updates', title: 'Updates | SynqWeb Support' },
        'profile-settings': { page: 'Profile Settings', title: 'Profile Settings | SynqWeb Support' }
    };
    const REPORT_FIELDS = ['title', 'category', 'otherCategory', 'projectId', 'priority', 'description', 'steps'];
    const LIMITS = { title: 120, description: 2000, steps: 2000, note: 500 };
    const LIST_LIMIT = 100;
    const SEARCH_DEBOUNCE_MS = 200;
    const STATUS_FILTERS = ['all', 'resolved', 'open', 'active', 'closed'];

    function byId(id) {
        return document.getElementById(id);
    }

    function initials(name) {
        return T.initials(name, 'EU');
    }

    function renderAvatar(node, avatarUrl, displayName) {
        T.renderAvatar(node, avatarUrl, displayName, 'EU');
    }

    function applyUserIdentity(displayName, avatarUrl) {
        const name = displayName || 'End User';
        if (byId('topbar-user-name')) byId('topbar-user-name').textContent = name;
        renderAvatar(byId('topbar-user-avatar'), avatarUrl, name);
    }

    // ---------------------------------------------------------------------
    // Shell: session guard, navigation, mobile drawer, sign out
    // ---------------------------------------------------------------------
    function initShell(session, onModuleChange) {
        const navButtons = Array.from(document.querySelectorAll('.nav-item[data-module]'));
        const views = Array.from(document.querySelectorAll('.module-view'));
        const sidebar = byId('app-sidebar');
        const backdrop = byId('sidebar-backdrop');
        const menuBtn = byId('mobile-menu-btn');
        const breadcrumbPage = byId('breadcrumb-page');

        applyUserIdentity(session.displayName, session.avatarUrl || '');

        function setSidebarOpen(open) {
            if (!sidebar || !backdrop || !menuBtn) return;
            sidebar.classList.toggle('is-open', open);
            backdrop.hidden = !open;
            menuBtn.setAttribute('aria-expanded', String(open));
        }

        function activate(moduleId, updateHash) {
            const id = Object.prototype.hasOwnProperty.call(MODULES, moduleId) ? moduleId : 'report-issue';
            navButtons.forEach(function (btn) {
                const on = btn.dataset.module === id;
                btn.classList.toggle('is-active', on);
                if (on) btn.setAttribute('aria-current', 'page');
                else btn.removeAttribute('aria-current');
            });
            views.forEach(function (view) { view.hidden = view.id !== 'view-' + id; });
            if (breadcrumbPage) breadcrumbPage.textContent = MODULES[id].page;
            document.title = MODULES[id].title;
            if (updateHash && window.location.hash !== '#' + id) window.history.replaceState(null, '', '#' + id);
            setSidebarOpen(false);
            onModuleChange(id);
        }

        navButtons.forEach(function (btn) {
            btn.addEventListener('click', function () { activate(btn.dataset.module, true); });
        });
        window.addEventListener('hashchange', function () {
            activate(window.location.hash.replace(/^#/, ''), false);
        });
        if (menuBtn) {
            menuBtn.addEventListener('click', function () {
                setSidebarOpen(!(sidebar && sidebar.classList.contains('is-open')));
            });
        }
        if (backdrop) backdrop.addEventListener('click', function () { setSidebarOpen(false); });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !T.activeDialog()) setSidebarOpen(false);
        });
        const logoutBtn = byId('logout-btn');
        if (logoutBtn) logoutBtn.addEventListener('click', T.signOut);

        return { activate: activate };
    }

    // ---------------------------------------------------------------------
    // Screenshot picker: keeps the chosen images in a list the reporter can
    // add to (several picks) and remove from before sending
    // ---------------------------------------------------------------------
    function initScreenshotPicker() {
        const input = byId('report-screenshots');
        const list = byId('report-screenshot-list');
        const error = byId('report-screenshots-error');
        let chosen = [];
        let previews = [];

        function sameFile(a, b) {
            return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
        }

        // Mirror the list into the native input so it shows the right count
        function syncInput() {
            if (!input) return;
            try {
                const transfer = new DataTransfer();
                chosen.forEach(function (file) { transfer.items.add(file); });
                input.files = transfer.files;
            } catch (_unsupported) {
                input.value = '';
            }
        }

        function releasePreviews() {
            previews.forEach(function (url) { URL.revokeObjectURL(url); });
            previews = [];
        }

        function buildItem(file, index) {
            const li = T.el('li', 'file-pick');
            const url = URL.createObjectURL(file);
            previews.push(url);
            const img = T.el('img', 'file-pick__thumb');
            img.src = url;
            img.alt = '';
            img.decoding = 'async';
            li.appendChild(img);

            const meta = T.el('p', 'file-pick__meta');
            meta.appendChild(T.el('span', 'file-pick__name', file.name));
            meta.appendChild(T.el('span', 'file-pick__size', T.formatBytes(file.size)));
            li.appendChild(meta);

            const remove = T.el('button', 'btn btn--outline btn--xs', 'Remove');
            remove.type = 'button';
            remove.dataset.index = String(index);
            remove.setAttribute('aria-label', 'Remove ' + file.name);
            li.appendChild(remove);
            return li;
        }

        function render() {
            if (!list) return;
            releasePreviews();
            list.textContent = '';
            list.hidden = chosen.length === 0;
            const fragment = document.createDocumentFragment();
            chosen.forEach(function (file, index) { fragment.appendChild(buildItem(file, index)); });
            list.appendChild(fragment);
        }

        function validate() {
            const text = T.checkScreenshots(chosen);
            T.setFieldError(input, error, text);
            return text;
        }

        // Only valid images join the list; the first problem is shown under the field
        if (input) {
            input.addEventListener('change', function () {
                let problem = '';
                Array.from(input.files || []).forEach(function (file) {
                    if (chosen.some(function (c) { return sameFile(c, file); })) return;
                    const text = T.checkScreenshots(chosen.concat([file]));
                    if (text) {
                        if (!problem) problem = text;
                        return;
                    }
                    chosen.push(file);
                });
                syncInput();
                render();
                T.setFieldError(input, error, problem);
            });
        }

        if (list) {
            list.addEventListener('click', function (event) {
                const button = event.target.closest('button[data-index]');
                if (!button) return;
                const index = Number(button.dataset.index);
                chosen.splice(index, 1);
                syncInput();
                render();
                validate();
                // Keep keyboard focus in the list, or return it to the picker
                const buttons = list.querySelectorAll('button[data-index]');
                const next = buttons[Math.min(index, buttons.length - 1)];
                if (next) next.focus();
                else if (input) input.focus();
            });
        }

        return {
            input: input,
            files: function () { return chosen.slice(); },
            validate: validate,
            clear: function () {
                chosen = [];
                syncInput();
                render();
                T.setFieldError(input, error, '');
            }
        };
    }

    // Uploads the screenshots in order (at most 5) so the server's per-ticket
    // limit check sees each one; returns the messages of any that failed
    async function uploadScreenshots(ticketId, files) {
        const failed = [];
        for (const file of files) {
            try {
                await T.uploadScreenshot(ticketId, file);
            } catch (err) {
                failed.push(err.message);
            }
        }
        return failed;
    }

    // ---------------------------------------------------------------------
    // Report form
    // ---------------------------------------------------------------------
    function initReportForm(shell, onReported) {
        const form = byId('report-form');
        if (!form) return { loadMeta: function () {}, chooseProject: function () {} };
        const success = byId('report-success');
        const successCode = byId('report-success-code');
        const submit = byId('report-submit');
        const formError = byId('report-form-error');
        const successWarning = byId('report-success-warning');
        const screenshots = initScreenshotPicker();
        const inputs = {
            title: byId('report-title'),
            category: byId('report-category'),
            otherCategory: byId('report-category-other'),
            projectId: byId('report-project'),
            description: byId('report-description'),
            steps: byId('report-steps')
        };
        const otherCategoryWrap = byId('report-category-other-wrap');
        const priorityInputs = Array.from(form.querySelectorAll('input[name="priority"]'));
        const errors = {};
        REPORT_FIELDS.forEach(function (f) {
            errors[f] = byId(f === 'otherCategory'
                ? 'report-category-other-error'
                : 'report-' + (f === 'projectId' ? 'project' : f) + '-error');
        });
        let metaRequest = null;
        let busy = false;

        function selectedPriority() {
            const checked = priorityInputs.find(function (r) { return r.checked; });
            return checked ? checked.value : '';
        }

        function message(field) {
            const value = field === 'priority' ? selectedPriority() : (inputs[field] ? inputs[field].value.trim() : '');
            switch (field) {
                case 'title':
                    if (!value) return 'Give the issue a short title.';
                    return value.length > LIMITS.title ? 'Keep the title to 120 characters or fewer.' : '';
                case 'category': return value ? '' : 'Choose what kind of problem it is.';
                case 'otherCategory':
                    if (inputs.category.value !== 'Other') return '';
                    if (!value) return 'Specify the kind of problem.';
                    return value.length > 80 ? 'Keep the problem type to 80 characters or fewer.' : '';
                case 'priority': return value ? '' : 'Choose how serious it is.';
                case 'description':
                    if (!value) return 'Describe what went wrong.';
                    if (inputs.category.value === 'Other' && inputs.otherCategory.value.trim()) {
                        const fullDescription = 'Problem type: ' + inputs.otherCategory.value.trim() + '\n\n' + value;
                        if (fullDescription.length > LIMITS.description) {
                            return 'Keep the description and problem type to 2000 characters or fewer.';
                        }
                    }
                    return value.length > LIMITS.description ? 'Keep the description to 2000 characters or fewer.' : '';
                case 'steps': return value.length > LIMITS.steps ? 'Keep the steps to 2000 characters or fewer.' : '';
                default: return '';
            }
        }

        function showError(field, text) {
            if (field === 'priority') {
                priorityInputs.forEach(function (r) { r.setAttribute('aria-invalid', text ? 'true' : 'false'); });
                if (errors.priority) errors.priority.textContent = text || '';
            } else {
                T.setFieldError(inputs[field], errors[field], text);
            }
        }

        function updateOtherCategory() {
            const isOther = inputs.category.value === 'Other';
            if (otherCategoryWrap) otherCategoryWrap.hidden = !isOther;
            if (inputs.otherCategory) inputs.otherCategory.required = isOther;
            if (!isOther) {
                if (inputs.otherCategory) inputs.otherCategory.value = '';
                showError('otherCategory', '');
            }
        }

        function validate() {
            let first = null;
            REPORT_FIELDS.forEach(function (field) {
                const text = message(field);
                showError(field, text);
                if (text && !first) first = field === 'priority' ? priorityInputs[0] : inputs[field];
            });
            return first;
        }

        // Re-check a field as soon as the person fixes it
        Object.keys(inputs).forEach(function (field) {
            const input = inputs[field];
            if (!input) return;
            input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', function () {
                if (field === 'category') updateOtherCategory();
                if (input.getAttribute('aria-invalid') === 'true') showError(field, message(field));
                if (field === 'category' && inputs.otherCategory.getAttribute('aria-invalid') === 'true') {
                    showError('otherCategory', message('otherCategory'));
                }
            });
        });
        priorityInputs.forEach(function (r) {
            r.addEventListener('change', function () { showError('priority', ''); });
        });

        // One request even when called twice in a row (opening the form and
        // picking a project from the Projects screen), so options never double
        function loadMeta() {
            if (!metaRequest) {
                metaRequest = T.api('/api/tickets/meta').then(function (meta) {
                    const select = inputs.projectId;
                    if (select && Array.isArray(meta.projects)) {
                        const fragment = document.createDocumentFragment();
                        meta.projects.forEach(function (p) {
                            const option = T.el('option', null, p.name + ' (' + p.projectCode + ')');
                            option.value = p.id;
                            fragment.appendChild(option);
                        });
                        select.appendChild(fragment);
                    }
                }).catch(function () {
                    // The project list is optional; the form still works without it.
                    // Forget the failure so the next visit tries again.
                    metaRequest = null;
                });
            }
            return metaRequest;
        }

        // Start a report about one project (from the Projects screen)
        async function chooseProject(projectId) {
            if (form.hidden) showForm();
            await loadMeta();
            const select = inputs.projectId;
            const known = select && Array.from(select.options).some(function (o) { return o.value === projectId; });
            if (known) {
                select.value = projectId;
                showError('projectId', '');
            }
            if (inputs.title) inputs.title.focus();
        }

        function showForm() {
            if (success) success.hidden = true;
            T.setFormError(successWarning, '');
            form.hidden = false;
            form.reset();
            updateOtherCategory();
            REPORT_FIELDS.forEach(function (f) { showError(f, ''); });
            T.setFormError(formError, '');
            if (inputs.title) inputs.title.focus();
        }

        form.addEventListener('reset', function () {
            window.setTimeout(function () {
                updateOtherCategory();
                REPORT_FIELDS.forEach(function (f) { showError(f, ''); });
                T.setFormError(formError, '');
                screenshots.clear();
            }, 0);
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            if (busy) return;
            T.setFormError(formError, '');
            let invalid = validate();
            if (screenshots.validate() && !invalid) invalid = screenshots.input;
            if (invalid) {
                invalid.focus();
                return;
            }
            busy = true;
            submit.disabled = true;
            submit.textContent = 'Sending...';
            const files = screenshots.files();
            let created = null;
            try {
                const data = await T.api('/api/tickets', {
                    method: 'POST',
                    body: {
                        title: inputs.title.value.trim(),
                        category: inputs.category.value,
                        otherCategory: inputs.category.value === 'Other' ? inputs.otherCategory.value.trim() : '',
                        projectId: inputs.projectId ? inputs.projectId.value : '',
                        priority: selectedPriority(),
                        description: inputs.description.value.trim(),
                        steps: inputs.steps.value.trim()
                    }
                });
                created = data.ticket;
                let failed = [];
                if (files.length) {
                    submit.textContent = files.length === 1 ? 'Uploading screenshot...' : 'Uploading screenshots...';
                    failed = await uploadScreenshots(created.id, files);
                }
                if (successCode) successCode.textContent = created.code;
                T.setFormError(successWarning, failed.length
                    ? 'The report was sent, but ' + failed.length + ' of ' + files.length +
                      ' screenshots did not upload: ' + failed.join(' ') +
                      ' Describe what they showed in a note on the ticket instead.'
                    : '');
                screenshots.clear();
                form.hidden = true;
                if (success) {
                    success.hidden = false;
                    success.focus();
                }
                onReported();
            } catch (err) {
                if (created) {
                    // The ticket exists; never let a later error invite a duplicate report
                    T.setFormError(formError, 'Your report ' + created.code + ' was sent, but something went wrong after it: ' + err.message);
                    return;
                }
                const fe = err.fieldErrors || {};
                let first = null;
                Object.keys(fe).forEach(function (field) {
                    if (REPORT_FIELDS.indexOf(field) === -1) return;
                    showError(field, fe[field]);
                    if (!first) first = field === 'priority' ? priorityInputs[0] : inputs[field];
                });
                if (first) first.focus();
                else T.setFormError(formError, err.message);
            } finally {
                busy = false;
                submit.disabled = false;
                submit.textContent = 'Submit Report';
            }
        });

        const another = byId('report-another');
        const view = byId('report-view');
        if (another) another.addEventListener('click', showForm);
        if (view) view.addEventListener('click', function () { shell.activate('my-reports', true); });

        return { loadMeta: loadMeta, showForm: showForm, chooseProject: chooseProject };
    }

    // ---------------------------------------------------------------------
    // Projects: the systems this person uses. Selecting one opens its details,
    // where they can report an issue with it and (main End Users only) add
    // Sub End Users who test it with their own sign-in.
    // ---------------------------------------------------------------------
    const PROJECT_STATUS = {
        active: 'Active',
        in_review: 'In review',
        on_hold: 'On hold'
    };

    function initProjects(onReport) {
        const list = byId('projects-list');
        const meta = byId('projects-meta');
        const search = byId('projects-search');
        if (!list) return { load: function () {}, setTickets: function () {} };

        const state = { projects: [], tickets: [], query: '', loaded: false, request: null, canAddSubEndUsers: false };

        function findProject(id) {
            return state.projects.find(function (p) { return p.id === id; }) || null;
        }

        function reportCounts(projectId) {
            const counts = { open: 0, toCheck: 0 };
            state.tickets.forEach(function (t) {
                if (t.projectId !== projectId) return;
                if (t.status === 'resolved') counts.toCheck += 1;
                else if (t.status !== 'closed') counts.open += 1;
            });
            return counts;
        }

        function reportsSummary(projectId) {
            const c = reportCounts(projectId);
            const parts = [];
            if (c.toCheck) parts.push(T.plural(c.toCheck, 'fix') + ' to check');
            if (c.open) parts.push(T.plural(c.open, 'open report'));
            return { text: parts.length ? 'Your reports: ' + parts.join(' • ') : 'No open reports from you', attention: c.toCheck > 0 };
        }

        // Logo, or the project's initials when there is none (or it fails to load)
        function buildMark(project, className) {
            const mark = T.el('span', className + ' project-tile__mark', initials(project.name));
            mark.setAttribute('aria-hidden', 'true');
            if (!project.logoUrl) return mark;
            const img = T.el('img', className + ' project-tile__logo');
            img.alt = '';
            img.decoding = 'async';
            img.addEventListener('error', function () { img.replaceWith(mark); }, { once: true });
            img.src = project.logoUrl;
            return img;
        }

        // ------------------------------------------------------------------
        // Cards: each whole card is one button that opens the details
        // ------------------------------------------------------------------
        function buildTile(project, index) {
            const li = T.el('li', 'project-directory__item');
            const card = T.el('button', 'card project-tile');
            card.type = 'button';
            card.dataset.projectId = project.id;
            const nameId = 'project-tile-name-' + index;
            const codeId = 'project-tile-code-' + index;
            const reportsId = 'project-tile-reports-' + index;
            card.setAttribute('aria-labelledby', nameId + ' ' + codeId);
            card.setAttribute('aria-describedby', reportsId);

            const head = T.el('span', 'project-tile__head');
            head.appendChild(buildMark(project, 'project-tile__icon'));
            const titles = T.el('span', 'project-tile__titles');
            const name = T.el('span', 'project-tile__name', project.name);
            name.id = nameId;
            const code = T.el('span', 'cell-mono project-tile__code', project.projectCode);
            code.id = codeId;
            titles.appendChild(name);
            titles.appendChild(code);
            head.appendChild(titles);
            card.appendChild(head);

            if (project.description) card.appendChild(T.el('span', 'project-tile__desc', project.description));
            const summary = reportsSummary(project.id);
            const reports = T.el('span', 'project-tile__reports' + (summary.attention ? ' project-tile__reports--attention' : ''), summary.text);
            reports.id = reportsId;
            card.appendChild(reports);
            card.appendChild(T.el('span', 'project-tile__cta', 'View details'));
            li.appendChild(card);
            return li;
        }

        function matches(project) {
            if (!state.query) return true;
            return [project.name, project.projectCode, project.description].join(' ').toLowerCase()
                .indexOf(state.query) !== -1;
        }

        const projectsPager = T.createPager(list, { label: 'Project directory pages', pageSize: 10, onChange: render });

        function render() {
            const shown = state.projects.filter(matches);
            const fragment = document.createDocumentFragment();
            projectsPager.slice(shown).forEach(function (p, i) { fragment.appendChild(buildTile(p, i)); });
            if (!shown.length) {
                fragment.appendChild(T.el('li', 'project-directory__empty', state.projects.length
                    ? 'No projects match "' + state.query + '".'
                    : 'No projects yet. Your Admin adds the systems you can report problems with.'));
            }
            list.textContent = '';
            list.appendChild(fragment);
            if (meta) {
                const total = state.projects.length;
                meta.textContent = !total ? '' : state.query
                    ? shown.length + ' of ' + T.plural(total, 'project')
                    : T.plural(total, 'project');
            }
        }

        function showLoadError(message) {
            list.textContent = '';
            list.appendChild(T.el('li', 'project-directory__empty project-directory__empty--error',
                'Could not load projects: ' + message));
            if (meta) meta.textContent = '';
        }

        // Fetched once per visit: logos can be large, and the list rarely changes
        function load() {
            if (state.loaded) {
                render();
                return Promise.resolve();
            }
            if (!state.request) {
                state.request = T.api('/api/workspace/projects/catalog').then(function (data) {
                    state.projects = Array.isArray(data.projects) ? data.projects : [];
                    state.canAddSubEndUsers = data.canAddSubEndUsers === true;
                    state.loaded = true;
                    render();
                }).catch(function (err) {
                    showLoadError(err.message);
                }).finally(function () {
                    state.request = null;
                });
            }
            return state.request;
        }

        function setTickets(tickets) {
            state.tickets = Array.isArray(tickets) ? tickets : [];
            if (state.loaded) render();
        }

        // ------------------------------------------------------------------
        // Details dialog
        // ------------------------------------------------------------------
        const d = {
            modal: byId('project-detail-modal'),
            mark: byId('project-detail-mark'),
            code: byId('project-detail-code'),
            name: byId('project-detail-name'),
            facts: byId('project-detail-facts'),
            description: byId('project-detail-description'),
            url: byId('project-detail-url'),
            report: byId('project-detail-report'),
            open: byId('project-detail-open'),
            close: byId('project-detail-close'),
            done: byId('project-detail-done')
        };
        let current = null;
        // Sub End Users section (synq-sub-end-users.js); only main End Users add them
        const subUsers = window.SynqSubEndUsers
            ? window.SynqSubEndUsers.init({ canAdd: function () { return state.canAddSubEndUsers; } })
            : { show: function () {} };

        function addFact(label, value) {
            const pair = T.el('div');
            pair.appendChild(T.el('dt', 'detail-label', label));
            pair.appendChild(T.el('dd', 'detail-value', value));
            d.facts.appendChild(pair);
        }

        // The system's link when the Admin has added it (opens in a new tab)
        function fillUrl(projectUrl) {
            d.url.textContent = '';
            d.url.classList.toggle('cell-secondary', !projectUrl);
            if (!projectUrl) {
                d.url.textContent = 'No link yet. Your Admin adds it once the system is ready.';
                return;
            }
            const link = T.el('a', 'project-detail__url', projectUrl);
            link.href = projectUrl;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.appendChild(T.el('span', 'visually-hidden', ' (opens in a new tab)'));
            d.url.appendChild(link);
        }

        function fillDetails(project) {
            if (d.mark) {
                d.mark.textContent = '';
                d.mark.appendChild(buildMark(project, 'project-detail__icon'));
            }
            if (d.code) d.code.textContent = project.projectCode;
            if (d.name) d.name.textContent = project.name;
            if (d.facts) {
                const c = reportCounts(project.id);
                d.facts.textContent = '';
                addFact('Status', PROJECT_STATUS[project.status] || 'Active');
                addFact('Project code', project.projectCode);
                addFact('Your open reports', String(c.open));
                addFact('Fixes for you to check', String(c.toCheck));
            }
            if (d.description) {
                d.description.textContent = project.description || 'No description yet.';
                d.description.classList.toggle('cell-secondary', !project.description);
            }
            if (d.url) fillUrl(project.projectUrl);
            if (d.report) {
                d.report.textContent = 'Report an Issue';
                d.report.appendChild(T.el('span', 'visually-hidden', ' with ' + project.name));
            }
            if (d.open) {
                d.open.hidden = !project.projectUrl;
                if (project.projectUrl) d.open.href = project.projectUrl;
                else d.open.removeAttribute('href');
            }
        }

        function openProject(projectId, opener) {
            const project = findProject(projectId);
            if (!project || !d.modal) return;
            current = project;
            fillDetails(project);
            subUsers.show(project);
            T.openDialog(d.modal, d.report || d.close, opener);
        }

        T.bindDialog(d.modal, [d.close, d.done]);

        if (d.report) {
            d.report.addEventListener('click', function () {
                if (!current) return;
                const projectId = current.id;
                T.closeDialog();
                onReport(projectId);
            });
        }

        list.addEventListener('click', function (event) {
            const card = event.target.closest('button[data-project-id]');
            if (card) openProject(card.dataset.projectId, card);
        });

        if (search) {
            search.addEventListener('input', T.debounce(function () {
                state.query = search.value.trim().toLowerCase();
                if (state.loaded) render();
            }, SEARCH_DEBOUNCE_MS));
        }

        return { load: load, setTickets: setTickets };
    }

    // ---------------------------------------------------------------------
    // My Reports + details
    // ---------------------------------------------------------------------
    function initReports(onTicketsLoaded) {
        const body = byId('reports-body');
        const updatesFeed = byId('updates-feed');
        const updatesRefresh = byId('updates-refresh');
        const updateTabs = Array.from(document.querySelectorAll('#updates-tabs [data-update-filter]'));
        const updateKpiCards = Array.from(document.querySelectorAll('#view-updates .kpi-card--interactive[data-update-kpi]'));
        const updateKpi = {
            all: byId('updates-kpi-all'),
            allSub: byId('updates-kpi-all-sub'),
            resolved: byId('updates-kpi-resolved'),
            active: byId('updates-kpi-active'),
            activeSub: byId('updates-kpi-active-sub'),
            closed: byId('updates-kpi-closed')
        };
        const updatesPanel = byId('updates-panel');
        const closedBtn = byId('reports-closed-btn');
        const kpiCards = Array.from(document.querySelectorAll('#view-my-reports .kpi-card--interactive[data-report-kpi]'));
        const kpi = {
            all: byId('reports-kpi-all'),
            allSub: byId('reports-kpi-all-sub'),
            resolved: byId('reports-kpi-resolved'),
            open: byId('reports-kpi-open'),
            active: byId('reports-kpi-active'),
            activeSub: byId('reports-kpi-active-sub')
        };
        const panel = null;
        const search = byId('reports-search');
        const attention = byId('reports-attention');
        const d = {
            modal: byId('ticket-detail-modal'),
            code: byId('ticket-detail-code'),
            title: byId('ticket-detail-title'),
            callout: byId('ticket-detail-callout'),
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
            reopen: byId('ticket-detail-reopen'),
            confirm: byId('ticket-detail-confirm')
        };
        const n = {
            modal: byId('ticket-note-modal'),
            form: byId('ticket-note-form'),
            code: byId('ticket-note-code'),
            input: byId('ticket-note-input'),
            error: byId('ticket-note-error'),
            formError: byId('ticket-note-form-error'),
            submit: byId('ticket-note-submit'),
            cancel: byId('ticket-note-cancel'),
            close: byId('ticket-note-close')
        };
        const state = { tickets: [], filter: 'all', updateFilter: 'all', query: '', current: null, busy: false };

        const CALLOUTS = {
            open: 'Waiting for an Admin to assign a developer.',
            assigned: 'A developer has it in their queue.',
            in_progress: 'A developer is working on it now.',
            resolved: 'The developer says it is fixed. Please check, then confirm or send it back.',
            closed: 'Closed. Thanks for confirming the fix.'
        };

        function matchesFilter(t) {
            if (state.filter === 'all') return true;
            if (state.filter === 'active') return t.status === 'assigned' || t.status === 'in_progress';
            return t.status === state.filter;
        }

        function matchesQuery(t) {
            const q = state.query;
            return !q || [t.code, t.title, t.category].some(function (v) {
                return String(v || '').toLowerCase().indexOf(q) !== -1;
            });
        }

        function buildRow(t) {
            const tr = T.el('tr');
            tr.appendChild(T.el('td', 'cell-mono', t.code));
            const issue = T.el('td');
            issue.appendChild(T.el('div', 'cell-primary', t.title));
            issue.appendChild(T.el('div', 'cell-secondary', t.category + ' • reported ' + T.timeAgo(t.createdAt)));
            tr.appendChild(issue);
            const status = T.el('td');
            status.appendChild(T.statusBadge(t.status));
            if (t.status === 'resolved') status.appendChild(T.el('div', 'status-note', 'Please check the fix'));
            tr.appendChild(status);
            tr.appendChild(T.el('td', t.assignee ? null : 'text-muted', t.assignee ? t.assignee.displayName : 'Not yet'));
            const updated = T.el('td', 'cell-nowrap', T.timeAgo(t.updatedAt));
            updated.title = T.formatDateTime(t.updatedAt);
            tr.appendChild(updated);
            const actions = T.el('td');
            actions.appendChild(t.status === 'resolved'
                ? T.button('Check Fix', 'btn btn--primary btn--xs', { 'data-action': 'view', 'data-ticket-id': t.id, 'aria-label': 'Check the fix for ' + t.code })
                : T.button('View', 'btn btn--outline btn--xs', { 'data-action': 'view', 'data-ticket-id': t.id, 'aria-label': 'View ' + t.code }));
            tr.appendChild(actions);
            return tr;
        }

        function updateSummaryText(t) {
            const dev = t.assignee ? t.assignee.displayName : 'a developer';
            switch (t.status) {
                case 'open': return 'Waiting for a Lead Tech to assign a developer.';
                case 'assigned': return 'Assigned to ' + dev + ' and queued for work.';
                case 'in_progress': return dev + ' is actively working on this issue.';
                case 'resolved': return t.resolutionNote ? 'Fix ready: ' + t.resolutionNote : 'Marked resolved — please check and confirm.';
                case 'closed': return 'Confirmed fixed and closed.';
                default: return 'Ticket updated.';
            }
        }

        function buildUpdateItem(t) {
            const li = T.el('li', 'updates-feed__item');
            const content = T.el('div', 'updates-feed__body');
            const head = T.el('div', 'updates-feed__head');
            head.appendChild(T.el('span', 'cell-mono', t.code));
            head.appendChild(T.el('span', 'updates-feed__title', t.title));
            head.appendChild(T.statusBadge(t.status));
            content.appendChild(head);
            content.appendChild(T.el('p', 'updates-feed__summary', updateSummaryText(t)));

            const meta = T.el('div', 'updates-feed__meta');
            const when = T.el('span', 'cell-nowrap text-muted', T.timeAgo(t.updatedAt));
            when.title = T.formatDateTime(t.updatedAt);
            meta.appendChild(when);
            meta.appendChild(t.status === 'resolved'
                ? T.button('Check Fix', 'btn btn--primary btn--xs', { 'data-action': 'view', 'data-ticket-id': t.id, 'aria-label': 'Check the fix for ' + t.code })
                : T.button('View', 'btn btn--outline btn--xs', { 'data-action': 'view', 'data-ticket-id': t.id, 'aria-label': 'View ' + t.code }));

            li.appendChild(content);
            li.appendChild(meta);
            return li;
        }

        const reportsPager = T.createPager(body, { label: 'My report pages', pageSize: 10, onChange: render });
        const updatesPager = T.createPager(updatesFeed, { label: 'Updates pages', pageSize: 10, onChange: renderUpdates });

        function renderUpdates() {
            if (!updatesFeed) return;
            const items = state.tickets
                .filter(function (t) {
                    if (state.updateFilter === 'all') return true;
                    if (state.updateFilter === 'active') return t.status === 'assigned' || t.status === 'in_progress';
                    return t.status === state.updateFilter;
                })
                .slice()
                .sort(function (a, b) {
                    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
                });
            const fragment = document.createDocumentFragment();
            updatesPager.slice(items).forEach(function (t) { fragment.appendChild(buildUpdateItem(t)); });
            if (!items.length) {
                fragment.appendChild(T.el('li', 'updates-feed__empty', state.tickets.length
                    ? 'No updates in this category.'
                    : 'No updates yet. Report an issue to start tracking progress.'));
            }
            updatesFeed.textContent = '';
            updatesFeed.appendChild(fragment);
        }

        function render() {
            if (!body) return;
            const rows = state.tickets.filter(function (t) { return matchesFilter(t) && matchesQuery(t); });
            const fragment = document.createDocumentFragment();
            reportsPager.slice(rows).forEach(function (t) { fragment.appendChild(buildRow(t)); });
            if (!rows.length) {
                fragment.appendChild(T.emptyRow(6, state.tickets.length
                    ? 'No reports match this filter.'
                    : 'You have not reported any issues yet. Use "Report an Issue" when something goes wrong.'));
            }
            body.textContent = '';
            body.appendChild(fragment);
        }

        function renderCounts(counts) {
            if (kpi.all) kpi.all.textContent = String(counts.all || 0);
            if (kpi.allSub) kpi.allSub.textContent = (counts.closed || 0) + ' closed';
            if (kpi.resolved) kpi.resolved.textContent = String(counts.resolved || 0);
            if (kpi.open) kpi.open.textContent = String(counts.open || 0);
            if (kpi.active) kpi.active.textContent = String(counts.active || 0);
            if (kpi.activeSub) kpi.activeSub.textContent = (counts.assigned || 0) + ' assigned • ' + (counts.in_progress || 0) + ' working';

            if (closedBtn) {
                const countEl = closedBtn.querySelector('[data-report-count="closed"]');
                if (countEl) countEl.textContent = '(' + (counts.closed || 0) + ')';
            }

            if (updateKpi.all) updateKpi.all.textContent = String(counts.all || 0);
            if (updateKpi.allSub) updateKpi.allSub.textContent = (counts.open || 0) + ' waiting';
            if (updateKpi.resolved) updateKpi.resolved.textContent = String(counts.resolved || 0);
            if (updateKpi.active) updateKpi.active.textContent = String(counts.active || 0);
            if (updateKpi.activeSub) updateKpi.activeSub.textContent = (counts.assigned || 0) + ' assigned • ' + (counts.in_progress || 0) + ' working';
            if (updateKpi.closed) updateKpi.closed.textContent = String(counts.closed || 0);
            if (attention) {
                const waiting = counts.resolved || 0;
                attention.hidden = waiting === 0;
                attention.textContent = String(waiting);
                attention.setAttribute('aria-label', T.plural(waiting, 'fix') + ' to check');
            }
        }

        async function load() {
            try {
                const data = await T.api('/api/tickets?limit=' + LIST_LIMIT);
                state.tickets = data.tickets || [];
                renderCounts(data.counts || {});
                render();
                renderUpdates();
                if (onTicketsLoaded) onTicketsLoaded(state.tickets);
            } catch (err) {
                if (body) {
                    body.textContent = '';
                    body.appendChild(T.emptyRow(6, 'Could not load your reports: ' + err.message));
                }
                if (updatesFeed) {
                    updatesFeed.textContent = '';
                    updatesFeed.appendChild(T.el('li', 'updates-feed__empty', 'Could not load updates: ' + err.message));
                }
            }
        }

        function setReportFilter(status) {
            state.filter = STATUS_FILTERS.indexOf(status) !== -1 ? status : 'all';
            kpiCards.forEach(function (card) {
                const on = card.dataset.reportKpi === state.filter;
                card.classList.toggle('is-active', on);
                card.setAttribute('aria-pressed', String(on));
            });
            if (closedBtn) {
                const on = state.filter === 'closed';
                closedBtn.classList.toggle('is-active', on);
                closedBtn.setAttribute('aria-pressed', String(on));
            }
            reportsPager.setPage(1);
            render();
        }

        kpiCards.forEach(function (card) {
            card.addEventListener('click', function () {
                setReportFilter(card.dataset.reportKpi || 'all');
            });
        });

        if (closedBtn) {
            closedBtn.addEventListener('click', function () {
                setReportFilter(state.filter === 'closed' ? 'all' : 'closed');
            });
        }

        if (search) {
            search.addEventListener('input', T.debounce(function () {
                state.query = search.value.trim().toLowerCase();
                projectsPager.setPage(1);
                render();
            }, SEARCH_DEBOUNCE_MS));
        }

        // --------------------------- details
        function showDetail(ticket) {
            state.current = ticket;
            T.renderTicketDetail(d, ticket);
            if (d.callout) {
                d.callout.textContent = CALLOUTS[ticket.status] || '';
                d.callout.hidden = !CALLOUTS[ticket.status];
                d.callout.className = 'callout' + (ticket.status === 'resolved' ? ' callout--action' : '');
            }
            const resolved = ticket.status === 'resolved';
            if (d.reopen) d.reopen.hidden = !resolved;
            if (d.confirm) d.confirm.hidden = !resolved;
            T.setFormError(d.error, '');
        }

        async function openDetail(id, opener) {
            try {
                const data = await T.api('/api/tickets/' + encodeURIComponent(id));
                showDetail(data.ticket);
                const focus = data.ticket.status === 'resolved' && d.confirm ? d.confirm : d.done;
                T.openDialog(d.modal, focus, opener);
            } catch (err) {
                T.toast('error', err.message);
            }
        }

        T.bindDialog(d.modal, [d.close, d.done]);

        [body, updatesFeed].forEach(function (container) {
            if (!container) return;
            container.addEventListener('click', function (event) {
                const btn = event.target.closest('button[data-action="view"]');
                if (btn && btn.dataset.ticketId) openDetail(btn.dataset.ticketId, btn);
            });
        });

        function syncUpdateKpis(filter) {
            updateKpiCards.forEach(function (card) {
                const on = card.dataset.updateKpi === filter;
                card.classList.toggle('is-active', on);
                card.setAttribute('aria-pressed', String(on));
            });
        }

        function selectUpdateTab(target, moveFocus) {
            updateTabs.forEach(function (t) {
                const on = t === target;
                t.classList.toggle('is-active', on);
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
            });
            if (updatesPanel) updatesPanel.setAttribute('aria-labelledby', target.id);
            if (moveFocus) target.focus();
            state.updateFilter = target.dataset.updateFilter || 'all';
            syncUpdateKpis(state.updateFilter);
            renderUpdates();
        }

        updateTabs.forEach(function (tab, index) {
            tab.addEventListener('click', function () { selectUpdateTab(tab, false); });
            tab.addEventListener('keydown', function (event) {
                let next = null;
                if (event.key === 'ArrowRight') next = updateTabs[(index + 1) % updateTabs.length];
                else if (event.key === 'ArrowLeft') next = updateTabs[(index - 1 + updateTabs.length) % updateTabs.length];
                else if (event.key === 'Home') next = updateTabs[0];
                else if (event.key === 'End') next = updateTabs[updateTabs.length - 1];
                if (next) {
                    event.preventDefault();
                    selectUpdateTab(next, true);
                }
            });
        });

        updateKpiCards.forEach(function (card) {
            card.addEventListener('click', function () {
                const filter = card.dataset.updateKpi || 'all';
                const targetTab = updateTabs.find(function (t) { return t.dataset.updateFilter === filter; });
                if (targetTab) selectUpdateTab(targetTab, false);
            });
        });

        if (updatesRefresh) {
            updatesRefresh.addEventListener('click', function () {
                load();
            });
        }

        async function changeStatus(action, note) {
            const ticket = state.current;
            const data = await T.api('/api/tickets/' + encodeURIComponent(ticket.id) + '/status', {
                method: 'PATCH',
                body: { action: action, note: note || '' }
            });
            await load();
            return data.ticket;
        }

        if (d.confirm) {
            d.confirm.addEventListener('click', async function () {
                if (!state.current || state.busy) return;
                state.busy = true;
                d.confirm.disabled = true;
                try {
                    const updated = await changeStatus('confirm');
                    showDetail(updated);
                    d.done.focus();
                    T.toast('success', updated.code + ' is closed. Thanks for confirming.');
                } catch (err) {
                    T.setFormError(d.error, err.message);
                } finally {
                    state.busy = false;
                    d.confirm.disabled = false;
                }
            });
        }

        if (d.reopen) {
            d.reopen.addEventListener('click', function () {
                if (!state.current || !n.form) return;
                n.form.reset();
                T.setFieldError(n.input, n.error, '');
                T.setFormError(n.formError, '');
                if (n.code) n.code.textContent = state.current.code;
                T.openDialog(n.modal, n.input, null);
            });
        }

        T.bindDialog(n.modal, [n.close, n.cancel]);

        if (n.form) {
            n.input.addEventListener('input', function () {
                if (n.input.getAttribute('aria-invalid') === 'true' && n.input.value.trim()) {
                    T.setFieldError(n.input, n.error, '');
                }
            });
            n.form.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (!state.current || state.busy) return;
                const note = n.input.value.trim();
                if (!note) {
                    T.setFieldError(n.input, n.error, 'Tell the developer what is still wrong.');
                    n.input.focus();
                    return;
                }
                if (note.length > LIMITS.note) {
                    T.setFieldError(n.input, n.error, 'Keep the note to 500 characters or fewer.');
                    n.input.focus();
                    return;
                }
                state.busy = true;
                n.submit.disabled = true;
                n.submit.textContent = 'Sending...';
                try {
                    const updated = await changeStatus('reopen', note);
                    T.closeDialog();
                    T.toast('success', updated.code + ' was sent back' +
                        (updated.assignee ? ' to ' + updated.assignee.displayName : ' for a new developer') + '.');
                } catch (err) {
                    if (err.fieldErrors && err.fieldErrors.note) T.setFieldError(n.input, n.error, err.fieldErrors.note);
                    else T.setFormError(n.formError, err.message);
                } finally {
                    state.busy = false;
                    n.submit.disabled = false;
                    n.submit.textContent = 'Send Back';
                }
            });
        }

        return { load: load };
    }

    // ---------------------------------------------------------------------
    // Profile Settings
    // ---------------------------------------------------------------------
    function initProfileSettings(session) {
        const form = byId('profile-form');
        if (!form) return;
        const avatarPreview = byId('profile-avatar-preview');
        const avatarInput = byId('profile-avatar-input');
        const avatarRemove = byId('profile-avatar-remove');
        const avatarErr = byId('profile-avatar-error');
        const usernameEl = byId('profile-username');
        const emailEl = byId('profile-email');
        const displayNameEl = byId('profile-display-name');
        const displayNameErr = byId('profile-display-name-error');
        const currentPwEl = byId('profile-current-password');
        const currentPwErr = byId('profile-current-password-error');
        const newPwEl = byId('profile-new-password');
        const newPwErr = byId('profile-new-password-error');
        const confirmPwEl = byId('profile-confirm-password');
        const confirmPwErr = byId('profile-confirm-password-error');
        const formError = byId('profile-form-error');
        const submitBtn = byId('profile-submit');
        let pendingAvatar = session.avatarUrl || '';
        let busy = false;

        function syncAvatarPreview() {
            const name = (displayNameEl && displayNameEl.value.trim()) || session.displayName || 'End User';
            renderAvatar(avatarPreview, pendingAvatar, name);
            if (avatarRemove) avatarRemove.hidden = !pendingAvatar;
        }

        if (usernameEl) usernameEl.value = session.username || '';
        if (emailEl) emailEl.value = session.email || '';
        if (displayNameEl) displayNameEl.value = session.displayName || '';
        syncAvatarPreview();

        if (avatarInput) {
            avatarInput.addEventListener('change', async function () {
                const file = avatarInput.files && avatarInput.files[0];
                if (!file) return;
                if (avatarErr) avatarErr.textContent = '';
                try {
                    pendingAvatar = await T.resizeAvatar(file);
                    syncAvatarPreview();
                } catch (err) {
                    if (avatarErr) avatarErr.textContent = err.message;
                    avatarInput.value = '';
                }
            });
        }

        if (avatarRemove) {
            avatarRemove.addEventListener('click', function () {
                pendingAvatar = '';
                if (avatarInput) avatarInput.value = '';
                if (avatarErr) avatarErr.textContent = '';
                syncAvatarPreview();
            });
        }

        [
            [displayNameEl, displayNameErr],
            [currentPwEl, currentPwErr],
            [newPwEl, newPwErr],
            [confirmPwEl, confirmPwErr]
        ].forEach(function (pair) {
            if (!pair[0]) return;
            pair[0].addEventListener('input', function () {
                if (pair[0].getAttribute('aria-invalid') === 'true') {
                    T.setFieldError(pair[0], pair[1], '');
                }
                T.setFormError(formError, '');
            });
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            if (busy) return;
            T.setFormError(formError, '');

            const displayName = displayNameEl ? displayNameEl.value.trim() : '';
            const currentPassword = currentPwEl ? currentPwEl.value : '';
            const newPassword = newPwEl ? newPwEl.value : '';
            const confirmPassword = confirmPwEl ? confirmPwEl.value : '';

            let firstInvalid = null;
            if (!displayName) {
                T.setFieldError(displayNameEl, displayNameErr, 'Display name is required.');
                firstInvalid = displayNameEl;
            } else if (displayName.length > 80) {
                T.setFieldError(displayNameEl, displayNameErr, 'Keep display name to 80 characters or fewer.');
                firstInvalid = displayNameEl;
            } else {
                T.setFieldError(displayNameEl, displayNameErr, '');
            }

            if (newPassword || currentPassword || confirmPassword) {
                if (!currentPassword) {
                    T.setFieldError(currentPwEl, currentPwErr, 'Enter your current password.');
                    if (!firstInvalid) firstInvalid = currentPwEl;
                } else {
                    T.setFieldError(currentPwEl, currentPwErr, '');
                }
                if (newPassword.length < 6) {
                    T.setFieldError(newPwEl, newPwErr, 'New password must be at least 6 characters.');
                    if (!firstInvalid) firstInvalid = newPwEl;
                } else {
                    T.setFieldError(newPwEl, newPwErr, '');
                }
                if (confirmPassword !== newPassword) {
                    T.setFieldError(confirmPwEl, confirmPwErr, 'Passwords do not match.');
                    if (!firstInvalid) firstInvalid = confirmPwEl;
                } else {
                    T.setFieldError(confirmPwEl, confirmPwErr, '');
                }
            } else {
                T.setFieldError(currentPwEl, currentPwErr, '');
                T.setFieldError(newPwEl, newPwErr, '');
                T.setFieldError(confirmPwEl, confirmPwErr, '');
            }

            if (firstInvalid) {
                firstInvalid.focus();
                return;
            }

            busy = true;
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Saving...';
            }
            try {
                const data = await T.api('/api/auth/profile', {
                    method: 'PATCH',
                    body: {
                        displayName: displayName,
                        avatarUrl: pendingAvatar,
                        currentPassword: currentPassword,
                        newPassword: newPassword
                    }
                });
                const updatedName = (data.user && data.user.displayName) || displayName;
                const updatedAvatar = (data.user && data.user.avatarUrl !== undefined) ? data.user.avatarUrl : pendingAvatar;
                pendingAvatar = updatedAvatar;
                session.displayName = updatedName;
                session.avatarUrl = updatedAvatar;
                try {
                    window.sessionStorage.setItem('ticketing_active_session', JSON.stringify(session));
                } catch (_err) {
                    // Ignore storage write errors
                }
                applyUserIdentity(updatedName, updatedAvatar);
                syncAvatarPreview();
                if (currentPwEl) currentPwEl.value = '';
                if (newPwEl) newPwEl.value = '';
                if (confirmPwEl) confirmPwEl.value = '';
                T.toast('success', 'Profile settings saved.');
            } catch (err) {
                const fe = err.fieldErrors || {};
                if (fe.avatarUrl && avatarErr) avatarErr.textContent = fe.avatarUrl;
                if (fe.displayName) T.setFieldError(displayNameEl, displayNameErr, fe.displayName);
                if (fe.currentPassword) T.setFieldError(currentPwEl, currentPwErr, fe.currentPassword);
                if (fe.newPassword) T.setFieldError(newPwEl, newPwErr, fe.newPassword);
                if (!fe.avatarUrl && !fe.displayName && !fe.currentPassword && !fe.newPassword) {
                    T.setFormError(formError, err.message);
                }
            } finally {
                busy = false;
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Save Changes';
                }
            }
        });
    }

    function init() {
        const session = T.getSession();
        if (!session || !session.token) {
            T.signOut();
            return;
        }
        if (session.role !== 'enduser') {
            window.location.replace(ROLE_HOME[session.role] || '/login');
            return;
        }

        let projects = null;
        // Each project card counts this person's own reports about it
        const reports = initReports(function (tickets) {
            if (projects) projects.setTickets(tickets);
        });
        let report = null;
        const shell = initShell(session, function (moduleId) {
            if (moduleId === 'my-reports' || moduleId === 'updates') reports.load();
            if (moduleId === 'report-issue' && report) report.loadMeta();
            if (moduleId === 'projects' && projects) projects.load();
        });
        report = initReportForm(shell, reports.load);
        projects = initProjects(function (projectId) {
            shell.activate('report-issue', true);
            report.chooseProject(projectId);
        });
        initProfileSettings(session);

        const hash = window.location.hash.replace(/^#/, '');
        const start = Object.prototype.hasOwnProperty.call(MODULES, hash) ? hash : 'report-issue';
        shell.activate(start, false);
        // Sidebar badge ("fixes to check") even when opening on the report form
        if (start !== 'my-reports') reports.load();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
