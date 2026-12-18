(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';

    function createPagination(options) {
        const settings = options || {};
        const requestedTotalPages = Number(settings.totalPages);
        const totalPages = Number.isFinite(requestedTotalPages)
            ? Math.max(1, Math.trunc(requestedTotalPages))
            : 1;
        const requestedCurrentPage = Number(settings.currentPage);
        const currentPage = Math.min(
            totalPages,
            Number.isFinite(requestedCurrentPage) ? Math.max(1, Math.trunc(requestedCurrentPage)) : 1
        );
        const onPageChange = typeof settings.onPageChange === 'function' ? settings.onPageChange : function () {};

        if (totalPages <= 1) return null;

        const nav = document.createElement('nav');
        nav.className = 'pagination-controls';
        nav.setAttribute('aria-label', 'Pagination');

        function createArrowButton(direction, disabled) {
            const isPrevious = direction === 'previous';
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'pagination-controls__button pagination-controls__arrow';
            button.setAttribute('aria-label', isPrevious ? 'Previous page' : 'Next page');
            if (disabled) {
                button.disabled = true;
                button.setAttribute('aria-disabled', 'true');
                button.classList.add('pagination-controls__button--disabled');
            }

            const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('fill', 'none');
            icon.setAttribute('stroke', 'currentColor');
            icon.setAttribute('stroke-width', '1.75');
            icon.setAttribute('aria-hidden', 'true');
            icon.setAttribute('focusable', 'false');
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('stroke-linejoin', 'round');
            path.setAttribute('d', isPrevious ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6');
            icon.appendChild(path);
            button.appendChild(icon);

            if (!disabled) {
                button.addEventListener('click', function () {
                    onPageChange(currentPage + (isPrevious ? -1 : 1));
                });
            }
            return button;
        }

        nav.appendChild(createArrowButton('previous', currentPage === 1));
        const pageIndicator = document.createElement('span');
        pageIndicator.className = 'pagination-controls__button pagination-controls__page pagination-controls__button--active';
        pageIndicator.setAttribute('role', 'status');
        pageIndicator.setAttribute('aria-live', 'polite');
        pageIndicator.setAttribute('aria-current', 'page');
        pageIndicator.setAttribute('aria-label', 'Page ' + currentPage + ' of ' + totalPages);
        pageIndicator.textContent = String(currentPage);
        nav.appendChild(pageIndicator);
        nav.appendChild(createArrowButton('next', currentPage === totalPages));

        nav.addEventListener('keydown', function (event) {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
                return;
            }
            const focusedButton = event.target.closest && event.target.closest('button');
            const buttons = Array.from(nav.querySelectorAll('button:not(:disabled)'));
            const focusedIndex = buttons.indexOf(focusedButton);
            if (focusedIndex < 0) return;

            const targetIndex = event.key === 'Home'
                ? 0
                : (event.key === 'End'
                    ? buttons.length - 1
                    : Math.min(buttons.length - 1, Math.max(0, focusedIndex + (event.key === 'ArrowRight' ? 1 : -1))));
            event.preventDefault();
            buttons[targetIndex].focus();
        });

        return nav;
    }

    const MODULE_META = {
        dashboard: {
            section: 'Dashboard',
            page: 'Overview',
            searchPlaceholder: 'Search ticket ID, email, or keyword...',
            title: 'Dashboard | SynqWeb'
        },
        portfolio: {
            section: 'Portfolio',
            page: 'Verified Deliverables',
            searchPlaceholder: 'Search deliverables, owners, or ticket refs...',
            title: 'Portfolio | SynqWeb'
        },
        projects: {
            section: 'Projects',
            page: 'Active Initiatives',
            searchPlaceholder: 'Search project code, name, or client...',
            title: 'Projects | SynqWeb'
        },
        tickets: {
            section: 'Tickets',
            page: 'All Tickets',
            searchPlaceholder: 'Search ticket ID, subject, or requester...',
            title: 'Tickets | SynqWeb'
        },
        'triage-queue': {
            section: 'Triage Queue',
            page: 'Intake & Assignment',
            searchPlaceholder: 'Search unassigned tickets or categories...',
            title: 'Triage Queue | SynqWeb'
        },
        'dev-team': {
            section: 'Dev Team',
            page: 'Engineers & Capacity',
            searchPlaceholder: 'Search team member, specialty, or ticket...',
            title: 'Dev Team | SynqWeb'
        },
        'sla-analytics': {
            section: 'SLA & Analytics',
            page: 'Performance & Service Levels',
            searchPlaceholder: 'Search analytics, metrics, or SLAs...',
            title: 'SLA & Analytics | SynqWeb'
        },
        'audit-logs': {
            section: 'Audit Logs',
            page: 'System Activity & Security',
            searchPlaceholder: 'Search audit logs, actors, or tickets...',
            title: 'Audit Logs | SynqWeb'
        },
        settings: {
            section: 'Application Settings',
            page: 'User Accounts & System Config',
            searchPlaceholder: 'Search accounts, emails, or roles...',
            title: 'Application Settings | SynqWeb'
        }
    };

    function getActiveSession() {
        try {
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_err) {
            return null;
        }
    }

    function clearActiveSession() {
        try {
            window.sessionStorage.removeItem(SESSION_KEY);
        } catch (_err) {
            // Ignore storage errors gracefully
        }
    }

    function getAuthHeaders(extra) {
        const headers = Object.assign({ 'X-SynqWeb-Portal': 'leadtech' }, extra || {});
        const active = getActiveSession();
        if (active && active.token) {
            headers.Authorization = 'Bearer ' + active.token;
        }
        return headers;
    }

    function initDashboard() {
        const navButtons = Array.from(document.querySelectorAll('.nav-item[data-module]'));
        const moduleViews = Array.from(document.querySelectorAll('.module-view'));
        const breadcrumbSection = document.getElementById('breadcrumb-section');
        const breadcrumbPage = document.getElementById('breadcrumb-page');
        const searchInput = document.getElementById('global-search-input');
        const sidebar = document.getElementById('app-sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        const mobileMenuBtn = document.getElementById('mobile-menu-btn');
        const logoutBtn = document.getElementById('logout-btn');
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const contentPane = document.querySelector('.content');
        const filterViewBtn = document.getElementById('filter-view-btn');
        const notificationsBtn = document.getElementById('notifications-btn');
        const notificationsPopover = document.getElementById('notifications-popover');
        const notifyDot = document.getElementById('notify-dot');
        const firstQueueTab = document.querySelector('#view-dashboard .pill-tab[data-queue-filter]');

        // Each account type has its own portal; send Developers and End Users there
        const session = getActiveSession();
        if (session && session.role === 'dev') {
            window.location.replace('../dev/dev-dashboard.html');
            return;
        }
        if (session && session.role === 'enduser') {
            window.location.replace('../enduser/portal.html');
            return;
        }

        const ALL_LEAD_MODULES = Object.keys(MODULE_META);
        function resolveAllowedModules() {
            if (session && Array.isArray(session.allowedModules) && session.allowedModules.length > 0) {
                return session.allowedModules.filter(function (m) {
                    return Object.prototype.hasOwnProperty.call(MODULE_META, m);
                });
            }
            if (session) {
                const isAdmin = Boolean(
                    session.isMain ||
                    String(session.roleLabel || '').toLowerCase() === 'admin' ||
                    String(session.username || '').toLowerCase() === 'admin@gmail.com'
                );
                return isAdmin
                    ? ALL_LEAD_MODULES.slice()
                    : ALL_LEAD_MODULES.filter(function (m) { return m !== 'settings'; });
            }
            return ALL_LEAD_MODULES.slice();
        }

        const allowedModules = resolveAllowedModules();
        const allowedModulesSet = new Set(allowedModules.length ? allowedModules : ['dashboard']);
        const topbarRoleBadge = document.getElementById('topbar-role-badge');
        const topbarProfileBtn = document.getElementById('topbar-profile-btn');

        if (topbarProfileBtn) {
            topbarProfileBtn.addEventListener('click', function () {
                const targetModule = allowedModulesSet.has('settings') ? 'settings' : 'dashboard';
                activateModule(targetModule, true);
            });
        }

        navButtons.forEach(function (button) {
            const mod = button.dataset.module;
            const isAllowed = allowedModulesSet.has(mod);
            const listItem = button.closest('li');
            if (listItem) {
                listItem.hidden = !isAllowed;
            } else {
                button.hidden = !isAllowed;
            }
        });

        if (session && session.roleLabel && topbarRoleBadge) {
            topbarRoleBadge.textContent = session.roleLabel;
        }

        if (!navButtons.length || !moduleViews.length) {
            return;
        }

        function setSidebarOpen(isOpen) {
            if (!sidebar || !backdrop || !mobileMenuBtn) {
                return;
            }
            sidebar.classList.toggle('is-open', isOpen);
            backdrop.hidden = !isOpen;
            mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
        }

        function activateModule(moduleId, updateHash) {
            const candidate = Object.prototype.hasOwnProperty.call(MODULE_META, moduleId)
                ? moduleId
                : 'dashboard';
            const safeModuleId = allowedModulesSet.has(candidate)
                ? candidate
                : (allowedModules[0] || 'dashboard');
            const meta = MODULE_META[safeModuleId];

            navButtons.forEach(function (button) {
                const isActive = button.dataset.module === safeModuleId;
                button.classList.toggle('is-active', isActive);
                if (isActive) {
                    button.setAttribute('aria-current', 'page');
                } else {
                    button.removeAttribute('aria-current');
                }
            });

            moduleViews.forEach(function (section) {
                section.hidden = section.id !== 'view-' + safeModuleId;
            });

            if (breadcrumbSection) {
                breadcrumbSection.textContent = meta.section;
            }
            if (breadcrumbPage) {
                breadcrumbPage.textContent = meta.page;
            }
            if (searchInput) {
                searchInput.placeholder = meta.searchPlaceholder;
            }
            document.title = meta.title;

            if (updateHash && window.location.hash !== '#' + safeModuleId) {
                window.history.replaceState(null, '', '#' + safeModuleId);
            }

            if (contentPane) {
                contentPane.scrollTop = 0;
            }

            setSidebarOpen(false);
        }

        // Bind sidebar navigation clicks
        navButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                const targetModule = button.dataset.module;
                if (targetModule) {
                    activateModule(targetModule, true);
                }
            });
        });

        // Support browser hash navigation
        window.addEventListener('hashchange', function () {
            const hashModule = window.location.hash.replace(/^#/, '');
            activateModule(hashModule || 'dashboard', false);
        });

        // Mobile sidebar drawer controls
        if (mobileMenuBtn) {
            mobileMenuBtn.addEventListener('click', function () {
                const currentlyOpen = sidebar ? sidebar.classList.contains('is-open') : false;
                setSidebarOpen(!currentlyOpen);
            });
        }

        if (backdrop) {
            backdrop.addEventListener('click', function () {
                setSidebarOpen(false);
            });
        }

        document.addEventListener('keydown', function (event) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                if (searchInput) {
                    searchInput.focus();
                    searchInput.select();
                }
                return;
            }
            if (event.key === 'Escape') {
                setSidebarOpen(false);
                if (notificationsPopover && !notificationsPopover.hidden) {
                    notificationsPopover.hidden = true;
                    if (notificationsBtn) {
                        notificationsBtn.setAttribute('aria-expanded', 'false');
                    }
                }
                if (accountModal && !accountModal.hidden) {
                    closeAccountModal();
                }
                if (deleteUserModal && !deleteUserModal.hidden) {
                    closeDeleteUserModal();
                }
                if (portfolioModal && !portfolioModal.hidden) {
                    closePortfolioModal();
                }
                if (projectModal && !projectModal.hidden) {
                    closeProjectModal();
                }
                if (projectDetailModal && !projectDetailModal.hidden) {
                    closeProjectDetailModal();
                }
            }
        });

        async function performLogout() {
            if (window.SynqAudit && typeof window.SynqAudit.notifyLogout === 'function') {
                await window.SynqAudit.notifyLogout('manual');
            }
            clearActiveSession();
            window.location.href = '../login.html';
        }

        // Populate signed-in user name if session exists (still allows direct UI preview)
        if (session && session.displayName && sidebarUserName) {
            sidebarUserName.textContent = session.displayName;
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', performLogout);
        }

        if (filterViewBtn && firstQueueTab) {
            filterViewBtn.addEventListener('click', function () {
                activateModule('dashboard', true);
                firstQueueTab.focus();
            });
        }

        if (notificationsBtn && notificationsPopover) {
            notificationsBtn.addEventListener('click', function (event) {
                event.stopPropagation();
                const willOpen = notificationsPopover.hidden;
                notificationsPopover.hidden = !willOpen;
                notificationsBtn.setAttribute('aria-expanded', String(willOpen));
                if (willOpen && notifyDot) {
                    notifyDot.hidden = true;
                }
            });

            document.addEventListener('click', function (event) {
                if (!notificationsPopover.hidden && !notificationsPopover.contains(event.target) && event.target !== notificationsBtn) {
                    notificationsPopover.hidden = true;
                    notificationsBtn.setAttribute('aria-expanded', 'false');
                }
            });
        }

        // Activate initial module from URL hash or default to dashboard
        const settingsUsersBody = document.getElementById('settings-users-body');
        const settingsUserSearch = document.getElementById('settings-user-search');
        const settingsRoleFilter = document.getElementById('settings-role-filter');
        const settingsBanner = document.getElementById('settings-status-banner');
        const createAccountBtn = document.getElementById('create-account-btn');
        const appSettingsForm = document.getElementById('app-settings-form');
        const settingAppName = document.getElementById('setting-app-name');
        const settingSlaHours = document.getElementById('setting-sla-hours');
        const settingSessionTimeout = document.getElementById('setting-session-timeout');
        const settingStrongPasswords = document.getElementById('setting-strong-passwords');
        const settingMaintenanceMode = document.getElementById('setting-maintenance-mode');

        const accountModal = document.getElementById('account-modal');
        const accountModalTitle = document.getElementById('account-modal-title');
        const accountModalClose = document.getElementById('account-modal-close');
        const accountModalCancel = document.getElementById('account-modal-cancel');
        const accountForm = document.getElementById('account-form');
        const accountDisplayName = document.getElementById('account-display-name');
        const accountUsername = document.getElementById('account-username');
        const accountEmail = document.getElementById('account-email');
        const accountRole = document.getElementById('account-role');
        const accountRoleLabel = document.getElementById('account-role-label');
        const accountSpecialty = document.getElementById('account-specialty');
        const accountStatus = document.getElementById('account-status');
        const accountPassword = document.getElementById('account-password');
        const accountPasswordHint = document.getElementById('account-password-hint');
        const accountAllowedContainer = document.getElementById('account-allowed-modules');
        const accountFormError = document.getElementById('account-form-error');
        const accountSubmitBtn = document.getElementById('account-submit-btn');

        const deleteUserModal = document.getElementById('delete-user-modal');
        const deleteUserClose = document.getElementById('delete-user-close');
        const deleteUserCancel = document.getElementById('delete-user-cancel');
        const deleteUserConfirm = document.getElementById('delete-user-confirm');
        const deleteUserMessage = document.getElementById('delete-user-message');

        const ROLE_BADGES = {
            leadtech: 'badge badge--primary',
            dev: 'badge badge--primary-soft',
            enduser: 'badge badge--tertiary-soft'
        };
        const ROLE_TITLES = { leadtech: 'Lead Tech', dev: 'Developer', enduser: 'End User' };
        const accountSpecialtyField = document.getElementById('account-specialty-field');

        // Module checkboxes only apply to the Lead Tech portal; End Users have no specialty
        function syncAccountRoleFields() {
            const role = accountRole ? accountRole.value : 'dev';
            if (accountAllowedContainer) accountAllowedContainer.hidden = role !== 'leadtech';
            if (accountSpecialtyField) accountSpecialtyField.hidden = role === 'enduser';
        }

        if (accountRole) {
            accountRole.addEventListener('change', function () {
                const known = Object.keys(ROLE_TITLES).map(function (k) { return ROLE_TITLES[k]; });
                if (accountRoleLabel && (!accountRoleLabel.value.trim() || known.indexOf(accountRoleLabel.value.trim()) !== -1)) {
                    accountRoleLabel.value = ROLE_TITLES[accountRole.value] || '';
                }
                syncAccountRoleFields();
            });
        }

        let cachedUsers = [];
        let editingUserId = null;
        let pendingDeleteUser = null;
        let searchDebounceTimer = null;

        function showSettingsBanner(type, message) {
            if (!settingsBanner) return;
            settingsBanner.classList.remove('settings-banner--success', 'settings-banner--error');
            if (!message) {
                settingsBanner.hidden = true;
                settingsBanner.textContent = '';
                return;
            }
            settingsBanner.textContent = message;
            settingsBanner.classList.add(type === 'error' ? 'settings-banner--error' : 'settings-banner--success');
            settingsBanner.hidden = false;
        }

        function renderUsersTable(users) {
            if (!settingsUsersBody) return;
            settingsUsersBody.textContent = '';

            if (!users.length) {
                const emptyRow = document.createElement('tr');
                emptyRow.className = 'empty-state-row';
                const td = document.createElement('td');
                td.colSpan = 6;
                td.textContent = 'No user accounts match the current filter.';
                emptyRow.appendChild(td);
                settingsUsersBody.appendChild(emptyRow);
                return;
            }

            const fragment = document.createDocumentFragment();
            users.forEach(function (user) {
                const tr = document.createElement('tr');

                const userTd = document.createElement('td');
                const nameDiv = document.createElement('div');
                nameDiv.className = 'cell-primary';
                nameDiv.textContent = user.displayName || user.username;
                const usernameDiv = document.createElement('div');
                usernameDiv.className = 'cell-secondary cell-mono';
                usernameDiv.textContent = '@' + user.username;
                userTd.appendChild(nameDiv);
                userTd.appendChild(usernameDiv);

                const emailTd = document.createElement('td');
                emailTd.textContent = user.email || '-';

                const roleTd = document.createElement('td');
                const roleBadge = document.createElement('span');
                roleBadge.className = ROLE_BADGES[user.role] || 'badge badge--neutral-soft';
                roleBadge.textContent = user.roleLabel || user.role;
                roleTd.appendChild(roleBadge);

                const specTd = document.createElement('td');
                specTd.textContent = user.role === 'enduser' ? '\u2014' : (user.specialty || 'Fullstack');

                const statusTd = document.createElement('td');
                const statusBadge = document.createElement('span');
                statusBadge.className = user.status === 'active' ? 'badge badge--success-soft' : 'badge badge--danger-soft';
                statusBadge.textContent = user.status === 'active' ? 'Active' : 'Disabled';
                statusTd.appendChild(statusBadge);

                const actionTd = document.createElement('td');
                const btnGroup = document.createElement('div');
                btnGroup.className = 'btn-group';

                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'btn btn--outline btn--xs';
                editBtn.textContent = 'Edit';
                editBtn.addEventListener('click', function () {
                    openAccountModal(user);
                });
                btnGroup.appendChild(editBtn);

                if (!user.isMain) {
                    const toggleBtn = document.createElement('button');
                    toggleBtn.type = 'button';
                    toggleBtn.className = 'btn btn--outline btn--xs';
                    toggleBtn.textContent = user.status === 'active' ? 'Disable' : 'Enable';
                    toggleBtn.addEventListener('click', function () {
                        toggleUserStatus(user);
                    });
                    btnGroup.appendChild(toggleBtn);

                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.className = 'btn btn--outline btn--xs text-danger';
                    removeBtn.textContent = 'Remove';
                    removeBtn.addEventListener('click', function () {
                        openDeleteUserModal(user);
                    });
                    btnGroup.appendChild(removeBtn);
                }

                actionTd.appendChild(btnGroup);
                tr.appendChild(userTd);
                tr.appendChild(emailTd);
                tr.appendChild(roleTd);
                tr.appendChild(specTd);
                tr.appendChild(statusTd);
                tr.appendChild(actionTd);
                fragment.appendChild(tr);
            });

            settingsUsersBody.appendChild(fragment);
        }

        async function loadUsers() {
            if (!settingsUsersBody) return;
            const search = settingsUserSearch ? settingsUserSearch.value.trim() : '';
            const role = settingsRoleFilter ? settingsRoleFilter.value : 'all';
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (role && role !== 'all') params.set('role', role);

            try {
                const res = await fetch('/api/settings/users?' + params.toString());
                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Failed to load user accounts.');
                }
                cachedUsers = Array.isArray(data.users) ? data.users : [];
                renderUsersTable(cachedUsers);
            } catch (err) {
                showSettingsBanner('error', err.message || 'Unable to reach settings API.');
            }
        }

        async function loadAppSettings() {
            if (!appSettingsForm) return;
            try {
                const res = await fetch('/api/settings/app');
                const data = await res.json();
                if (!res.ok || !data.settings) return;
                const s = data.settings;
                if (settingAppName) settingAppName.value = s.appName || 'SynqWeb';
                if (settingSlaHours) settingSlaHours.value = String(s.defaultSlaHours || 4);
                if (settingSessionTimeout) settingSessionTimeout.value = String(s.sessionTimeoutMinutes || 60);
                if (settingStrongPasswords) settingStrongPasswords.checked = Boolean(s.requireStrongPasswords);
                if (settingMaintenanceMode) settingMaintenanceMode.checked = Boolean(s.maintenanceMode);
            } catch (_err) {
                // Ignore initial fetch errors in static preview
            }
        }

        function openAccountModal(user) {
            if (!accountModal) return;
            editingUserId = user ? user.id : null;
            if (accountFormError) {
                accountFormError.hidden = true;
                accountFormError.textContent = '';
            }
            if (accountModalTitle) {
                accountModalTitle.textContent = user ? 'Edit User Account' : 'Create User Account';
            }
            if (accountSubmitBtn) {
                accountSubmitBtn.textContent = user ? 'Save Changes' : 'Create Account';
            }
            if (accountPasswordHint) {
                accountPasswordHint.textContent = user ? '(leave blank to keep current)' : '(min 6 chars)';
            }

            if (accountDisplayName) accountDisplayName.value = user ? (user.displayName || '') : '';
            if (accountUsername) accountUsername.value = user ? (user.username || '') : '';
            if (accountEmail) accountEmail.value = user ? (user.email || '') : '';
            if (accountRole) accountRole.value = user ? (user.role || 'dev') : 'dev';
            if (accountRoleLabel) accountRoleLabel.value = user ? (user.roleLabel || '') : 'Developer';
            if (accountSpecialty) accountSpecialty.value = user ? (user.specialty || 'Fullstack') : 'Fullstack';
            if (accountStatus) {
                accountStatus.value = user ? (user.status || 'active') : 'active';
                accountStatus.disabled = Boolean(user && user.isMain);
            }
            if (accountPassword) accountPassword.value = '';
            if (accountAllowedContainer) {
                const defaultForRole = user && Array.isArray(user.allowedModules)
                    ? user.allowedModules
                    : ALL_LEAD_MODULES.filter(function (m) { return m !== 'settings'; });
                const permSet = new Set(defaultForRole);
                const checkboxes = accountAllowedContainer.querySelectorAll('input[name="allowedModules"]');
                checkboxes.forEach(function (cb) {
                    cb.checked = permSet.has(cb.value);
                });
            }

            syncAccountRoleFields();
            accountModal.hidden = false;
            if (accountDisplayName) accountDisplayName.focus();
        }

        function closeAccountModal() {
            if (accountModal) accountModal.hidden = true;
            editingUserId = null;
        }

        function openDeleteUserModal(user) {
            if (!deleteUserModal || !user) return;
            pendingDeleteUser = user;
            if (deleteUserMessage) {
                deleteUserMessage.textContent = 'Remove account "' + user.displayName + '" (@' + user.username + ')? This user will no longer be able to sign in.';
            }
            deleteUserModal.hidden = false;
            if (deleteUserConfirm) deleteUserConfirm.focus();
        }

        function closeDeleteUserModal() {
            if (deleteUserModal) deleteUserModal.hidden = true;
            pendingDeleteUser = null;
        }

        async function toggleUserStatus(user) {
            const nextStatus = user.status === 'active' ? 'disabled' : 'active';
            try {
                const res = await fetch('/api/settings/users/' + encodeURIComponent(user.id), {
                    method: 'PATCH',
                    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ status: nextStatus })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to update status.');
                showSettingsBanner('success', 'Account "' + user.username + '" is now ' + nextStatus + '.');
                loadUsers();
            } catch (err) {
                showSettingsBanner('error', err.message);
            }
        }

        if (createAccountBtn) {
            createAccountBtn.addEventListener('click', function () {
                openAccountModal(null);
            });
        }
        if (accountModalClose) accountModalClose.addEventListener('click', closeAccountModal);
        if (accountModalCancel) accountModalCancel.addEventListener('click', closeAccountModal);
        if (accountModal) {
            accountModal.addEventListener('click', function (event) {
                if (event.target === accountModal) closeAccountModal();
            });
        }

        if (accountForm) {
            accountForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (accountFormError) {
                    accountFormError.hidden = true;
                    accountFormError.textContent = '';
                }

                const payload = {
                    displayName: accountDisplayName ? accountDisplayName.value.trim() : '',
                    username: accountUsername ? accountUsername.value.trim() : '',
                    email: accountEmail ? accountEmail.value.trim() : '',
                    role: accountRole ? accountRole.value : 'dev',
                    roleLabel: accountRoleLabel ? accountRoleLabel.value.trim() : 'Developer',
                    specialty: accountSpecialty ? accountSpecialty.value : 'Fullstack',
                    status: accountStatus ? accountStatus.value : 'active'
                };
                if (accountAllowedContainer && payload.role === 'leadtech') {
                    const selectedModules = [];
                    accountAllowedContainer.querySelectorAll('input[name="allowedModules"]:checked').forEach(function (cb) {
                        selectedModules.push(cb.value);
                    });
                    if (selectedModules.length > 0) {
                        payload.allowedModules = selectedModules;
                    }
                }
                const pwd = accountPassword ? accountPassword.value : '';
                if (pwd || !editingUserId) {
                    payload.password = pwd;
                }

                try {
                    const url = editingUserId
                        ? '/api/settings/users/' + encodeURIComponent(editingUserId)
                        : '/api/settings/users';
                    const method = editingUserId ? 'PATCH' : 'POST';
                    const res = await fetch(url, {
                        method: method,
                        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json();
                    if (!res.ok) {
                        throw new Error(data.error || 'Failed to save account.');
                    }
                    const wasEditing = Boolean(editingUserId);
                    closeAccountModal();
                    showSettingsBanner('success', wasEditing ? 'User account updated.' : 'New user account created.');
                    loadUsers();
                } catch (err) {
                    if (accountFormError) {
                        accountFormError.textContent = err.message;
                        accountFormError.hidden = false;
                    }
                }
            });
        }

        if (deleteUserClose) deleteUserClose.addEventListener('click', closeDeleteUserModal);
        if (deleteUserCancel) deleteUserCancel.addEventListener('click', closeDeleteUserModal);
        if (deleteUserModal) {
            deleteUserModal.addEventListener('click', function (event) {
                if (event.target === deleteUserModal) closeDeleteUserModal();
            });
        }
        if (deleteUserConfirm) {
            deleteUserConfirm.addEventListener('click', async function () {
                if (!pendingDeleteUser) return;
                try {
                    const res = await fetch('/api/settings/users/' + encodeURIComponent(pendingDeleteUser.id), {
                        method: 'DELETE',
                        headers: getAuthHeaders()
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Failed to remove account.');
                    const removedName = pendingDeleteUser.username;
                    closeDeleteUserModal();
                    showSettingsBanner('success', 'Removed account "@' + removedName + '".');
                    loadUsers();
                } catch (err) {
                    closeDeleteUserModal();
                    showSettingsBanner('error', err.message);
                }
            });
        }

        if (settingsUserSearch) {
            settingsUserSearch.addEventListener('input', function () {
                window.clearTimeout(searchDebounceTimer);
                searchDebounceTimer = window.setTimeout(loadUsers, 250);
            });
        }
        if (settingsRoleFilter) {
            settingsRoleFilter.addEventListener('change', loadUsers);
        }

        if (appSettingsForm) {
            appSettingsForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                try {
                    const res = await fetch('/api/settings/app', {
                        method: 'PUT',
                        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({
                            appName: settingAppName ? settingAppName.value.trim() : 'SynqWeb',
                            defaultSlaHours: settingSlaHours ? Number(settingSlaHours.value) : 4,
                            sessionTimeoutMinutes: settingSessionTimeout ? Number(settingSessionTimeout.value) : 60,
                            requireStrongPasswords: settingStrongPasswords ? settingStrongPasswords.checked : false,
                            maintenanceMode: settingMaintenanceMode ? settingMaintenanceMode.checked : false
                        })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Failed to save configuration.');
                    showSettingsBanner('success', 'Application configuration saved.');
                } catch (err) {
                    showSettingsBanner('error', err.message);
                }
            });
        }

        loadUsers();
        loadAppSettings();
        // Approving a specialty change request (dev-team.js) updates a user's specialty
        document.addEventListener('synqweb:users-changed', loadUsers);

        // =====================================================================
        // Portfolio & Projects Modules
        // =====================================================================
        const portfolioGrid = document.getElementById('portfolio-grid');
        const portfolioSearch = document.getElementById('portfolio-search');
        const portfolioCategoryFilter = document.getElementById('portfolio-category-filter');
        const addPortfolioBtn = document.getElementById('add-portfolio-btn');
        const portfolioModal = document.getElementById('portfolio-modal');
        const portfolioModalClose = document.getElementById('portfolio-modal-close');
        const portfolioModalCancel = document.getElementById('portfolio-modal-cancel');
        const portfolioForm = document.getElementById('portfolio-form');
        const portfolioTitleInput = document.getElementById('portfolio-title-input');
        const portfolioCategoryInput = document.getElementById('portfolio-category-input');
        const portfolioOwnerInput = document.getElementById('portfolio-owner-input');
        const portfolioTicketInput = document.getElementById('portfolio-ticket-input');
        const portfolioImpactInput = document.getElementById('portfolio-impact-input');
        const portfolioFormError = document.getElementById('portfolio-form-error');

        const projectsTableBody = document.getElementById('projects-table-body');
        const projectsSearch = document.getElementById('projects-search');
        const projectsStatusFilter = document.getElementById('projects-status-filter');
        const addProjectBtn = document.getElementById('add-project-btn');
        const projectModal = document.getElementById('project-modal');
        const projectModalClose = document.getElementById('project-modal-close');
        const projectModalCancel = document.getElementById('project-modal-cancel');
        const projectForm = document.getElementById('project-form');
        const projectNameInput = document.getElementById('project-name-input');
        const projectClientInput = document.getElementById('project-client-input');
        const projectUrlInput = document.getElementById('project-url-input');
        const projectLeadInput = document.getElementById('project-lead-input');
        const projectPriorityInput = document.getElementById('project-priority-input');
        const projectProgressInput = document.getElementById('project-progress-input');
        const projectDueInput = document.getElementById('project-due-input');
        const projectLogoInput = document.getElementById('project-logo-input');
        const projectFormError = document.getElementById('project-form-error');
        const projectsPaginationContainer = document.getElementById('projects-pagination-container');
        const projectDetailModal = document.getElementById('project-detail-modal');
        const projectDetailClose = document.getElementById('project-detail-close');
        const projectDetailTitle = document.getElementById('project-detail-title');
        const projectDetailLogo = document.getElementById('project-detail-logo');
        const projectDetailLogoEmpty = document.getElementById('project-detail-logo-empty');
        const projectDetailCode = document.getElementById('project-detail-code');
        const projectDetailClient = document.getElementById('project-detail-client');
        const projectDetailLead = document.getElementById('project-detail-lead');
        const projectDetailPriority = document.getElementById('project-detail-priority');
        const projectDetailStatus = document.getElementById('project-detail-status');
        const projectDetailProgress = document.getElementById('project-detail-progress');
        const projectDetailDue = document.getElementById('project-detail-due');
        const projectDetailUrl = document.getElementById('project-detail-url');
        const projectDetailUrlError = document.getElementById('project-detail-url-error');
        const projectDetailUrlStatus = document.getElementById('project-detail-url-status');
        const projectDetailCopy = document.getElementById('project-detail-copy');
        const projectDetailOpenTab = document.getElementById('project-detail-open-tab');
        const projectDetailSave = document.getElementById('project-detail-save');
        let activeProjectId = '';
        let activeProjectOriginalUrl = '';
        let autoOpenedProjectFromUrl = false;

        let portfolioDebounceTimer = null;
        let projectsDebounceTimer = null;
        let projectsCurrentPage = 1;
        const PROJECTS_PAGE_SIZE = 10;

        function renderPortfolio(items) {
            if (!portfolioGrid) return;
            portfolioGrid.textContent = '';

            if (!items.length) {
                const emptyMsg = document.createElement('p');
                emptyMsg.className = 'cell-secondary';
                emptyMsg.textContent = 'No portfolio deliverables match the current filter.';
                portfolioGrid.appendChild(emptyMsg);
                return;
            }

            const fragment = document.createDocumentFragment();
            items.forEach(function (item) {
                const card = document.createElement('article');
                card.className = 'portfolio-card';

                const body = document.createElement('div');
                const top = document.createElement('div');
                top.className = 'portfolio-card__top';

                const catBadge = document.createElement('span');
                catBadge.className = 'badge badge--primary';
                catBadge.textContent = item.category || 'Fullstack';

                const statusBadge = document.createElement('span');
                statusBadge.className = item.status === 'featured' ? 'badge badge--success-soft' : 'badge badge--info-soft';
                statusBadge.textContent = item.status === 'featured' ? 'Featured' : 'Verified';

                top.appendChild(catBadge);
                top.appendChild(statusBadge);

                const title = document.createElement('h3');
                title.className = 'portfolio-card__title';
                title.textContent = item.title;

                const impact = document.createElement('p');
                impact.className = 'portfolio-card__impact';
                impact.textContent = item.impactSummary || '';

                body.appendChild(top);
                body.appendChild(title);
                body.appendChild(impact);

                const footer = document.createElement('div');
                footer.className = 'portfolio-card__footer';

                const meta = document.createElement('span');
                meta.textContent = item.ownerName + (item.ticketRef ? ' • ' + item.ticketRef : '');

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'btn btn--outline btn--xs text-danger';
                removeBtn.textContent = 'Remove';
                removeBtn.addEventListener('click', function () {
                    deletePortfolio(item.id);
                });

                footer.appendChild(meta);
                footer.appendChild(removeBtn);

                card.appendChild(body);
                card.appendChild(footer);
                fragment.appendChild(card);
            });

            portfolioGrid.appendChild(fragment);
        }

        async function loadPortfolio() {
            if (!portfolioGrid) return;
            const search = portfolioSearch ? portfolioSearch.value.trim() : '';
            const category = portfolioCategoryFilter ? portfolioCategoryFilter.value : 'all';
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (category && category !== 'all') params.set('category', category);

            try {
                const res = await fetch('/api/workspace/portfolio?' + params.toString());
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to load portfolio.');
                renderPortfolio(Array.isArray(data.portfolio) ? data.portfolio : []);
            } catch (_err) {
                portfolioGrid.textContent = 'Unable to load portfolio items.';
            }
        }

        async function deletePortfolio(id) {
            try {
                const res = await fetch('/api/workspace/portfolio/' + encodeURIComponent(id), {
                    method: 'DELETE',
                    headers: getAuthHeaders()
                });
                if (res.ok) loadPortfolio();
            } catch (_err) {
                // Ignore transient errors
            }
        }

        function openPortfolioModal() {
            if (!portfolioModal) return;
            if (portfolioFormError) {
                portfolioFormError.hidden = true;
                portfolioFormError.textContent = '';
            }
            if (portfolioForm) portfolioForm.reset();
            portfolioModal.hidden = false;
            if (portfolioTitleInput) portfolioTitleInput.focus();
        }

        function closePortfolioModal() {
            if (portfolioModal) portfolioModal.hidden = true;
        }

        function isSafeLogoSrc(value) {
            if (!value || typeof value !== 'string') return false;
            if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return true;
            if (value.startsWith('/assets/')) return true;
            try {
                const parsed = new URL(value);
                return parsed.protocol === 'http:' || parsed.protocol === 'https:';
            } catch (_err) {
                return false;
            }
        }

        function normalizeProjectLink(value) {
            const text = String(value || '').trim();
            if (!text) return '';
            try {
                const parsed = new URL(text);
                return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
            } catch (_err) {
                return '';
            }
        }

        function isGeneratedProjectLink(value) {
            return typeof value === 'string' && /^\/synqweb\/dashboard\.html\?project=.+#projects$/.test(value);
        }

        function readProjectLogoFile(file) {
            return new Promise(function (resolve, reject) {
                if (!file) {
                    resolve('');
                    return;
                }
                const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
                if (!allowedTypes.includes(file.type)) {
                    reject(new Error('Project logo must be a PNG, JPEG, or WebP image.'));
                    return;
                }
                if (file.size > 500 * 1024) {
                    reject(new Error('Project logo must be 500 KB or smaller.'));
                    return;
                }
                const reader = new FileReader();
                reader.onload = function () {
                    resolve(typeof reader.result === 'string' ? reader.result : '');
                };
                reader.onerror = function () {
                    reject(new Error('Failed to read the selected logo file.'));
                };
                reader.readAsDataURL(file);
            });
        }

        function renderProjects(projects) {
            if (!projectsTableBody) return;
            projectsTableBody.textContent = '';

            if (!projects.length) {
                const emptyRow = document.createElement('tr');
                emptyRow.className = 'empty-state-row';
                const td = document.createElement('td');
                td.colSpan = 10;
                td.textContent = 'No projects match the current filter.';
                emptyRow.appendChild(td);
                projectsTableBody.appendChild(emptyRow);
                return;
            }

            const fragment = document.createDocumentFragment();
            projects.forEach(function (project) {
                const tr = document.createElement('tr');

                const codeTd = document.createElement('td');
                codeTd.className = 'cell-mono';
                codeTd.textContent = project.projectCode;

                const logoTd = document.createElement('td');
                if (isSafeLogoSrc(project.logoUrl)) {
                    const logoImg = document.createElement('img');
                    logoImg.src = project.logoUrl;
                    logoImg.alt = (project.name || 'Project') + ' logo';
                    logoImg.className = 'project-logo-thumb';
                    logoImg.width = 28;
                    logoImg.height = 28;
                    logoTd.appendChild(logoImg);
                } else {
                    logoTd.className = 'text-muted';
                    logoTd.textContent = '-';
                }

                const nameTd = document.createElement('td');
                const nameDiv = document.createElement('div');
                nameDiv.className = 'cell-primary';
                nameDiv.textContent = project.name;
                const clientDiv = document.createElement('div');
                clientDiv.className = 'cell-secondary';
                clientDiv.textContent = project.clientName;
                nameTd.appendChild(nameDiv);
                nameTd.appendChild(clientDiv);

                const leadTd = document.createElement('td');
                leadTd.textContent = project.leadName;

                const prioTd = document.createElement('td');
                const prioBadge = document.createElement('span');
                prioBadge.className = project.priority === 'critical'
                    ? 'badge badge--danger-soft'
                    : (project.priority === 'high' ? 'badge badge--orange-soft' : 'badge badge--warning-soft');
                prioBadge.textContent = project.priority.charAt(0).toUpperCase() + project.priority.slice(1);
                prioTd.appendChild(prioBadge);

                const progTd = document.createElement('td');
                const progWrap = document.createElement('div');
                progWrap.className = 'progress-inline';
                const track = document.createElement('div');
                track.className = 'progress-track';
                const fill = document.createElement('span');
                fill.className = 'progress-fill ' + (project.progressPct >= 80 ? 'progress-fill--success' : 'progress-fill--warning');
                fill.style.width = String(project.progressPct || 0) + '%';
                track.appendChild(fill);
                const pctLabel = document.createElement('span');
                pctLabel.className = 'cell-secondary';
                pctLabel.textContent = String(project.progressPct || 0) + '%';
                progWrap.appendChild(track);
                progWrap.appendChild(pctLabel);
                progTd.appendChild(progWrap);

                const statusTd = document.createElement('td');
                const statusBadge = document.createElement('span');
                statusBadge.className = project.status === 'completed'
                    ? 'badge badge--success-soft'
                    : (project.status === 'in_review' ? 'badge badge--info-soft' : 'badge badge--primary');
                statusBadge.textContent = project.status.replace('_', ' ');
                statusTd.appendChild(statusBadge);

                const dueTd = document.createElement('td');
                dueTd.className = 'cell-nowrap text-muted';
                dueTd.textContent = project.dueDate || '-';

                const urlTd = document.createElement('td');
                urlTd.className = 'cell-nowrap';
                let safeProjectUrl = '';
                if (project.projectUrl && !isGeneratedProjectLink(project.projectUrl)) {
                    try {
                        const parsedUrl = new URL(project.projectUrl, window.location.origin);
                        if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
                            safeProjectUrl = parsedUrl.href;
                        }
                    } catch (_err) {
                        safeProjectUrl = '';
                    }
                }
                const openBtn = document.createElement('button');
                openBtn.type = 'button';
                openBtn.className = 'btn btn--outline btn--xs';
                openBtn.textContent = safeProjectUrl ? 'Open' : 'Add URL';
                openBtn.setAttribute('aria-label', (safeProjectUrl ? 'View link for ' : 'Add link for ') + project.name);
                openBtn.addEventListener('click', function () {
                    openProjectView(project, safeProjectUrl);
                });
                urlTd.appendChild(openBtn);

                const actionTd = document.createElement('td');
                const btnGroup = document.createElement('div');
                btnGroup.className = 'btn-group';

                if (project.status !== 'completed') {
                    const completeBtn = document.createElement('button');
                    completeBtn.type = 'button';
                    completeBtn.className = 'btn btn--outline btn--xs';
                    completeBtn.textContent = 'Complete';
                    completeBtn.addEventListener('click', function () {
                        markProjectComplete(project.id);
                    });
                    btnGroup.appendChild(completeBtn);
                }

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'btn btn--outline btn--xs text-danger';
                removeBtn.textContent = 'Remove';
                removeBtn.addEventListener('click', function () {
                    deleteProject(project.id);
                });
                btnGroup.appendChild(removeBtn);

                actionTd.appendChild(btnGroup);
                tr.appendChild(codeTd);
                tr.appendChild(logoTd);
                tr.appendChild(nameTd);
                tr.appendChild(leadTd);
                tr.appendChild(prioTd);
                tr.appendChild(progTd);
                tr.appendChild(statusTd);
                tr.appendChild(dueTd);
                tr.appendChild(urlTd);
                tr.appendChild(actionTd);
                fragment.appendChild(tr);
            });

            projectsTableBody.appendChild(fragment);
        }

        async function loadProjects(page) {
            if (!projectsTableBody) return;
            const requestedPage = Math.max(
                1,
                Math.trunc(Number(page) || projectsCurrentPage)
            );
            const search = projectsSearch ? projectsSearch.value.trim() : '';
            const status = projectsStatusFilter ? projectsStatusFilter.value : 'all';
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (status && status !== 'all') params.set('status', status);
            params.set('page', String(requestedPage));
            params.set('limit', String(PROJECTS_PAGE_SIZE));

            try {
                const res = await fetch('/api/workspace/projects?' + params.toString());
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to load projects.');
                const pagination = data.pagination || {};
                const totalPages = Math.max(1, Math.trunc(Number(pagination.totalPages) || 1));
                const responsePage = Math.max(1, Math.trunc(Number(pagination.page) || requestedPage));
                if (responsePage > totalPages) {
                    return loadProjects(totalPages);
                }
                projectsCurrentPage = responsePage;
                const loadedProjects = Array.isArray(data.projects) ? data.projects : [];
                renderProjects(loadedProjects);
                if (projectsPaginationContainer) {
                    projectsPaginationContainer.textContent = '';
                    const pager = createPagination({
                        currentPage: responsePage,
                        totalPages: totalPages,
                        onPageChange: loadProjects
                    });
                    if (pager) projectsPaginationContainer.appendChild(pager);
                }
                if (!autoOpenedProjectFromUrl) {
                    const requestedCode = new URLSearchParams(window.location.search).get('project');
                    if (requestedCode) {
                        autoOpenedProjectFromUrl = true;
                        const match = loadedProjects.find(function (p) {
                            return p.projectCode && p.projectCode.toLowerCase() === requestedCode.trim().toLowerCase();
                        });
                        if (match) {
                            openProjectView(match);
                        }
                    }
                }
            } catch (err) {
                console.error('[Projects] Failed to load project directory:', err);
                projectsTableBody.textContent = '';
                const row = document.createElement('tr');
                row.className = 'empty-state-row';
                const cell = document.createElement('td');
                cell.colSpan = 10;
                cell.textContent = 'Unable to load projects. Please try again.';
                row.appendChild(cell);
                projectsTableBody.appendChild(row);
                if (projectsPaginationContainer) projectsPaginationContainer.textContent = '';
            }
        }

        async function markProjectComplete(id) {
            try {
                const res = await fetch('/api/workspace/projects/' + encodeURIComponent(id), {
                    method: 'PATCH',
                    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ status: 'completed', progressPct: 100 })
                });
                if (res.ok) loadProjects();
            } catch (_err) {
                // Ignore transient errors
            }
        }

        async function deleteProject(id) {
            try {
                const res = await fetch('/api/workspace/projects/' + encodeURIComponent(id), {
                    method: 'DELETE',
                    headers: getAuthHeaders()
                });
                if (res.ok) loadProjects();
            } catch (_err) {
                // Ignore transient errors
            }
        }

        function openProjectModal() {
            if (!projectModal) return;
            if (projectFormError) {
                projectFormError.hidden = true;
                projectFormError.textContent = '';
            }
            if (projectForm) projectForm.reset();
            if (projectUrlInput) projectUrlInput.removeAttribute('aria-invalid');
            projectModal.hidden = false;
            if (projectNameInput) projectNameInput.focus();
        }

        function closeProjectModal() {
            if (projectModal) projectModal.hidden = true;
        }

        function setProjectDetailUrlError(message) {
            if (projectDetailUrlError) {
                projectDetailUrlError.textContent = message;
                projectDetailUrlError.hidden = !message;
            }
            if (projectDetailUrl) {
                if (message) projectDetailUrl.setAttribute('aria-invalid', 'true');
                else projectDetailUrl.removeAttribute('aria-invalid');
            }
        }

        function refreshProjectLinkControls() {
            const rawProjectUrl = projectDetailUrl ? projectDetailUrl.value.trim() : '';
            const projectUrl = normalizeProjectLink(rawProjectUrl);
            if (projectDetailOpenTab) {
                if (projectUrl) {
                    projectDetailOpenTab.href = projectUrl;
                    projectDetailOpenTab.hidden = false;
                } else {
                    projectDetailOpenTab.removeAttribute('href');
                    projectDetailOpenTab.hidden = true;
                }
            }
            if (projectDetailCopy) projectDetailCopy.disabled = !projectUrl;
            if (projectDetailSave) {
                const hasChanged = projectUrl
                    ? projectUrl !== activeProjectOriginalUrl
                    : rawProjectUrl !== activeProjectOriginalUrl;
                projectDetailSave.disabled = !activeProjectId || !hasChanged;
            }
        }

        async function saveProjectLink() {
            if (!activeProjectId || !projectDetailUrl) return;
            const projectUrl = normalizeProjectLink(projectDetailUrl.value);
            if (!projectUrl) {
                setProjectDetailUrlError('Enter a valid URL beginning with http:// or https://.');
                projectDetailUrl.focus();
                refreshProjectLinkControls();
                return;
            }

            setProjectDetailUrlError('');
            if (projectDetailUrlStatus) projectDetailUrlStatus.textContent = '';
            if (projectDetailSave) {
                projectDetailSave.disabled = true;
                projectDetailSave.textContent = 'Saving...';
            }

            try {
                const response = await fetch('/api/workspace/projects/' + encodeURIComponent(activeProjectId), {
                    method: 'PATCH',
                    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ projectUrl: projectUrl })
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Failed to save the project URL.');

                activeProjectOriginalUrl = data.project.projectUrl;
                projectDetailUrl.value = activeProjectOriginalUrl;
                if (projectDetailUrlStatus) projectDetailUrlStatus.textContent = 'Project URL saved.';
                loadProjects(projectsCurrentPage);
            } catch (err) {
                setProjectDetailUrlError(err.message || 'Failed to save the project URL.');
            } finally {
                if (projectDetailSave) projectDetailSave.textContent = 'Save';
                refreshProjectLinkControls();
            }
        }

        function openProjectView(project, resolvedUrl) {
            if (!projectDetailModal || !project) return;
            activeProjectId = project.id || '';
            if (projectDetailTitle) projectDetailTitle.textContent = project.name || 'Project Details';
            if (projectDetailCode) projectDetailCode.textContent = project.projectCode || '-';
            if (projectDetailClient) projectDetailClient.textContent = project.clientName || '-';
            if (projectDetailLead) projectDetailLead.textContent = project.leadName || '-';
            if (projectDetailPriority) {
                const prio = project.priority || 'medium';
                projectDetailPriority.textContent = prio.charAt(0).toUpperCase() + prio.slice(1);
            }
            if (projectDetailStatus) {
                projectDetailStatus.textContent = (project.status || 'active').replace('_', ' ');
            }
            if (projectDetailProgress) {
                projectDetailProgress.textContent = String(project.progressPct || 0) + '%';
            }
            if (projectDetailDue) projectDetailDue.textContent = project.dueDate || '-';

            if (projectDetailLogo && projectDetailLogoEmpty) {
                if (isSafeLogoSrc(project.logoUrl)) {
                    projectDetailLogo.src = project.logoUrl;
                    projectDetailLogo.alt = (project.name || 'Project') + ' logo';
                    projectDetailLogo.hidden = false;
                    projectDetailLogoEmpty.hidden = true;
                } else {
                    projectDetailLogo.removeAttribute('src');
                    projectDetailLogo.hidden = true;
                    projectDetailLogoEmpty.hidden = false;
                }
            }

            let targetUrl = isGeneratedProjectLink(project.projectUrl) ? '' : (resolvedUrl || '');
            if (!targetUrl && project.projectUrl && !isGeneratedProjectLink(project.projectUrl)) {
                try {
                    const parsed = new URL(project.projectUrl, window.location.origin);
                    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                        targetUrl = parsed.href;
                    }
                } catch (_err) {
                    targetUrl = '';
                }
            }
            activeProjectOriginalUrl = targetUrl;
            if (projectDetailUrl) {
                projectDetailUrl.value = targetUrl;
                projectDetailUrl.removeAttribute('aria-invalid');
            }
            setProjectDetailUrlError('');
            if (projectDetailUrlStatus) projectDetailUrlStatus.textContent = '';
            if (projectDetailCopy) {
                projectDetailCopy.setAttribute('aria-label', 'Copy project URL');
                projectDetailCopy.title = 'Copy project URL';
            }
            refreshProjectLinkControls();

            projectDetailModal.hidden = false;
            if (projectDetailClose) projectDetailClose.focus();
        }

        function closeProjectDetailModal() {
            if (projectDetailModal) projectDetailModal.hidden = true;
            activeProjectId = '';
            activeProjectOriginalUrl = '';
        }

        if (projectDetailClose) projectDetailClose.addEventListener('click', closeProjectDetailModal);
        if (projectDetailSave) projectDetailSave.addEventListener('click', saveProjectLink);
        if (projectDetailUrl) {
            projectDetailUrl.addEventListener('input', function () {
                setProjectDetailUrlError('');
                if (projectDetailUrlStatus) projectDetailUrlStatus.textContent = '';
                refreshProjectLinkControls();
            });
        }
        if (projectDetailModal) {
            projectDetailModal.addEventListener('click', function (event) {
                if (event.target === projectDetailModal) closeProjectDetailModal();
            });
        }
        if (projectDetailCopy && projectDetailUrl) {
            projectDetailCopy.addEventListener('click', async function () {
                const projectUrl = normalizeProjectLink(projectDetailUrl.value);
                if (!projectUrl) return;
                try {
                    await navigator.clipboard.writeText(projectUrl);
                    projectDetailCopy.setAttribute('aria-label', 'Project URL copied');
                    projectDetailCopy.title = 'Project URL copied';
                    window.setTimeout(function () {
                        projectDetailCopy.setAttribute('aria-label', 'Copy project URL');
                        projectDetailCopy.title = 'Copy project URL';
                    }, 1500);
                } catch (_err) {
                    projectDetailUrl.select();
                }
            });
        }

        if (addPortfolioBtn) addPortfolioBtn.addEventListener('click', openPortfolioModal);
        if (portfolioModalClose) portfolioModalClose.addEventListener('click', closePortfolioModal);
        if (portfolioModalCancel) portfolioModalCancel.addEventListener('click', closePortfolioModal);
        if (portfolioModal) {
            portfolioModal.addEventListener('click', function (event) {
                if (event.target === portfolioModal) closePortfolioModal();
            });
        }
        if (portfolioForm) {
            portfolioForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (portfolioFormError) {
                    portfolioFormError.hidden = true;
                    portfolioFormError.textContent = '';
                }
                try {
                    const res = await fetch('/api/workspace/portfolio', {
                        method: 'POST',
                        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({
                            title: portfolioTitleInput ? portfolioTitleInput.value.trim() : '',
                            category: portfolioCategoryInput ? portfolioCategoryInput.value : 'Backend',
                            ownerName: portfolioOwnerInput ? portfolioOwnerInput.value.trim() : '',
                            ticketRef: portfolioTicketInput ? portfolioTicketInput.value.trim() : '',
                            impactSummary: portfolioImpactInput ? portfolioImpactInput.value.trim() : ''
                        })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Failed to add deliverable.');
                    closePortfolioModal();
                    loadPortfolio();
                } catch (err) {
                    if (portfolioFormError) {
                        portfolioFormError.textContent = err.message;
                        portfolioFormError.hidden = false;
                    }
                }
            });
        }
        if (portfolioSearch) {
            portfolioSearch.addEventListener('input', function () {
                window.clearTimeout(portfolioDebounceTimer);
                portfolioDebounceTimer = window.setTimeout(loadPortfolio, 250);
            });
        }
        if (portfolioCategoryFilter) {
            portfolioCategoryFilter.addEventListener('change', loadPortfolio);
        }

        if (addProjectBtn) addProjectBtn.addEventListener('click', openProjectModal);
        if (projectModalClose) projectModalClose.addEventListener('click', closeProjectModal);
        if (projectModalCancel) projectModalCancel.addEventListener('click', closeProjectModal);
        if (projectModal) {
            projectModal.addEventListener('click', function (event) {
                if (event.target === projectModal) closeProjectModal();
            });
        }
        if (projectUrlInput) {
            projectUrlInput.addEventListener('input', function () {
                if (!normalizeProjectLink(projectUrlInput.value)) return;
                projectUrlInput.removeAttribute('aria-invalid');
                if (projectFormError && projectFormError.textContent.toLowerCase().includes('url')) {
                    projectFormError.textContent = '';
                    projectFormError.hidden = true;
                }
            });
        }
        if (projectForm) {
            projectForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (projectFormError) {
                    projectFormError.hidden = true;
                    projectFormError.textContent = '';
                }
                const enteredProjectUrl = normalizeProjectLink(projectUrlInput ? projectUrlInput.value : '');
                if (!enteredProjectUrl) {
                    if (projectUrlInput) {
                        projectUrlInput.setAttribute('aria-invalid', 'true');
                        projectUrlInput.focus();
                    }
                    if (projectFormError) {
                        projectFormError.textContent = 'Enter a valid project URL beginning with http:// or https://.';
                        projectFormError.hidden = false;
                    }
                    return;
                }
                if (projectUrlInput) projectUrlInput.removeAttribute('aria-invalid');
                try {
                    const selectedLogoFile = projectLogoInput && projectLogoInput.files ? projectLogoInput.files[0] : null;
                    const logoUrl = await readProjectLogoFile(selectedLogoFile);
                    const res = await fetch('/api/workspace/projects', {
                        method: 'POST',
                        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({
                            name: projectNameInput ? projectNameInput.value.trim() : '',
                            clientName: projectClientInput ? projectClientInput.value.trim() : '',
                            projectUrl: enteredProjectUrl,
                            leadName: projectLeadInput ? projectLeadInput.value.trim() : '',
                            priority: projectPriorityInput ? projectPriorityInput.value : 'medium',
                            progressPct: projectProgressInput ? Number(projectProgressInput.value) : 0,
                            dueDate: projectDueInput ? projectDueInput.value : '',
                            logoUrl: logoUrl
                        })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Failed to create project.');
                    closeProjectModal();
                    loadProjects(1);
                } catch (err) {
                    if (projectFormError) {
                        projectFormError.textContent = err.message;
                        projectFormError.hidden = false;
                    }
                }
            });
        }
        if (projectsSearch) {
            projectsSearch.addEventListener('input', function () {
                window.clearTimeout(projectsDebounceTimer);
                projectsDebounceTimer = window.setTimeout(function () {
                    loadProjects(1);
                }, 250);
            });
        }
        if (projectsStatusFilter) {
            projectsStatusFilter.addEventListener('change', function () {
                loadProjects(1);
            });
        }

        loadPortfolio();
        const initialProjectQuery = new URLSearchParams(window.location.search).get('project');
        if (initialProjectQuery && projectsSearch) {
            projectsSearch.value = initialProjectQuery;
        }
        loadProjects();

        const initialModule = window.location.hash.replace(/^#/, '') || 'dashboard';
        activateModule(initialModule, false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
        initDashboard();
    }
})();
