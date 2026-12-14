(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';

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
        const topbarLogoutBtn = document.getElementById('topbar-logout-btn');
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const contentPane = document.querySelector('.content');
        const filterViewBtn = document.getElementById('filter-view-btn');
        const notificationsBtn = document.getElementById('notifications-btn');
        const notificationsPopover = document.getElementById('notifications-popover');
        const notifyDot = document.getElementById('notify-dot');
        const queueTabs = Array.from(document.querySelectorAll('#view-dashboard .pill-tab[data-queue-filter]'));
        const queueBody = document.getElementById('dashboard-queue-body');
        const ticketModal = document.getElementById('ticket-modal');
        const ticketModalClose = document.getElementById('ticket-modal-close');
        const ticketModalCancel = document.getElementById('ticket-modal-cancel');
        const ticketAssignForm = document.getElementById('ticket-assign-form');
        const ticketAssigneeSelect = document.getElementById('ticket-assignee-select');
        const addDevBtn = document.getElementById('add-dev-btn');
        const addDevModal = document.getElementById('add-dev-modal');
        const addDevModalClose = document.getElementById('add-dev-modal-close');
        const addDevModalCancel = document.getElementById('add-dev-modal-cancel');
        const addDevForm = document.getElementById('add-dev-form');
        const newDevNameInput = document.getElementById('new-dev-name');
        const newDevSpecialtySelect = document.getElementById('new-dev-specialty');
        const newDevError = document.getElementById('new-dev-error');
        const devCapacityList = document.getElementById('dev-capacity-list');
        let activeTicketRow = null;
        let activeQueueFilter = 'all';

        // Enforce role-based routing when an active dev session visits the Lead Tech portal
        const session = getActiveSession();
        if (session && session.role === 'dev') {
            window.location.replace('../dev/dev-dashboard.html');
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
                if (ticketModal && !ticketModal.hidden) {
                    closeTicketModal();
                }
                if (addDevModal && !addDevModal.hidden) {
                    closeAddDevModal();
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
            }
        });

        function performLogout() {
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

        if (topbarLogoutBtn) {
            topbarLogoutBtn.addEventListener('click', performLogout);
        }

        function applyDashboardQueueFilters() {
            if (!queueBody) {
                return;
            }
            const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const rows = Array.from(queueBody.querySelectorAll('tr[data-ticket-id]'));
            let visibleCount = 0;

            rows.forEach(function (row) {
                const tags = (row.dataset.queueTags || '').split(/\s+/);
                const matchesFilter = activeQueueFilter === 'all' || tags.indexOf(activeQueueFilter) !== -1;
                const rowText = row.textContent ? row.textContent.toLowerCase() : '';
                const matchesSearch = !query || rowText.indexOf(query) !== -1;
                const show = matchesFilter && matchesSearch;
                row.hidden = !show;
                if (show) {
                    visibleCount += 1;
                }
            });

            let emptyRow = queueBody.querySelector('.empty-state-row');
            if (visibleCount === 0) {
                if (!emptyRow) {
                    emptyRow = document.createElement('tr');
                    emptyRow.className = 'empty-state-row';
                    const cell = document.createElement('td');
                    cell.colSpan = 7;
                    cell.textContent = 'No matching tickets in this queue.';
                    emptyRow.appendChild(cell);
                    queueBody.appendChild(emptyRow);
                }
                emptyRow.hidden = false;
            } else if (emptyRow) {
                emptyRow.hidden = true;
            }
        }

        queueTabs.forEach(function (tab) {
            tab.addEventListener('click', function () {
                activeQueueFilter = tab.dataset.queueFilter || 'all';
                queueTabs.forEach(function (item) {
                    const isSelected = item === tab;
                    item.classList.toggle('is-active', isSelected);
                    item.setAttribute('aria-selected', String(isSelected));
                });
                applyDashboardQueueFilters();
            });
        });

        if (searchInput) {
            searchInput.addEventListener('input', applyDashboardQueueFilters);
        }

        if (filterViewBtn && queueTabs.length) {
            filterViewBtn.addEventListener('click', function () {
                activateModule('dashboard', true);
                queueTabs[0].focus();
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

        function openTicketModal(row, focusAssignee) {
            if (!ticketModal || !row) {
                return;
            }
            activeTicketRow = row;
            const modalId = document.getElementById('ticket-modal-id');
            const modalTitle = document.getElementById('ticket-modal-title');
            const modalReq = document.getElementById('ticket-modal-requester');
            const modalCat = document.getElementById('ticket-modal-category');
            const modalPrio = document.getElementById('ticket-modal-priority');
            const modalSla = document.getElementById('ticket-modal-sla');

            if (modalId) modalId.textContent = row.dataset.ticketId || '';
            if (modalTitle) modalTitle.textContent = row.dataset.ticketTitle || 'Ticket Details';
            if (modalReq) modalReq.textContent = row.dataset.ticketRequester || '-';
            if (modalCat) modalCat.textContent = row.dataset.ticketCategory || '-';
            if (modalPrio) modalPrio.textContent = row.dataset.ticketPriority || '-';
            if (modalSla) modalSla.textContent = row.dataset.ticketSla || '-';
            if (ticketAssigneeSelect) {
                ticketAssigneeSelect.value = row.dataset.ticketAssignee || 'Unassigned';
            }

            ticketModal.hidden = false;
            if (focusAssignee && ticketAssigneeSelect) {
                ticketAssigneeSelect.focus();
            } else if (ticketModalClose) {
                ticketModalClose.focus();
            }
        }

        function closeTicketModal() {
            if (ticketModal) {
                ticketModal.hidden = true;
            }
            activeTicketRow = null;
        }

        if (queueBody) {
            queueBody.addEventListener('click', function (event) {
                const viewBtn = event.target.closest('.js-view-ticket');
                const assignBtn = event.target.closest('.js-assign-ticket');
                if (viewBtn) {
                    openTicketModal(viewBtn.closest('tr[data-ticket-id]'), false);
                } else if (assignBtn) {
                    openTicketModal(assignBtn.closest('tr[data-ticket-id]'), true);
                }
            });
        }

        if (ticketModalClose) ticketModalClose.addEventListener('click', closeTicketModal);
        if (ticketModalCancel) ticketModalCancel.addEventListener('click', closeTicketModal);
        if (ticketModal) {
            ticketModal.addEventListener('click', function (event) {
                if (event.target === ticketModal) {
                    closeTicketModal();
                }
            });
        }

        if (ticketAssignForm) {
            ticketAssignForm.addEventListener('submit', function (event) {
                event.preventDefault();
                if (!activeTicketRow || !ticketAssigneeSelect) {
                    closeTicketModal();
                    return;
                }
                const assignee = ticketAssigneeSelect.value;
                activeTicketRow.dataset.ticketAssignee = assignee;
                const assignBtn = activeTicketRow.querySelector('.js-assign-ticket');
                if (assignBtn) {
                    assignBtn.textContent = assignee;
                    assignBtn.classList.toggle('chip-btn--assigned', assignee !== 'Unassigned');
                }
                closeTicketModal();
            });
        }

        function openAddDevModal() {
            if (!addDevModal) {
                return;
            }
            if (newDevError) {
                newDevError.hidden = true;
                newDevError.textContent = '';
            }
            if (newDevNameInput) {
                newDevNameInput.value = '';
                newDevNameInput.setAttribute('aria-invalid', 'false');
            }
            addDevModal.hidden = false;
            if (newDevNameInput) {
                newDevNameInput.focus();
            }
        }

        function closeAddDevModal() {
            if (addDevModal) {
                addDevModal.hidden = true;
            }
        }

        if (addDevBtn) addDevBtn.addEventListener('click', openAddDevModal);
        if (addDevModalClose) addDevModalClose.addEventListener('click', closeAddDevModal);
        if (addDevModalCancel) addDevModalCancel.addEventListener('click', closeAddDevModal);
        if (addDevModal) {
            addDevModal.addEventListener('click', function (event) {
                if (event.target === addDevModal) {
                    closeAddDevModal();
                }
            });
        }

        if (addDevForm) {
            addDevForm.addEventListener('submit', function (event) {
                event.preventDefault();
                const name = newDevNameInput ? newDevNameInput.value.trim() : '';
                const specialty = newDevSpecialtySelect ? newDevSpecialtySelect.value : 'Fullstack';
                if (!name) {
                    if (newDevError) {
                        newDevError.textContent = 'Please enter a developer name.';
                        newDevError.hidden = false;
                    }
                    if (newDevNameInput) {
                        newDevNameInput.setAttribute('aria-invalid', 'true');
                        newDevNameInput.focus();
                    }
                    return;
                }

                if (devCapacityList) {
                    const initials = name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map(function (part) { return part.charAt(0).toUpperCase(); })
                        .join('');

                    const li = document.createElement('li');
                    li.className = 'capacity-item';

                    const userDiv = document.createElement('div');
                    userDiv.className = 'capacity-item__user';
                    const avatar = document.createElement('span');
                    avatar.className = 'avatar avatar--blue';
                    avatar.setAttribute('aria-hidden', 'true');
                    avatar.textContent = initials || 'DV';
                    const metaDiv = document.createElement('div');
                    const nameDiv = document.createElement('div');
                    nameDiv.className = 'cell-primary';
                    nameDiv.textContent = name;
                    const specDiv = document.createElement('div');
                    specDiv.className = 'cell-secondary';
                    specDiv.textContent = specialty;
                    metaDiv.appendChild(nameDiv);
                    metaDiv.appendChild(specDiv);
                    userDiv.appendChild(avatar);
                    userDiv.appendChild(metaDiv);

                    const meterDiv = document.createElement('div');
                    meterDiv.className = 'capacity-item__meter';
                    const meterLabel = document.createElement('span');
                    meterLabel.className = 'meter-label';
                    meterLabel.textContent = '0/5 active';
                    const track = document.createElement('div');
                    track.className = 'progress-track';
                    const fill = document.createElement('span');
                    fill.className = 'progress-fill progress-fill--success';
                    track.appendChild(fill);
                    meterDiv.appendChild(meterLabel);
                    meterDiv.appendChild(track);

                    const badge = document.createElement('span');
                    badge.className = 'badge badge--success-soft';
                    badge.textContent = 'Active';

                    li.appendChild(userDiv);
                    li.appendChild(meterDiv);
                    li.appendChild(badge);
                    devCapacityList.appendChild(li);
                }

                if (ticketAssigneeSelect) {
                    const option = document.createElement('option');
                    option.value = name;
                    option.textContent = name + ' (' + specialty + ')';
                    ticketAssigneeSelect.appendChild(option);
                }

                closeAddDevModal();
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
                roleBadge.className = user.role === 'leadtech' ? 'badge badge--primary' : 'badge badge--info-soft';
                roleBadge.textContent = user.roleLabel || user.role;
                roleTd.appendChild(roleBadge);

                const specTd = document.createElement('td');
                specTd.textContent = user.specialty || 'Fullstack';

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
                    headers: { 'Content-Type': 'application/json' },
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
                if (accountAllowedContainer) {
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
                        headers: { 'Content-Type': 'application/json' },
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
                        method: 'DELETE'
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
                        headers: { 'Content-Type': 'application/json' },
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
        const projectLeadInput = document.getElementById('project-lead-input');
        const projectPriorityInput = document.getElementById('project-priority-input');
        const projectProgressInput = document.getElementById('project-progress-input');
        const projectDueInput = document.getElementById('project-due-input');
        const projectFormError = document.getElementById('project-form-error');

        let portfolioDebounceTimer = null;
        let projectsDebounceTimer = null;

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
                const res = await fetch('/api/workspace/portfolio/' + encodeURIComponent(id), { method: 'DELETE' });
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

        function renderProjects(projects) {
            if (!projectsTableBody) return;
            projectsTableBody.textContent = '';

            if (!projects.length) {
                const emptyRow = document.createElement('tr');
                emptyRow.className = 'empty-state-row';
                const td = document.createElement('td');
                td.colSpan = 8;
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
                tr.appendChild(nameTd);
                tr.appendChild(leadTd);
                tr.appendChild(prioTd);
                tr.appendChild(progTd);
                tr.appendChild(statusTd);
                tr.appendChild(dueTd);
                tr.appendChild(actionTd);
                fragment.appendChild(tr);
            });

            projectsTableBody.appendChild(fragment);
        }

        async function loadProjects() {
            if (!projectsTableBody) return;
            const search = projectsSearch ? projectsSearch.value.trim() : '';
            const status = projectsStatusFilter ? projectsStatusFilter.value : 'all';
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (status && status !== 'all') params.set('status', status);

            try {
                const res = await fetch('/api/workspace/projects?' + params.toString());
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to load projects.');
                renderProjects(Array.isArray(data.projects) ? data.projects : []);
            } catch (_err) {
                projectsTableBody.textContent = '';
            }
        }

        async function markProjectComplete(id) {
            try {
                const res = await fetch('/api/workspace/projects/' + encodeURIComponent(id), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'completed', progressPct: 100 })
                });
                if (res.ok) loadProjects();
            } catch (_err) {
                // Ignore transient errors
            }
        }

        async function deleteProject(id) {
            try {
                const res = await fetch('/api/workspace/projects/' + encodeURIComponent(id), { method: 'DELETE' });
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
            projectModal.hidden = false;
            if (projectNameInput) projectNameInput.focus();
        }

        function closeProjectModal() {
            if (projectModal) projectModal.hidden = true;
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
                        headers: { 'Content-Type': 'application/json' },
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
        if (projectForm) {
            projectForm.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (projectFormError) {
                    projectFormError.hidden = true;
                    projectFormError.textContent = '';
                }
                try {
                    const res = await fetch('/api/workspace/projects', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            name: projectNameInput ? projectNameInput.value.trim() : '',
                            clientName: projectClientInput ? projectClientInput.value.trim() : '',
                            leadName: projectLeadInput ? projectLeadInput.value.trim() : '',
                            priority: projectPriorityInput ? projectPriorityInput.value : 'medium',
                            progressPct: projectProgressInput ? Number(projectProgressInput.value) : 0,
                            dueDate: projectDueInput ? projectDueInput.value : ''
                        })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Failed to create project.');
                    closeProjectModal();
                    loadProjects();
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
                projectsDebounceTimer = window.setTimeout(loadProjects, 250);
            });
        }
        if (projectsStatusFilter) {
            projectsStatusFilter.addEventListener('change', loadProjects);
        }

        loadPortfolio();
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
