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
        const onPageChange = typeof settings.onPageChange === 'function' ? settings.onPageChange : function () { };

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

    // Staff portal roles: the Super Admin (Lead Tech) and the Admin
    const STAFF_ROLES = ['leadtech', 'admin'];
    const ROLE_TITLES = { leadtech: 'Super Admin', admin: 'Admin', dev: 'Developer', enduser: 'End User' };
    // Same as ROLE_DEFAULT_MODULES on the server; used when the session has none.
    // The Super Admin has every module: the Admin's screens plus their own.
    const ROLE_DEFAULT_MODULES = {
        leadtech: ['dashboard', 'tickets', 'projects', 'dev-team', 'portfolio',
            'sla-analytics', 'audit-logs', 'settings'],
        admin: ['dashboard', 'tickets', 'projects', 'dev-team', 'portfolio', 'sla-analytics', 'settings']
    };
    const ROLE_HOME = { dev: '../dev/dev-dashboard.html', enduser: '../enduser/portal.html' };

    function getAuthHeaders(extra) {
        const active = getActiveSession();
        const portal = active && STAFF_ROLES.indexOf(active.role) !== -1 ? active.role : 'leadtech';
        const headers = Object.assign({ 'X-SynqWeb-Portal': portal }, extra || {});
        if (active && active.token) {
            headers.Authorization = 'Bearer ' + active.token;
        }
        return headers;
    }

    function initials(name) {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        return parts.slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('') || 'SW';
    }

    function initDashboard() {
        const navButtons = Array.from(document.querySelectorAll('.nav-item[data-module]'));
        const moduleViews = Array.from(document.querySelectorAll('.module-view'));
        const breadcrumbSection = document.getElementById('breadcrumb-section');
        const breadcrumbPage = document.getElementById('breadcrumb-page');
        const searchInput = document.getElementById('global-search-input');
        const globalSearchWrap = searchInput ? searchInput.closest('.global-search') : null;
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

        // Only the Super Admin and the Admin use this portal; everyone else goes
        // to their own portal, or to sign in
        const session = getActiveSession();
        if (!session || !session.token) {
            window.location.replace('/login');
            return;
        }
        if (STAFF_ROLES.indexOf(session.role) === -1) {
            window.location.replace(ROLE_HOME[session.role] || '/login');
            return;
        }
        const isSuperAdmin = session.role === 'leadtech';

        // The modules the server gave this account, limited to the ones its role can have.
        // Only Admin accounts can be narrowed; the Super Admin always sees every module
        // (also when the session was saved before a module was added).
        function resolveAllowedModules() {
            const roleModules = ROLE_DEFAULT_MODULES[session.role];
            if (isSuperAdmin) return roleModules.slice();
            const saved = Array.isArray(session.allowedModules) ? session.allowedModules : [];
            const kept = roleModules.filter(function (m) { return saved.indexOf(m) !== -1; });
            return kept.length ? kept : roleModules.slice();
        }

        const allowedModules = resolveAllowedModules();
        const allowedModulesSet = new Set(allowedModules);
        const topbarRoleBadge = document.getElementById('topbar-role-badge');
        const topbarProfileBtn = document.getElementById('topbar-profile-btn');




        // The Admin's settings screen only manages Developer and End User accounts
        if (!isSuperAdmin) {
            Object.assign(MODULE_META.settings, {
                section: 'Accounts',
                page: 'Developers & End Users',
                title: 'Accounts | SynqWeb'
            });
        }
        const navSettingsLabel = document.getElementById('nav-settings-label');
        if (navSettingsLabel) navSettingsLabel.textContent = isSuperAdmin ? 'App Settings' : 'Accounts';
        const roleTitle = ROLE_TITLES[session.role];
        const sidebarAvatar = document.getElementById('sidebar-user-avatar');
        const topbarAvatar = document.getElementById('topbar-user-avatar');
        if (sidebarAvatar) sidebarAvatar.textContent = initials(session.displayName);
        if (topbarAvatar) topbarAvatar.textContent = initials(session.displayName);
        if (topbarProfileBtn) {
            topbarProfileBtn.setAttribute('aria-label', isSuperAdmin ? 'Open application settings' : 'Open accounts');
        }

        if (topbarProfileBtn) {
            topbarProfileBtn.addEventListener('click', function () {
                activateModule(allowedModulesSet.has('settings') ? 'settings' : allowedModules[0], true);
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

        if (topbarRoleBadge) {
            topbarRoleBadge.textContent = roleTitle;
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
            const safeModuleId = allowedModulesSet.has(moduleId) ? moduleId : allowedModules[0];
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
            if (globalSearchWrap) {
                // These screens have their own search box
                globalSearchWrap.hidden = safeModuleId === 'audit-logs';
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
            activateModule(window.location.hash.replace(/^#/, ''), false);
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
                const auditView = document.getElementById('view-audit-logs');
                if (auditView && !auditView.hidden) {
                    const sessionsPanel = document.getElementById('audit-panel-sessions');
                    const targetInput = sessionsPanel && !sessionsPanel.hidden
                        ? document.getElementById('audit-sessions-search')
                        : document.getElementById('audit-search-input');
                    if (targetInput) {
                        targetInput.focus();
                        targetInput.select();
                        return;
                    }
                }
                const monitorView = document.getElementById('view-system-monitor');
                const monitorSearch = document.getElementById('monitor-search');
                if (searchInput && (!globalSearchWrap || !globalSearchWrap.hidden)) {
                    searchInput.focus();
                    searchInput.select();
                }
                return;
            }
            if (event.key === 'Escape') {
                if (projectSubEndUsers.closeDialog()) {
                    event.preventDefault();
                    return;
                }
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
            admin: 'badge badge--tertiary-soft',
            dev: 'badge badge--primary-soft',
            enduser: 'badge badge--neutral-soft'
        };
        const ROLE_HINTS = {
            leadtech: 'Has every module: manages accounts, projects and tickets, and monitors SynqWeb for errors.',
            admin: 'Runs the system projects and assigns reported tickets to developers.',
            dev: 'Fixes the tickets an Admin assigns to them.',
            enduser: 'Reports bugs and errors in the systems they use.'
        };
        const ALL_ROLES = ['leadtech', 'admin', 'dev', 'enduser'];
        const accountSpecialtyField = document.getElementById('account-specialty-field');
        const accountRoleHint = document.getElementById('account-role-hint');
        const settingsSubtitle = document.getElementById('settings-subtitle');
        const settingsHeading = document.getElementById('heading-settings');
        const specialtyRequestsCard = document.getElementById('specialty-requests-card');
        const systemConfigCard = document.getElementById('system-config-card');

        // The descriptive option text from the markup, reused when the options are rebuilt
        const ROLE_OPTION_TEXT = {};
        if (accountRole) {
            Array.from(accountRole.options).forEach(function (option) {
                ROLE_OPTION_TEXT[option.value] = option.textContent;
            });
        }

        // Account types this account creates and manages, and the ones it can see.
        // The server sends the final lists with the accounts (loadUsers).
        const accountScope = {
            managed: isSuperAdmin
                ? (session.isMain ? ['leadtech', 'admin', 'dev', 'enduser'] : ['admin', 'dev', 'enduser'])
                : ['dev', 'enduser'],
            visible: isSuperAdmin ? ALL_ROLES.slice() : ['dev', 'enduser']
        };

        function applySettingsScope() {
            const canCreate = accountScope.managed.length > 0;
            if (createAccountBtn) {
                createAccountBtn.hidden = !canCreate;
                createAccountBtn.textContent = accountScope.managed.length === 1 && accountScope.managed[0] === 'admin'
                    ? 'Create Admin Account'
                    : 'Create Account';
            }
            if (settingsSubtitle) {
                if (settingsHeading) settingsHeading.textContent = isSuperAdmin ? 'Application Settings' : 'Accounts';
                settingsSubtitle.textContent = isSuperAdmin
                    ? 'Create and manage Admin, Developer and End User accounts, review developer specialty changes, and configure SynqWeb.'
                    : 'Create and manage the Developer and End User accounts. Developers fix tickets; End Users report issues.';
            }
            if (specialtyRequestsCard) specialtyRequestsCard.hidden = !isSuperAdmin;
            if (systemConfigCard) systemConfigCard.hidden = !isSuperAdmin;

            if (settingsRoleFilter) {
                const current = settingsRoleFilter.value;
                const fragment = document.createDocumentFragment();
                const all = document.createElement('option');
                all.value = 'all';
                all.textContent = 'All Roles';
                fragment.appendChild(all);
                accountScope.visible.forEach(function (role) {
                    const option = document.createElement('option');
                    option.value = role;
                    option.textContent = ROLE_TITLES[role];
                    fragment.appendChild(option);
                });
                settingsRoleFilter.textContent = '';
                settingsRoleFilter.appendChild(fragment);
                settingsRoleFilter.value = accountScope.visible.indexOf(current) !== -1 ? current : 'all';
            }
        }

        // Role options for the account dialog: the roles this account manages,
        // plus the account's own role when it is shown read-only
        function fillAccountRoleOptions(currentRole) {
            if (!accountRole) return;
            const roles = accountScope.managed.slice();
            if (currentRole && roles.indexOf(currentRole) === -1) roles.unshift(currentRole);
            const fragment = document.createDocumentFragment();
            roles.forEach(function (role) {
                const option = document.createElement('option');
                option.value = role;
                option.textContent = ROLE_OPTION_TEXT[role] || ROLE_TITLES[role];
                fragment.appendChild(option);
            });
            accountRole.textContent = '';
            accountRole.appendChild(fragment);
        }

        // Specialty is for Developers only; module checkboxes for Admin accounts only
        function syncAccountRoleFields() {
            const role = accountRole ? accountRole.value : '';
            if (accountAllowedContainer) accountAllowedContainer.hidden = role !== 'admin' || editingSelf;
            if (accountSpecialtyField) accountSpecialtyField.hidden = role !== 'dev';
            if (accountRoleHint) {
                accountRoleHint.textContent = editingSelf
                    ? 'You cannot change your own role or status.'
                    : (ROLE_HINTS[role] || '');
            }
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
        let editingSelf = false;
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

        const usersPager = window.SynqTickets
            ? window.SynqTickets.createPager(settingsUsersBody, {
                label: 'User account pages',
                pageSize: 10,
                onChange: function () { renderUsersTable(cachedUsers); }
            })
            : null;

        function renderUsersTable(users) {
            if (!settingsUsersBody) return;
            settingsUsersBody.textContent = '';

            if (!users.length) {
                if (usersPager) usersPager.slice([]);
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
            const pageUsers = usersPager ? usersPager.slice(users) : users;
            pageUsers.forEach(function (user) {
                const tr = document.createElement('tr');

                const userTd = document.createElement('td');
                const nameDiv = document.createElement('div');
                nameDiv.className = 'cell-primary';
                nameDiv.textContent = user.displayName || user.username;
                const usernameDiv = document.createElement('div');
                usernameDiv.className = 'cell-secondary cell-mono';
                usernameDiv.textContent = '@' + user.username + (user.isSelf ? ' (you)' : '');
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
                specTd.textContent = user.role === 'dev' ? (user.specialty || 'Fullstack') : '\u2014';

                const statusTd = document.createElement('td');
                const statusBadge = document.createElement('span');
                statusBadge.className = user.status === 'active' ? 'badge badge--success-soft' : 'badge badge--danger-soft';
                statusBadge.textContent = user.status === 'active' ? 'Active' : 'Disabled';
                statusTd.appendChild(statusBadge);

                const actionTd = document.createElement('td');
                const btnGroup = document.createElement('div');
                btnGroup.className = 'btn-group';

                // The server says which accounts this person may change (canManage);
                // anyone may edit their own name, email and password
                if (user.canManage || user.isSelf) {
                    const editBtn = document.createElement('button');
                    editBtn.type = 'button';
                    editBtn.className = 'btn btn--outline btn--xs';
                    editBtn.textContent = 'Edit';
                    editBtn.setAttribute('aria-label', 'Edit account ' + (user.displayName || user.username));
                    editBtn.addEventListener('click', function () {
                        openAccountModal(user);
                    });
                    btnGroup.appendChild(editBtn);
                } else {
                    const viewOnly = document.createElement('span');
                    viewOnly.className = 'cell-secondary';
                    viewOnly.textContent = user.isMain ? 'Main account' : 'View only';
                    btnGroup.appendChild(viewOnly);
                }

                if (user.canManage) {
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
                const res = await fetch('/api/settings/users?' + params.toString(), { headers: getAuthHeaders() });
                const data = await res.json().catch(function () { return {}; });
                if (res.status === 401) {
                    clearActiveSession();
                    window.location.replace('/login');
                    return;
                }
                if (!res.ok) {
                    throw new Error(data.error || 'Failed to load user accounts.');
                }
                if (Array.isArray(data.managedRoles) && Array.isArray(data.visibleRoles)) {
                    accountScope.managed = data.managedRoles;
                    accountScope.visible = data.visibleRoles;
                    applySettingsScope();
                }
                cachedUsers = Array.isArray(data.users) ? data.users : [];
                renderUsersTable(cachedUsers);
            } catch (err) {
                showSettingsBanner('error', err.message || 'Unable to reach settings API.');
            }
        }

        async function loadAppSettings() {
            if (!appSettingsForm || !isSuperAdmin) return;
            try {
                const res = await fetch('/api/settings/app', { headers: getAuthHeaders() });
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
            if (!user && !accountScope.managed.length) return;
            editingUserId = user ? user.id : null;
            editingSelf = Boolean(user && user.isSelf);
            if (accountFormError) {
                accountFormError.hidden = true;
                accountFormError.textContent = '';
            }
            if (accountModalTitle) {
                const onlyAdmins = accountScope.managed.length === 1 && accountScope.managed[0] === 'admin';
                accountModalTitle.textContent = editingSelf
                    ? 'Edit My Account'
                    : (user ? 'Edit User Account' : (onlyAdmins ? 'Create Admin Account' : 'Create User Account'));
            }
            if (accountSubmitBtn) {
                accountSubmitBtn.textContent = user ? 'Save Changes' : 'Create Account';
            }
            if (accountPasswordHint) {
                accountPasswordHint.textContent = user ? '(leave blank to keep current)' : '(min 6 chars)';
            }

            const role = user ? user.role : accountScope.managed[accountScope.managed.length - 1];
            fillAccountRoleOptions(role);
            if (accountDisplayName) accountDisplayName.value = user ? (user.displayName || '') : '';
            if (accountUsername) accountUsername.value = user ? (user.username || '') : '';
            if (accountEmail) accountEmail.value = user ? (user.email || '') : '';
            if (accountRole) {
                accountRole.value = role;
                accountRole.disabled = editingSelf;
            }
            if (accountRoleLabel) accountRoleLabel.value = user ? (user.roleLabel || '') : (ROLE_TITLES[role] || '');
            if (accountSpecialty) accountSpecialty.value = user && user.specialty ? user.specialty : 'Fullstack';
            if (accountStatus) {
                accountStatus.value = user ? (user.status || 'active') : 'active';
                accountStatus.disabled = editingSelf || Boolean(user && user.isMain);
            }
            if (accountPassword) accountPassword.value = '';
            if (accountAllowedContainer) {
                const defaultForRole = user && user.role === 'admin' && Array.isArray(user.allowedModules)
                    ? user.allowedModules
                    : ROLE_DEFAULT_MODULES.admin;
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
            editingSelf = false;
        }

        // Keep the signed-in name in step after editing your own account
        function updateOwnSession(payload) {
            const active = getActiveSession();
            if (!active) return;
            active.displayName = payload.displayName;
            active.username = payload.username;
            active.email = payload.email;
            try {
                window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(active));
            } catch (_err) {
                // Storage full or blocked: the new name shows after the next sign-in
            }
            if (sidebarUserName) sidebarUserName.textContent = payload.displayName;
            if (sidebarAvatar) sidebarAvatar.textContent = initials(payload.displayName);
            if (topbarAvatar) topbarAvatar.textContent = initials(payload.displayName);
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
                    role: accountRole ? accountRole.value : '',
                    roleLabel: accountRoleLabel ? accountRoleLabel.value.trim() : '',
                    status: accountStatus ? accountStatus.value : 'active'
                };
                if (payload.role === 'dev' && accountSpecialty) {
                    payload.specialty = accountSpecialty.value;
                }
                const pwd = accountPassword ? accountPassword.value : '';
                if (pwd || !editingUserId) {
                    payload.password = pwd;
                }

                function fail(message, field) {
                    if (accountFormError) {
                        accountFormError.textContent = message;
                        accountFormError.hidden = false;
                    }
                    if (field) field.focus();
                }

                if (!payload.displayName) return fail('Enter the full name.', accountDisplayName);
                if (!payload.username) return fail('Enter a username.', accountUsername);
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return fail('Enter a valid email address.', accountEmail);
                if (!editingUserId && pwd.length < 6) return fail('The password needs at least 6 characters.', accountPassword);
                if (editingUserId && pwd && pwd.length < 6) return fail('The new password needs at least 6 characters.', accountPassword);

                if (accountAllowedContainer && payload.role === 'admin' && !editingSelf) {
                    const selectedModules = [];
                    accountAllowedContainer.querySelectorAll('input[name="allowedModules"]:checked').forEach(function (cb) {
                        selectedModules.push(cb.value);
                    });
                    if (!selectedModules.length) {
                        return fail('Pick at least one module for this Admin.',
                            accountAllowedContainer.querySelector('input[name="allowedModules"]'));
                    }
                    payload.allowedModules = selectedModules;
                }
                const savedSelf = editingSelf;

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
                    const data = await res.json().catch(function () { return {}; });
                    if (!res.ok) {
                        throw new Error(data.error || 'Failed to save account.');
                    }
                    const wasEditing = Boolean(editingUserId);
                    if (savedSelf) updateOwnSession(payload);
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

        applySettingsScope();
        if (allowedModulesSet.has('settings')) {
            loadUsers();
            loadAppSettings();
        }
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
        const projectClientDevs = document.getElementById('project-client-devs');
        const projectClientClients = document.getElementById('project-client-clients');
        const projectClientNew = document.getElementById('project-client-new');
        const projectClientNewOption = projectClientInput
            ? projectClientInput.querySelector('option[value="__new__"]')
            : null;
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
        // Sub End Users section of the details (synq-sub-end-users.js): staff see and
        // add every tester of a project that is not completed
        const projectSubEndUsers = window.SynqSubEndUsers
            ? window.SynqSubEndUsers.init({
                showAddedBy: true,
                canAdd: function (project) { return Boolean(project) && project.status !== 'completed'; }
            })
            : { show: function () { }, closeDialog: function () { return false; } };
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
                const res = await fetch('/api/workspace/portfolio?' + params.toString(), { headers: getAuthHeaders() });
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
                const res = await fetch('/api/workspace/projects?' + params.toString(), { headers: getAuthHeaders() });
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
                if (Array.isArray(data.clients)) knownProjectClients = data.clients;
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

        // Client / Team choices: the developers on record, the clients earlier
        // projects were made for, or a new client typed in by hand.
        const NEW_CLIENT_VALUE = '__new__';
        let knownProjectClients = [];

        function uniqueNames(names) {
            const seen = new Map();
            names.forEach(function (name) {
                const clean = String(name || '').trim();
                if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), clean);
            });
            return Array.from(seen.values()).sort(function (a, b) {
                return a.localeCompare(b, undefined, { sensitivity: 'base' });
            });
        }

        // An empty <optgroup> still shows its heading, so it leaves the list instead
        function fillClientGroup(group, names) {
            if (!group || !projectClientInput) return;
            group.textContent = '';
            names.forEach(function (name) {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                group.appendChild(option);
            });
            if (!names.length) group.remove();
            else projectClientInput.insertBefore(group, projectClientNewOption);
        }

        async function fetchDeveloperNames() {
            try {
                const res = await fetch('/api/workspace/team', { headers: getAuthHeaders() });
                if (!res.ok) return [];
                const data = await res.json();
                const people = [].concat(data.members || [], data.candidates || []);
                return people
                    .filter(function (person) { return person && person.accountStatus !== 'disabled'; })
                    .map(function (person) { return person.displayName; });
            } catch (_err) {
                return []; // Adding a new client still works without the list
            }
        }

        async function loadProjectClientChoices() {
            const developers = uniqueNames(await fetchDeveloperNames());
            const taken = new Set(developers.map(function (name) { return name.toLowerCase(); }));
            const clients = uniqueNames(knownProjectClients).filter(function (name) {
                return !taken.has(name.toLowerCase());
            });
            const chosen = projectClientInput ? projectClientInput.value : '';
            fillClientGroup(projectClientDevs, developers);
            fillClientGroup(projectClientClients, clients);
            if (projectClientInput && chosen) projectClientInput.value = chosen;
        }

        function isNewClientChosen() {
            return Boolean(projectClientInput && projectClientInput.value === NEW_CLIENT_VALUE);
        }

        function syncNewClientField(focusIt) {
            if (!projectClientNew) return;
            const show = isNewClientChosen();
            projectClientNew.hidden = !show;
            projectClientNew.required = show;
            if (!show) {
                projectClientNew.value = '';
                projectClientNew.removeAttribute('aria-invalid');
            } else if (focusIt) {
                projectClientNew.focus();
            }
        }

        function chosenClientName() {
            if (isNewClientChosen()) return projectClientNew ? projectClientNew.value.trim() : '';
            return projectClientInput ? projectClientInput.value.trim() : '';
        }

        function showProjectFormError(message, field) {
            if (projectFormError) {
                projectFormError.textContent = message;
                projectFormError.hidden = false;
            }
            if (field) {
                field.setAttribute('aria-invalid', 'true');
                field.focus();
            }
        }

        function clearProjectFormError() {
            if (projectFormError) {
                projectFormError.hidden = true;
                projectFormError.textContent = '';
            }
            [projectNameInput, projectClientInput, projectClientNew].forEach(function (field) {
                if (field) field.removeAttribute('aria-invalid');
            });
        }

        // The lead is whoever creates the project; the server sets it the same way
        function fillProjectLead() {
            const session = getActiveSession();
            if (projectLeadInput) projectLeadInput.value = (session && session.displayName) || '';
        }

        function openProjectModal() {
            if (!projectModal) return;
            clearProjectFormError();
            if (projectForm) projectForm.reset();
            fillProjectLead();
            syncNewClientField(false);
            loadProjectClientChoices();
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
            projectSubEndUsers.show(project);

            projectDetailModal.hidden = false;
            if (projectDetailClose) projectDetailClose.focus();
        }

        function closeProjectDetailModal() {
            projectSubEndUsers.closeDialog(false);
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
        if (projectClientInput) {
            projectClientInput.addEventListener('change', function () {
                projectClientInput.removeAttribute('aria-invalid');
                syncNewClientField(true);
            });
        }
        if (projectClientNew) {
            projectClientNew.addEventListener('input', function () {
                projectClientNew.removeAttribute('aria-invalid');
            });
        }
        if (projectNameInput) {
            projectNameInput.addEventListener('input', function () {
                projectNameInput.removeAttribute('aria-invalid');
            });
        }
        if (projectForm) {
            projectForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                clearProjectFormError();
                if (projectNameInput && !projectNameInput.value.trim()) {
                    showProjectFormError('Enter the project name.', projectNameInput);
                    return;
                }
                if (!projectClientInput || !projectClientInput.value) {
                    showProjectFormError('Choose a developer or client, or add a new client.', projectClientInput);
                    return;
                }
                if (isNewClientChosen() && !chosenClientName()) {
                    showProjectFormError('Enter the new client\'s name.', projectClientNew);
                    return;
                }
                try {
                    const selectedLogoFile = projectLogoInput && projectLogoInput.files ? projectLogoInput.files[0] : null;
                    const logoUrl = await readProjectLogoFile(selectedLogoFile);
                    const res = await fetch('/api/workspace/projects', {
                        method: 'POST',
                        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({
                            name: projectNameInput ? projectNameInput.value.trim() : '',
                            clientName: chosenClientName(),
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

        if (allowedModulesSet.has('portfolio')) loadPortfolio();
        if (allowedModulesSet.has('projects')) {
            const initialProjectQuery = new URLSearchParams(window.location.search).get('project');
            if (initialProjectQuery && projectsSearch) {
                projectsSearch.value = initialProjectQuery;
            }
            loadProjects();
        }

        activateModule(window.location.hash.replace(/^#/, ''), false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
        initDashboard();
    }
})();
