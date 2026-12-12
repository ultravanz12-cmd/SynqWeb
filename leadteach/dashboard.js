(function () {
    'use strict';

    const CATEGORIES = ['Auth', 'Backend', 'Frontend', 'Database', 'Billing', 'Infrastructure'];
    const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
    const STATUSES = ['Unassigned', 'In Progress', 'Awaiting Review', 'Pending User', 'Blocked', 'Resolved'];

    const MODULE_META = {
        dashboard: {
            section: 'Dashboard',
            page: 'Overview',
            searchPlaceholder: 'Search ticket ID, email, or keyword...',
            title: 'Dashboard | Lead Engine'
        },
        tickets: {
            section: 'Tickets',
            page: 'All Tickets',
            searchPlaceholder: 'Search ticket ID, subject, or requester...',
            title: 'Tickets | Lead Engine'
        },
        'triage-queue': {
            section: 'Triage Queue',
            page: 'Intake & Assignment',
            searchPlaceholder: 'Search unassigned tickets or categories...',
            title: 'Triage Queue | Lead Engine'
        },
        'dev-team': {
            section: 'Dev Team',
            page: 'Engineers & Capacity',
            searchPlaceholder: 'Search team member, specialty, or ticket...',
            title: 'Dev Team | Lead Engine'
        },
        'sla-analytics': {
            section: 'SLA & Analytics',
            page: 'Performance & Service Levels',
            searchPlaceholder: 'Search analytics, metrics, or SLAs...',
            title: 'SLA & Analytics | Lead Engine'
        },
        'audit-logs': {
            section: 'Audit Logs',
            page: 'System Activity & Security',
            searchPlaceholder: 'Search audit logs, actors, or tickets...',
            title: 'Audit Logs | Lead Engine'
        }
    };

    const SLA_RANGE_DATASETS = {
        '30d': {
            compliance: '94.2%',
            complianceSub: '-0.8% vs last month',
            response: '18 mins',
            resolve: '2.4 hrs',
            breaches: '4',
            breachesSub: '2 Critical • 2 High priority',
            incoming: 248,
            resolved: 232,
            backlog: 16,
            bars: [
                { title: 'Critical (Target < 2h)', pct: '92.1%', meta: 'Met 35, Breached 3', hA: 133, hB: 58 },
                { title: 'High (Target < 4h)', pct: '94.6%', meta: 'Met 72, Breached 4', hA: 136, hB: 80 },
                { title: 'Medium (Target < 24h)', pct: '96.2%', meta: 'Met 115, Breached 5', hA: 139, hB: 98 },
                { title: 'Low (Target < 48h)', pct: '97.4%', meta: 'Met 180, Breached 5', hA: 140, hB: 116 }
            ],
            trendIncoming: '48,104 138,68 228,88 318,48 408,74 498,34',
            trendResolved: '48,116 138,84 228,102 318,54 408,86 498,58',
            trendBacklog: '48,154 138,144 228,156 318,144 408,155 498,148'
        },
        '7d': {
            compliance: '96.1%',
            complianceSub: '+1.9% vs prior week',
            response: '14 mins',
            resolve: '1.9 hrs',
            breaches: '1',
            breachesSub: '1 Critical • 0 High priority',
            incoming: 68,
            resolved: 65,
            backlog: 9,
            bars: [
                { title: 'Critical (Target < 2h)', pct: '94.0%', meta: 'Met 15, Breached 1', hA: 135, hB: 48 },
                { title: 'High (Target < 4h)', pct: '96.5%', meta: 'Met 21, Breached 0', hA: 139, hB: 66 },
                { title: 'Medium (Target < 24h)', pct: '97.8%', meta: 'Met 19, Breached 0', hA: 141, hB: 84 },
                { title: 'Low (Target < 48h)', pct: '98.5%', meta: 'Met 10, Breached 0', hA: 142, hB: 98 }
            ],
            trendIncoming: '48,118 138,96 228,74 318,84 408,58 498,46',
            trendResolved: '48,124 138,102 228,82 318,88 408,66 498,52',
            trendBacklog: '48,150 138,148 228,152 318,149 408,154 498,151'
        },
        quarter: {
            compliance: '95.4%',
            complianceSub: '+0.6% vs Q1 baseline',
            response: '19 mins',
            resolve: '2.6 hrs',
            breaches: '11',
            breachesSub: '5 Critical • 6 High priority',
            incoming: 712,
            resolved: 679,
            backlog: 33,
            bars: [
                { title: 'Critical (Target < 2h)', pct: '93.5%', meta: 'Met 102, Breached 5', hA: 134, hB: 64 },
                { title: 'High (Target < 4h)', pct: '95.1%', meta: 'Met 196, Breached 6', hA: 137, hB: 86 },
                { title: 'Medium (Target < 24h)', pct: '96.8%', meta: 'Met 218, Breached 7', hA: 140, hB: 102 },
                { title: 'Low (Target < 48h)', pct: '98.1%', meta: 'Met 163, Breached 3', hA: 141, hB: 120 }
            ],
            trendIncoming: '48,96 138,82 228,60 318,66 408,42 498,28',
            trendResolved: '48,106 138,92 228,72 318,74 408,52 498,38',
            trendBacklog: '48,146 138,142 228,148 318,140 408,144 498,138'
        },
        custom: {
            compliance: '94.8%',
            complianceSub: 'May 1 - Jun 30 window',
            response: '17 mins',
            resolve: '2.2 hrs',
            breaches: '6',
            breachesSub: '3 Critical • 3 High priority',
            incoming: 412,
            resolved: 391,
            backlog: 21,
            bars: [
                { title: 'Critical (Target < 2h)', pct: '92.8%', meta: 'Met 58, Breached 3', hA: 133, hB: 60 },
                { title: 'High (Target < 4h)', pct: '94.9%', meta: 'Met 112, Breached 3', hA: 137, hB: 82 },
                { title: 'Medium (Target < 24h)', pct: '96.5%', meta: 'Met 135, Breached 4', hA: 139, hB: 96 },
                { title: 'Low (Target < 48h)', pct: '97.9%', meta: 'Met 86, Breached 2', hA: 141, hB: 114 }
            ],
            trendIncoming: '48,110 138,78 228,72 318,54 408,64 498,36',
            trendResolved: '48,120 138,90 228,84 318,64 408,74 498,48',
            trendBacklog: '48,152 138,146 228,150 318,144 408,150 498,146'
        }
    };

    const CATEGORY_COMPLIANCE = [
        { name: 'Auth & Access', pct: 97.8, tickets: 45, tone: 'success' },
        { name: 'Backend API', pct: 95.2, tickets: 88, tone: 'success' },
        { name: 'Frontend UI', pct: 94.1, tickets: 64, tone: 'warning' },
        { name: 'Database', pct: 93.6, tickets: 32, tone: 'warning' },
        { name: 'Billing & Payments', pct: 91.5, tickets: 19, tone: 'warning' },
        { name: 'Infrastructure', pct: 90.0, tickets: 12, tone: 'danger' }
    ];

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = String(text);
        }
        return node;
    }

    function priorityBadgeClass(priority) {
        switch (priority) {
            case 'Critical':
                return 'badge badge--danger-soft';
            case 'High':
                return 'badge badge--orange-soft';
            case 'Medium':
                return 'badge badge--warning-soft';
            default:
                return 'badge badge--success-soft';
        }
    }

    function statusBadgeClass(status) {
        switch (status) {
            case 'Resolved':
                return 'badge badge--success-soft';
            case 'In Progress':
                return 'badge badge--primary-soft';
            case 'Awaiting Review':
                return 'badge badge--tertiary-soft';
            case 'Blocked':
                return 'badge badge--danger-soft';
            case 'Pending User':
                return 'badge badge--warning-soft';
            default:
                return 'tag-neutral';
        }
    }

    function slaTextClass(ticket) {
        if (ticket.status === 'Resolved') {
            return 'text-success text-medium';
        }
        if (ticket.overdue || ticket.slaMinutesLeft <= 30) {
            return 'text-danger text-medium';
        }
        if (ticket.slaMinutesLeft <= 240) {
            return 'text-warning text-medium';
        }
        return 'text-muted';
    }

    function initDashboard() {
        const Store = window.LeadEngineStore;
        if (!Store) {
            return;
        }

        const session = Store.getSession();
        if (session && session.role === 'dev') {
            window.location.replace('../dev/dev-dashboard.html');
            return;
        }

        const navButtons = Array.from(document.querySelectorAll('.nav-item[data-module]'));
        const jumpButtons = Array.from(document.querySelectorAll('[data-module-jump]'));
        const moduleViews = Array.from(document.querySelectorAll('.module-view'));
        const breadcrumbSection = document.getElementById('breadcrumb-section');
        const breadcrumbPage = document.getElementById('breadcrumb-page');
        const searchInput = document.getElementById('global-search-input');
        const searchResultsPopover = document.getElementById('search-results-popover');
        const searchResultsList = document.getElementById('search-results-list');
        const sidebar = document.getElementById('app-sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        const mobileMenuBtn = document.getElementById('mobile-menu-btn');
        const logoutBtn = document.getElementById('logout-btn');
        const sidebarUserBtn = document.getElementById('sidebar-user-btn');
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const sidebarUserAvatar = document.getElementById('sidebar-user-avatar');
        const topbarUserAvatar = document.getElementById('topbar-user-avatar');
        const topbarRoleBadge = document.getElementById('topbar-role-badge');
        const accountMenuPopover = document.getElementById('account-menu-popover');
        const switchToDevBtn = document.getElementById('switch-to-dev-btn');
        const resetDemoBtn = document.getElementById('reset-demo-btn');
        const menuSignoutBtn = document.getElementById('menu-signout-btn');
        const topbarFilterBtn = document.getElementById('topbar-filter-btn');
        const notifyBtn = document.getElementById('notify-btn');
        const notifyDot = document.getElementById('notify-dot');
        const notifyPopover = document.getElementById('notify-popover');
        const notifyList = document.getElementById('notify-list');
        const markAlertsReadBtn = document.getElementById('mark-alerts-read-btn');
        const contentPane = document.querySelector('.content');
        const toastStack = document.getElementById('toast-stack');

        // Modal controls
        const modalBackdrop = document.getElementById('lead-modal-backdrop');
        const modalTitle = document.getElementById('lead-modal-title');
        const modalBody = document.getElementById('lead-modal-body');
        const modalFooter = document.getElementById('lead-modal-footer');
        const modalCloseBtn = document.getElementById('lead-modal-close');

        const uiState = {
            activeModule: 'dashboard',
            dashQueueFilter: 'all',
            devTeamFilter: 'all',
            slaRange: '30d',
            slaPriority: 'all',
            slaTeam: 'all',
            slaCategory: 'all',
            auditPage: 1,
            alertsRead: false
        };

        if (session && session.displayName) {
            if (sidebarUserName) {
                sidebarUserName.textContent = session.displayName;
            }
            if (sidebarUserAvatar && session.initials) {
                sidebarUserAvatar.textContent = session.initials;
            }
            if (topbarUserAvatar && session.initials) {
                topbarUserAvatar.textContent = session.initials;
            }
            if (topbarRoleBadge && session.roleLabel) {
                topbarRoleBadge.textContent = session.roleLabel;
            }
        }

        function showToast(message, tone) {
            if (!toastStack) {
                return;
            }
            const toast = el('div', 'toast toast--' + (tone || 'success'));
            const msgSpan = el('span', '', message);
            const closeBtn = el('button', 'btn-kebab', '×');
            closeBtn.type = 'button';
            closeBtn.style.color = '#cbd5e1';
            closeBtn.setAttribute('aria-label', 'Dismiss notification');
            closeBtn.addEventListener('click', function () {
                toast.remove();
            });
            toast.appendChild(msgSpan);
            toast.appendChild(closeBtn);
            toastStack.appendChild(toast);
            window.setTimeout(function () {
                if (toast.parentNode) {
                    toast.remove();
                }
            }, 3600);
        }

        function closeAllPopovers() {
            if (accountMenuPopover) {
                accountMenuPopover.hidden = true;
            }
            if (sidebarUserBtn) {
                sidebarUserBtn.setAttribute('aria-expanded', 'false');
            }
            if (notifyPopover) {
                notifyPopover.hidden = true;
            }
            if (notifyBtn) {
                notifyBtn.setAttribute('aria-expanded', 'false');
            }
            if (searchResultsPopover) {
                searchResultsPopover.hidden = true;
            }
        }

        function openModal(title, bodyBuilder, footerBuilder) {
            if (!modalBackdrop || !modalTitle || !modalBody || !modalFooter) {
                return;
            }
            modalTitle.textContent = title;
            modalBody.textContent = '';
            modalFooter.textContent = '';
            if (typeof bodyBuilder === 'function') {
                bodyBuilder(modalBody);
            }
            if (typeof footerBuilder === 'function') {
                footerBuilder(modalFooter);
            }
            modalBackdrop.hidden = false;
            if (modalCloseBtn) {
                modalCloseBtn.focus();
            }
        }

        function closeModal() {
            if (modalBackdrop) {
                modalBackdrop.hidden = true;
            }
        }

        if (modalCloseBtn) {
            modalCloseBtn.addEventListener('click', closeModal);
        }
        if (modalBackdrop) {
            modalBackdrop.addEventListener('click', function (event) {
                if (event.target === modalBackdrop) {
                    closeModal();
                }
            });
        }

        function setSidebarOpen(isOpen) {
            if (!sidebar || !backdrop || !mobileMenuBtn) {
                return;
            }
            sidebar.classList.toggle('is-open', isOpen);
            backdrop.hidden = !isOpen;
            mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
        }

        function buildSelect(optionsList, currentValue, className, ariaLabel, onChange) {
            const select = el('select', className);
            select.setAttribute('aria-label', ariaLabel);
            optionsList.forEach(function (opt) {
                const optionEl = document.createElement('option');
                optionEl.value = opt.value;
                optionEl.textContent = opt.label;
                if (opt.value === currentValue) {
                    optionEl.selected = true;
                }
                select.appendChild(optionEl);
            });
            select.addEventListener('change', function () {
                onChange(select.value);
            });
            return select;
        }

        function getAssignableDevs(state) {
            return state.developers.filter(function (dev) {
                return dev.status !== 'Invited' && dev.status !== 'Out of Office';
            });
        }

        function updateTicketField(ticketId, field, value) {
            const state = Store.loadState();
            const ticket = state.tickets.find(function (t) {
                return t.id === ticketId;
            });
            if (!ticket) {
                return;
            }
            const previousValue = ticket[field];
            ticket[field] = value;

            if (field === 'assignee') {
                if (value) {
                    if (ticket.status === 'Unassigned') {
                        ticket.status = 'In Progress';
                    }
                    Store.appendAuditLog(state, {
                        actor: 'Lead Tech',
                        actorAvatar: 'LT',
                        actorClass: 'avatar--lead',
                        action: 'Ticket Assigned',
                        actionBadge: 'badge--primary',
                        target: ticket.id,
                        targetIsTicket: true,
                        details: 'Assigned ' + ticket.id + ' (' + ticket.title + ') to ' + value
                    });
                    showToast('Assigned ' + ticket.id + ' to ' + value, 'success');
                } else {
                    ticket.status = 'Unassigned';
                    showToast('Returned ' + ticket.id + ' to unassigned queue', 'warning');
                }
            } else if (field === 'priority' && previousValue !== value) {
                Store.appendAuditLog(state, {
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Priority Escalated',
                    actionBadge: value === 'Critical' ? 'badge--danger-solid' : 'badge--warning-solid',
                    target: ticket.id,
                    targetIsTicket: true,
                    details: 'Changed priority ' + previousValue + ' -> ' + value + ' on ' + ticket.id
                });
                showToast('Updated ' + ticket.id + ' priority to ' + value, 'success');
            } else if (field === 'category' && previousValue !== value) {
                Store.appendAuditLog(state, {
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Auto-Categorized',
                    actionBadge: 'badge--tertiary',
                    target: ticket.id,
                    targetIsTicket: true,
                    details: 'Updated category to ' + value + ' on ' + ticket.id
                });
                showToast('Updated ' + ticket.id + ' category to ' + value, 'success');
            }

            Store.saveState(state);
            renderAll();
        }

        function openTicketModal(ticketId) {
            const state = Store.loadState();
            const ticket = state.tickets.find(function (t) {
                return t.id === ticketId;
            });
            if (!ticket) {
                return;
            }

            let statusSelect;
            let prioritySelect;
            let categorySelect;
            let assigneeSelect;
            let noteInput;

            openModal(
                ticket.id + ' • ' + ticket.title,
                function (body) {
                    const metaRow = el('div', 'workspace-meta-badges');
                    metaRow.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                    metaRow.appendChild(el('span', statusBadgeClass(ticket.status), ticket.status));
                    metaRow.appendChild(el('span', 'tag-neutral', ticket.requester + ' • ' + (ticket.environment || 'Web')));
                    body.appendChild(metaRow);

                    body.appendChild(el('p', 'workspace-issue-desc', ticket.description || ticket.fixSummary || 'No details recorded.'));

                    const grid1 = el('div', 'field-row');
                    const gCat = el('div', 'field-group');
                    const lCat = el('label', 'field-label', 'Category');
                    lCat.setAttribute('for', 'modal-ticket-category');
                    categorySelect = buildSelect(
                        CATEGORIES.map(function (c) { return { value: c, label: c }; }),
                        ticket.category,
                        'field-control',
                        'Category',
                        function () {}
                    );
                    categorySelect.id = 'modal-ticket-category';
                    gCat.appendChild(lCat);
                    gCat.appendChild(categorySelect);

                    const gPri = el('div', 'field-group');
                    const lPri = el('label', 'field-label', 'Priority');
                    lPri.setAttribute('for', 'modal-ticket-priority');
                    prioritySelect = buildSelect(
                        PRIORITIES.map(function (p) { return { value: p, label: p }; }),
                        ticket.priority,
                        'field-control',
                        'Priority',
                        function () {}
                    );
                    prioritySelect.id = 'modal-ticket-priority';
                    gPri.appendChild(lPri);
                    gPri.appendChild(prioritySelect);
                    grid1.appendChild(gCat);
                    grid1.appendChild(gPri);
                    body.appendChild(grid1);

                    const grid2 = el('div', 'field-row');
                    const gStat = el('div', 'field-group');
                    const lStat = el('label', 'field-label', 'Status');
                    lStat.setAttribute('for', 'modal-ticket-status');
                    statusSelect = buildSelect(
                        STATUSES.map(function (s) { return { value: s, label: s }; }),
                        ticket.status,
                        'field-control',
                        'Status',
                        function () {}
                    );
                    statusSelect.id = 'modal-ticket-status';
                    gStat.appendChild(lStat);
                    gStat.appendChild(statusSelect);

                    const gAssign = el('div', 'field-group');
                    const lAssign = el('label', 'field-label', 'Assigned Developer');
                    lAssign.setAttribute('for', 'modal-ticket-assignee');
                    const devOpts = [{ value: '', label: 'Unassigned' }].concat(
                        getAssignableDevs(state).map(function (d) {
                            return { value: d.name, label: d.name + ' (' + d.specialty + ')' };
                        })
                    );
                    assigneeSelect = buildSelect(devOpts, ticket.assignee || '', 'field-control', 'Assignee', function () {});
                    assigneeSelect.id = 'modal-ticket-assignee';
                    gAssign.appendChild(lAssign);
                    gAssign.appendChild(assigneeSelect);
                    grid2.appendChild(gStat);
                    grid2.appendChild(gAssign);
                    body.appendChild(grid2);

                    const gNote = el('div', 'field-group');
                    const lNote = el('label', 'field-label', 'Lead Tech Handoff Note');
                    lNote.setAttribute('for', 'modal-ticket-note');
                    noteInput = el('textarea', 'field-textarea');
                    noteInput.id = 'modal-ticket-note';
                    noteInput.value = ticket.leadNote || '';
                    noteInput.placeholder = 'Add technical context or handoff instructions for the developer...';
                    gNote.appendChild(lNote);
                    gNote.appendChild(noteInput);
                    body.appendChild(gNote);

                    if (ticket.prUrl) {
                        const prNote = el('p', 'field-help', 'Pull Request: ' + ticket.prUrl);
                        body.appendChild(prNote);
                    }
                },
                function (footer) {
                    const cancelBtn = el('button', 'btn btn--outline', 'Cancel');
                    cancelBtn.type = 'button';
                    cancelBtn.addEventListener('click', closeModal);

                    const saveBtn = el('button', 'btn btn--primary', 'Save Changes');
                    saveBtn.type = 'button';
                    saveBtn.addEventListener('click', function () {
                        const freshState = Store.loadState();
                        const target = freshState.tickets.find(function (item) {
                            return item.id === ticket.id;
                        });
                        if (!target) {
                            closeModal();
                            return;
                        }
                        const oldStatus = target.status;
                        target.category = categorySelect.value;
                        target.priority = prioritySelect.value;
                        target.status = statusSelect.value;
                        target.assignee = assigneeSelect.value;
                        target.leadNote = noteInput.value.trim();

                        if (target.assignee && target.status === 'Unassigned') {
                            target.status = 'In Progress';
                        }
                        if (target.status === 'Resolved' && oldStatus !== 'Resolved') {
                            target.slaLabel = 'Met';
                            target.overdue = false;
                            target.resolvedDate = 'Jun 8, 2024';
                            target.timeframe = 'This Month';
                        }

                        Store.appendAuditLog(freshState, {
                            actor: 'Lead Tech',
                            actorAvatar: 'LT',
                            actorClass: 'avatar--lead',
                            action: target.status === 'Resolved' ? 'Status Resolved' : 'Ticket Assigned',
                            actionBadge: target.status === 'Resolved' ? 'badge--success-solid' : 'badge--primary',
                            target: target.id,
                            targetIsTicket: true,
                            details:
                                'Updated ' +
                                target.id +
                                ' [' +
                                target.status +
                                ', ' +
                                target.priority +
                                (target.assignee ? ', ' + target.assignee : '') +
                                ']'
                        });

                        Store.saveState(freshState);
                        closeModal();
                        showToast('Saved updates to ' + target.id, 'success');
                        renderAll();
                    });

                    footer.appendChild(cancelBtn);
                    footer.appendChild(saveBtn);
                }
            );
        }

        function openCreateTicketModal() {
            let titleInput;
            let requesterInput;
            let envInput;
            let catSelect;
            let priSelect;
            let assigneeSelect;
            let descInput;
            let errText;

            const state = Store.loadState();

            openModal(
                'Create New Support Ticket',
                function (body) {
                    errText = el('p', 'text-danger', '');
                    errText.hidden = true;
                    body.appendChild(errText);

                    const gTitle = el('div', 'field-group');
                    const lTitle = el('label', 'field-label', 'Issue Subject');
                    lTitle.setAttribute('for', 'new-ticket-title');
                    titleInput = el('input', 'field-control');
                    titleInput.id = 'new-ticket-title';
                    titleInput.type = 'text';
                    titleInput.placeholder = 'e.g., Webhook signature verification timeout';
                    gTitle.appendChild(lTitle);
                    gTitle.appendChild(titleInput);
                    body.appendChild(gTitle);

                    const row1 = el('div', 'field-row');
                    const gReq = el('div', 'field-group');
                    const lReq = el('label', 'field-label', 'Requester Email');
                    lReq.setAttribute('for', 'new-ticket-requester');
                    requesterInput = el('input', 'field-control');
                    requesterInput.id = 'new-ticket-requester';
                    requesterInput.type = 'email';
                    requesterInput.placeholder = 'user@company.com';
                    gReq.appendChild(lReq);
                    gReq.appendChild(requesterInput);

                    const gEnv = el('div', 'field-group');
                    const lEnv = el('label', 'field-label', 'Environment');
                    lEnv.setAttribute('for', 'new-ticket-env');
                    envInput = el('input', 'field-control');
                    envInput.id = 'new-ticket-env';
                    envInput.type = 'text';
                    envInput.placeholder = 'e.g., Chrome / macOS';
                    gEnv.appendChild(lEnv);
                    gEnv.appendChild(envInput);
                    row1.appendChild(gReq);
                    row1.appendChild(gEnv);
                    body.appendChild(row1);

                    const row2 = el('div', 'field-row');
                    const gCat = el('div', 'field-group');
                    const lCat = el('label', 'field-label', 'Category');
                    lCat.setAttribute('for', 'new-ticket-cat');
                    catSelect = buildSelect(
                        CATEGORIES.map(function (c) { return { value: c, label: c }; }),
                        'Auth',
                        'field-control',
                        'Category',
                        function () {}
                    );
                    catSelect.id = 'new-ticket-cat';
                    gCat.appendChild(lCat);
                    gCat.appendChild(catSelect);

                    const gPri = el('div', 'field-group');
                    const lPri = el('label', 'field-label', 'Priority');
                    lPri.setAttribute('for', 'new-ticket-pri');
                    priSelect = buildSelect(
                        PRIORITIES.map(function (p) { return { value: p, label: p }; }),
                        'High',
                        'field-control',
                        'Priority',
                        function () {}
                    );
                    priSelect.id = 'new-ticket-pri';
                    gPri.appendChild(lPri);
                    gPri.appendChild(priSelect);
                    row2.appendChild(gCat);
                    row2.appendChild(gPri);
                    body.appendChild(row2);

                    const gAssign = el('div', 'field-group');
                    const lAssign = el('label', 'field-label', 'Initial Assignee');
                    lAssign.setAttribute('for', 'new-ticket-assignee');
                    const devOpts = [{ value: '', label: 'Leave Unassigned (Triage Queue)' }].concat(
                        getAssignableDevs(state).map(function (d) {
                            return { value: d.name, label: d.name + ' (' + d.specialty + ')' };
                        })
                    );
                    assigneeSelect = buildSelect(devOpts, '', 'field-control', 'Initial Assignee', function () {});
                    assigneeSelect.id = 'new-ticket-assignee';
                    gAssign.appendChild(lAssign);
                    gAssign.appendChild(assigneeSelect);
                    body.appendChild(gAssign);

                    const gDesc = el('div', 'field-group');
                    const lDesc = el('label', 'field-label', 'Description');
                    lDesc.setAttribute('for', 'new-ticket-desc');
                    descInput = el('textarea', 'field-textarea');
                    descInput.id = 'new-ticket-desc';
                    descInput.placeholder = 'Describe reproduction steps, impact, and error logs...';
                    gDesc.appendChild(lDesc);
                    gDesc.appendChild(descInput);
                    body.appendChild(gDesc);
                },
                function (footer) {
                    const cancelBtn = el('button', 'btn btn--outline', 'Cancel');
                    cancelBtn.type = 'button';
                    cancelBtn.addEventListener('click', closeModal);

                    const createBtn = el('button', 'btn btn--primary', 'Create Ticket');
                    createBtn.type = 'button';
                    createBtn.addEventListener('click', function () {
                        const title = titleInput.value.trim();
                        const requester = requesterInput.value.trim();
                        if (title.length < 4) {
                            errText.textContent = 'Enter a descriptive subject (at least 4 characters).';
                            errText.hidden = false;
                            titleInput.focus();
                            return;
                        }
                        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requester)) {
                            errText.textContent = 'Enter a valid requester email address.';
                            errText.hidden = false;
                            requesterInput.focus();
                            return;
                        }

                        const freshState = Store.loadState();
                        const numericIds = freshState.tickets.map(function (t) {
                            return parseInt(t.id.replace('TCK-', ''), 10) || 1000;
                        });
                        const nextNum = Math.max.apply(null, numericIds) + 1;
                        const newId = 'TCK-' + nextNum;
                        const pri = priSelect.value;
                        const assignee = assigneeSelect.value;
                        const slaMins = pri === 'Critical' ? 120 : pri === 'High' ? 240 : pri === 'Medium' ? 1440 : 2880;
                        const slaText = pri === 'Critical' ? '2h 00m left' : pri === 'High' ? '4h 00m left' : pri === 'Medium' ? '24h left' : '48h left';

                        freshState.tickets.unshift({
                            id: newId,
                            title: title,
                            requester: requester,
                            environment: envInput.value.trim() || 'Web Browser',
                            category: catSelect.value,
                            priority: pri,
                            status: assignee ? 'In Progress' : 'Unassigned',
                            assignee: assignee,
                            slaMinutesLeft: slaMins,
                            slaLabel: slaText,
                            overdue: false,
                            reopened: false,
                            description: descInput.value.trim() || 'Logged via Lead Engine Ticket Registry.',
                            leadNote: '',
                            progressNote: '',
                            prUrl: '',
                            createdAt: Store.formatNowTimestamp()
                        });

                        Store.appendAuditLog(freshState, {
                            actor: 'Lead Tech',
                            actorAvatar: 'LT',
                            actorClass: 'avatar--lead',
                            action: assignee ? 'Ticket Assigned' : 'Ticket Created',
                            actionBadge: 'badge--primary',
                            target: newId,
                            targetIsTicket: true,
                            details: 'Created ' + newId + ' (' + title + ')' + (assignee ? ' assigned to ' + assignee : ' in Triage Queue')
                        });

                        Store.saveState(freshState);
                        closeModal();
                        showToast('Created ticket ' + newId, 'success');
                        renderAll();
                    });

                    footer.appendChild(cancelBtn);
                    footer.appendChild(createBtn);
                }
            );
        }

        function openDevTicketsModal(devId) {
            const state = Store.loadState();
            const dev = state.developers.find(function (d) {
                return d.id === devId;
            });
            if (!dev) {
                return;
            }
            const assigned = state.tickets.filter(function (t) {
                return t.assignee === dev.name && t.status !== 'Resolved';
            });

            openModal(
                dev.name + ' • Assigned Workload',
                function (body) {
                    const summary = el(
                        'p',
                        'page-subtitle',
                        dev.specialty + ' • ' + assigned.length + ' / ' + dev.maxCapacity + ' active tickets • Status: ' + dev.status
                    );
                    body.appendChild(summary);

                    if (!assigned.length) {
                        body.appendChild(el('p', 'field-help', 'No active tickets currently assigned to ' + dev.name + '.'));
                    } else {
                        const list = el('div', 'stack-col');
                        assigned.forEach(function (t) {
                            const row = el('div', 'portfolio-item');
                            const left = el('div');
                            left.appendChild(el('div', 'cell-primary', t.id + ' — ' + t.title));
                            left.appendChild(el('div', 'cell-secondary', t.category + ' • ' + t.status + ' • ' + t.slaLabel));
                            const openBtn = el('button', 'btn btn--outline btn--xs', 'Inspect');
                            openBtn.type = 'button';
                            openBtn.addEventListener('click', function () {
                                openTicketModal(t.id);
                            });
                            row.appendChild(left);
                            row.appendChild(openBtn);
                            list.appendChild(row);
                        });
                        body.appendChild(list);
                    }
                },
                function (footer) {
                    const toggleStatusBtn = el(
                        'button',
                        'btn btn--outline',
                        dev.status === 'Out of Office' ? 'Set Active' : 'Mark Out of Office'
                    );
                    toggleStatusBtn.type = 'button';
                    toggleStatusBtn.addEventListener('click', function () {
                        const freshState = Store.loadState();
                        const targetDev = freshState.developers.find(function (d) {
                            return d.id === dev.id;
                        });
                        if (targetDev) {
                            if (targetDev.status === 'Out of Office') {
                                targetDev.status = 'Active';
                                targetDev.dutyStatus = 'Available';
                                targetDev.statusNote = '';
                            } else {
                                targetDev.status = 'Out of Office';
                                targetDev.dutyStatus = 'Out of Office';
                                targetDev.statusNote = 'Returns tomorrow';
                            }
                            Store.appendAuditLog(freshState, {
                                actor: 'Lead Tech',
                                actorAvatar: 'LT',
                                actorClass: 'avatar--lead',
                                action: 'Account Updated',
                                actionBadge: 'badge--warning-solid',
                                target: targetDev.email,
                                targetIsTicket: false,
                                details: 'Set ' + targetDev.name + ' status to ' + targetDev.status
                            });
                            Store.saveState(freshState);
                            closeModal();
                            showToast(targetDev.name + ' marked as ' + targetDev.status, 'success');
                            renderAll();
                        }
                    });

                    const closeBtn = el('button', 'btn btn--primary', 'Done');
                    closeBtn.type = 'button';
                    closeBtn.addEventListener('click', closeModal);

                    footer.appendChild(toggleStatusBtn);
                    footer.appendChild(closeBtn);
                }
            );
        }

        function openSlaSettingsModal() {
            const state = Store.loadState();
            let critInput;
            let highInput;
            let medInput;
            let lowInput;
            let targetInput;

            openModal(
                'SLA Policy & Target Thresholds',
                function (body) {
                    const row1 = el('div', 'field-row');
                    const g1 = el('div', 'field-group');
                    const l1 = el('label', 'field-label', 'Critical Target (hours)');
                    l1.setAttribute('for', 'sla-set-crit');
                    critInput = el('input', 'field-control');
                    critInput.id = 'sla-set-crit';
                    critInput.type = 'number';
                    critInput.min = '1';
                    critInput.value = String(state.slaSettings.criticalHours);
                    g1.appendChild(l1);
                    g1.appendChild(critInput);

                    const g2 = el('div', 'field-group');
                    const l2 = el('label', 'field-label', 'High Target (hours)');
                    l2.setAttribute('for', 'sla-set-high');
                    highInput = el('input', 'field-control');
                    highInput.id = 'sla-set-high';
                    highInput.type = 'number';
                    highInput.min = '1';
                    highInput.value = String(state.slaSettings.highHours);
                    g2.appendChild(l2);
                    g2.appendChild(highInput);
                    row1.appendChild(g1);
                    row1.appendChild(g2);
                    body.appendChild(row1);

                    const row2 = el('div', 'field-row');
                    const g3 = el('div', 'field-group');
                    const l3 = el('label', 'field-label', 'Medium Target (hours)');
                    l3.setAttribute('for', 'sla-set-med');
                    medInput = el('input', 'field-control');
                    medInput.id = 'sla-set-med';
                    medInput.type = 'number';
                    medInput.min = '1';
                    medInput.value = String(state.slaSettings.mediumHours);
                    g3.appendChild(l3);
                    g3.appendChild(medInput);

                    const g4 = el('div', 'field-group');
                    const l4 = el('label', 'field-label', 'Low Target (hours)');
                    l4.setAttribute('for', 'sla-set-low');
                    lowInput = el('input', 'field-control');
                    lowInput.id = 'sla-set-low';
                    lowInput.type = 'number';
                    lowInput.min = '1';
                    lowInput.value = String(state.slaSettings.lowHours);
                    g4.appendChild(l4);
                    g4.appendChild(lowInput);
                    row2.appendChild(g3);
                    row2.appendChild(g4);
                    body.appendChild(row2);

                    const g5 = el('div', 'field-group');
                    const l5 = el('label', 'field-label', 'Overall Compliance Goal (%)');
                    l5.setAttribute('for', 'sla-set-goal');
                    targetInput = el('input', 'field-control');
                    targetInput.id = 'sla-set-goal';
                    targetInput.type = 'number';
                    targetInput.min = '50';
                    targetInput.max = '100';
                    targetInput.value = String(state.slaSettings.targetCompliance);
                    g5.appendChild(l5);
                    g5.appendChild(targetInput);
                    body.appendChild(g5);
                },
                function (footer) {
                    const cancelBtn = el('button', 'btn btn--outline', 'Cancel');
                    cancelBtn.type = 'button';
                    cancelBtn.addEventListener('click', closeModal);

                    const saveBtn = el('button', 'btn btn--primary', 'Save SLA Policy');
                    saveBtn.type = 'button';
                    saveBtn.addEventListener('click', function () {
                        const freshState = Store.loadState();
                        freshState.slaSettings = {
                            criticalHours: Math.max(1, parseInt(critInput.value, 10) || 2),
                            highHours: Math.max(1, parseInt(highInput.value, 10) || 4),
                            mediumHours: Math.max(1, parseInt(medInput.value, 10) || 24),
                            lowHours: Math.max(1, parseInt(lowInput.value, 10) || 48),
                            targetCompliance: Math.min(100, Math.max(50, parseInt(targetInput.value, 10) || 95))
                        };
                        Store.appendAuditLog(freshState, {
                            actor: 'Lead Tech',
                            actorAvatar: 'LT',
                            actorClass: 'avatar--lead',
                            action: 'SLA Policy Updated',
                            actionBadge: 'badge--tertiary',
                            target: 'SLA Config',
                            targetIsTicket: false,
                            details: 'Updated SLA compliance goal to ' + freshState.slaSettings.targetCompliance + '%'
                        });
                        Store.saveState(freshState);
                        closeModal();
                        showToast('SLA thresholds updated', 'success');
                        renderAll();
                    });

                    footer.appendChild(cancelBtn);
                    footer.appendChild(saveBtn);
                }
            );
        }

        function renderDashboardModule(state) {
            const openTickets = state.tickets.filter(function (t) { return t.status !== 'Resolved'; });
            const unassigned = openTickets.filter(function (t) { return !t.assignee || t.status === 'Unassigned'; });
            const critical = openTickets.filter(function (t) { return t.priority === 'Critical'; });
            const overdueOrRisk = openTickets.filter(function (t) { return t.overdue || t.slaMinutesLeft <= 90; });
            const reopened = openTickets.filter(function (t) { return t.reopened; });
            const resolved = state.tickets.filter(function (t) { return t.status === 'Resolved'; });

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = String(val);
                }
            };
            setTxt('kpi-triage-count', unassigned.length);
            setTxt('kpi-critical-count', critical.length);
            setTxt('kpi-overdue-count', overdueOrRisk.length);
            setTxt('kpi-resolved-count', resolved.length);
            setTxt('nav-triage-count', unassigned.length);

            // Update pill tab counts
            const tabCounts = {
                all: openTickets.length,
                'to-assign': unassigned.length,
                critical: critical.length,
                overdue: overdueOrRisk.length,
                reopened: reopened.length
            };
            const tabLabels = {
                all: 'All',
                'to-assign': 'To Assign',
                critical: 'Critical',
                overdue: 'Overdue',
                reopened: 'Reopened'
            };
            document.querySelectorAll('#dash-queue-tabs .pill-tab').forEach(function (tab) {
                const key = tab.dataset.filter;
                const active = key === uiState.dashQueueFilter;
                tab.classList.toggle('is-active', active);
                tab.setAttribute('aria-selected', String(active));
                tab.textContent = tabLabels[key] + ' (' + (tabCounts[key] || 0) + ')';
            });

            // Filter rows
            const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
            let filtered = openTickets;
            if (uiState.dashQueueFilter === 'to-assign') {
                filtered = unassigned;
            } else if (uiState.dashQueueFilter === 'critical') {
                filtered = critical;
            } else if (uiState.dashQueueFilter === 'overdue') {
                filtered = overdueOrRisk;
            } else if (uiState.dashQueueFilter === 'reopened') {
                filtered = reopened;
            }
            if (query) {
                filtered = filtered.filter(function (t) {
                    return (
                        t.id.toLowerCase().includes(query) ||
                        t.title.toLowerCase().includes(query) ||
                        t.requester.toLowerCase().includes(query) ||
                        (t.assignee || '').toLowerCase().includes(query)
                    );
                });
            }

            const tbody = document.getElementById('dash-queue-tbody');
            if (tbody) {
                tbody.textContent = '';
                const visible = filtered.slice(0, 6);
                if (!visible.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'No tickets match the current queue filter.');
                    td.colSpan = 7;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    const devOptions = [{ value: '', label: 'Unassigned' }].concat(
                        getAssignableDevs(state).map(function (d) {
                            return { value: d.name, label: d.name };
                        })
                    );
                    visible.forEach(function (ticket) {
                        const tr = el('tr');
                        tr.appendChild(el('td', 'cell-mono', ticket.id));

                        const issueTd = el('td');
                        issueTd.appendChild(el('div', 'cell-primary', ticket.title));
                        issueTd.appendChild(el('div', 'cell-secondary', ticket.requester));
                        tr.appendChild(issueTd);

                        const catTd = el('td');
                        catTd.appendChild(
                            buildSelect(
                                CATEGORIES.map(function (c) { return { value: c, label: 'Cat: ' + c }; }),
                                ticket.category,
                                'table-select table-select--subtle',
                                'Category for ' + ticket.id,
                                function (val) { updateTicketField(ticket.id, 'category', val); }
                            )
                        );
                        tr.appendChild(catTd);

                        const priTd = el('td');
                        priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                        tr.appendChild(priTd);

                        const assignTd = el('td');
                        assignTd.appendChild(
                            buildSelect(
                                devOptions,
                                ticket.assignee || '',
                                'table-select',
                                'Assignee for ' + ticket.id,
                                function (val) { updateTicketField(ticket.id, 'assignee', val); }
                            )
                        );
                        tr.appendChild(assignTd);

                        tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                        const actTd = el('td');
                        const viewBtn = el('button', 'btn btn--outline btn--xs', 'View');
                        viewBtn.type = 'button';
                        viewBtn.addEventListener('click', function () {
                            openTicketModal(ticket.id);
                        });
                        actTd.appendChild(viewBtn);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            // Capacity list
            const capList = document.getElementById('dash-capacity-list');
            if (capList) {
                capList.textContent = '';
                state.developers.slice(0, 4).forEach(function (dev) {
                    const activeCount = Store.getActiveTicketCountForDev(state, dev.name);
                    const pct = Math.min(100, Math.round((activeCount / dev.maxCapacity) * 100));
                    const fillTone = pct >= 95 ? 'danger' : pct >= 75 ? 'warning' : 'success';

                    const li = el('li', 'capacity-item');
                    const userWrap = el('div', 'capacity-item__user');
                    userWrap.appendChild(el('span', 'avatar ' + dev.avatarClass, dev.initials));
                    const nameBox = el('div');
                    nameBox.appendChild(el('div', 'cell-primary', dev.name));
                    nameBox.appendChild(el('div', 'cell-secondary', dev.specialty));
                    userWrap.appendChild(nameBox);

                    const meter = el('div', 'capacity-item__meter');
                    meter.appendChild(el('span', 'meter-label', activeCount + '/' + dev.maxCapacity + ' active'));
                    const track = el('div', 'progress-track');
                    const fill = el('span', 'progress-fill progress-fill--' + fillTone);
                    fill.style.width = pct + '%';
                    track.appendChild(fill);
                    meter.appendChild(track);

                    const badge = el('span', 'badge badge--success-soft', dev.status === 'Out of Office' ? 'OOO' : 'Active');
                    li.appendChild(userWrap);
                    li.appendChild(meter);
                    li.appendChild(badge);
                    capList.appendChild(li);
                });
            }

            // Escalations & blockers
            const escList = document.getElementById('dash-escalations-list');
            if (escList) {
                escList.textContent = '';
                const blockers = state.tickets.filter(function (t) {
                    return t.status === 'Blocked' || (t.overdue && t.status !== 'Resolved');
                });
                if (!blockers.length) {
                    escList.appendChild(el('p', 'field-help', 'No active escalations or blockers.'));
                } else {
                    blockers.slice(0, 3).forEach(function (b) {
                        const card = el('button', 'escalation-item');
                        card.type = 'button';
                        card.style.borderTop = '0';
                        card.style.borderRight = '0';
                        card.style.borderBottom = '0';
                        card.style.textAlign = 'left';
                        card.style.cursor = 'pointer';
                        card.style.width = '100%';
                        card.appendChild(el('div', 'cell-primary', b.id));
                        card.appendChild(
                            el('div', 'cell-secondary', b.status + ' • ' + (b.leadNote || b.title))
                        );
                        card.addEventListener('click', function () {
                            openTicketModal(b.id);
                        });
                        escList.appendChild(card);
                    });
                }
            }
        }

        function renderTicketsModule(state) {
            const total = state.tickets.length;
            const active = state.tickets.filter(function (t) {
                return t.status !== 'Resolved' && t.status !== 'Unassigned';
            }).length;
            const unassigned = state.tickets.filter(function (t) {
                return !t.assignee || t.status === 'Unassigned';
            }).length;
            const resolved = state.tickets.filter(function (t) {
                return t.status === 'Resolved';
            }).length;

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = String(val);
                }
            };
            setTxt('tickets-kpi-total', total);
            setTxt('tickets-kpi-active', active);
            setTxt('tickets-kpi-unassigned', unassigned);
            setTxt('tickets-kpi-resolved', resolved);

            const statusFilter = (document.getElementById('tickets-filter-status') || {}).value || 'all';
            const priorityFilter = (document.getElementById('tickets-filter-priority') || {}).value || 'all';
            const categoryFilter = (document.getElementById('tickets-filter-category') || {}).value || 'all';
            const localQuery = ((document.getElementById('tickets-search-input') || {}).value || '').trim().toLowerCase();
            const globalQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const query = localQuery || globalQuery;

            const filtered = state.tickets.filter(function (t) {
                if (statusFilter !== 'all' && t.status !== statusFilter) {
                    return false;
                }
                if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
                    return false;
                }
                if (categoryFilter !== 'all' && t.category !== categoryFilter) {
                    return false;
                }
                if (query) {
                    const hay = (t.id + ' ' + t.title + ' ' + t.requester + ' ' + t.category + ' ' + (t.assignee || '')).toLowerCase();
                    if (!hay.includes(query)) {
                        return false;
                    }
                }
                return true;
            });

            const tbody = document.getElementById('tickets-registry-tbody');
            if (!tbody) {
                return;
            }
            tbody.textContent = '';

            if (!filtered.length) {
                const tr = el('tr');
                const td = el('td', 'empty-row-cell', 'No tickets match your selected filters.');
                td.colSpan = 8;
                tr.appendChild(td);
                tbody.appendChild(tr);
                return;
            }

            const devOptions = [{ value: '', label: 'Unassigned' }].concat(
                getAssignableDevs(state).map(function (d) {
                    return { value: d.name, label: d.name };
                })
            );

            filtered.forEach(function (ticket) {
                const tr = el('tr');
                tr.appendChild(el('td', 'cell-mono', ticket.id));

                const issueTd = el('td');
                issueTd.appendChild(el('div', 'cell-primary', ticket.title));
                issueTd.appendChild(el('div', 'cell-secondary', ticket.requester + ' • ' + (ticket.environment || 'Web')));
                tr.appendChild(issueTd);

                tr.appendChild(el('td', '', ticket.category));

                const priTd = el('td');
                priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                tr.appendChild(priTd);

                const statTd = el('td');
                statTd.appendChild(el('span', statusBadgeClass(ticket.status), ticket.status));
                tr.appendChild(statTd);

                const assignTd = el('td');
                if (ticket.status === 'Resolved') {
                    assignTd.appendChild(el('span', 'text-muted', ticket.assignee || '—'));
                } else {
                    assignTd.appendChild(
                        buildSelect(
                            devOptions,
                            ticket.assignee || '',
                            'table-select',
                            'Assignee for ' + ticket.id,
                            function (val) { updateTicketField(ticket.id, 'assignee', val); }
                        )
                    );
                }
                tr.appendChild(assignTd);

                tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                const actTd = el('td');
                const viewBtn = el('button', 'btn btn--outline btn--xs', 'View');
                viewBtn.type = 'button';
                viewBtn.addEventListener('click', function () {
                    openTicketModal(ticket.id);
                });
                actTd.appendChild(viewBtn);
                tr.appendChild(actTd);

                tbody.appendChild(tr);
            });
        }

        function renderTriageModule(state) {
            const triageTickets = state.tickets.filter(function (t) {
                return t.status === 'Unassigned' || t.status === 'Blocked' || t.reopened;
            });
            const unassignedOnly = state.tickets.filter(function (t) {
                return !t.assignee || t.status === 'Unassigned';
            });
            const blockedCount = state.tickets.filter(function (t) {
                return t.status === 'Blocked';
            }).length;
            const reopenedCount = state.tickets.filter(function (t) {
                return t.reopened && t.status !== 'Resolved';
            }).length;

            const activeDevs = getAssignableDevs(state);
            const openSlots = activeDevs.reduce(function (sum, dev) {
                const used = Store.getActiveTicketCountForDev(state, dev.name);
                return sum + Math.max(0, dev.maxCapacity - used);
            }, 0);

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = String(val);
                }
            };
            setTxt('triage-kpi-unassigned', unassignedOnly.length);
            setTxt('triage-kpi-blocked', blockedCount);
            setTxt('triage-kpi-reopened', reopenedCount);
            setTxt('triage-kpi-slots', openSlots);

            const tbody = document.getElementById('triage-queue-tbody');
            if (tbody) {
                tbody.textContent = '';
                if (!triageTickets.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'Intake queue is clear — all tickets are assigned.');
                    td.colSpan = 7;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    const devOptions = [{ value: '', label: 'Select Dev...' }].concat(
                        activeDevs.map(function (d) {
                            const used = Store.getActiveTicketCountForDev(state, d.name);
                            return { value: d.name, label: d.name + ' (' + used + '/' + d.maxCapacity + ')' };
                        })
                    );
                    triageTickets.forEach(function (ticket) {
                        const tr = el('tr');
                        tr.appendChild(el('td', 'cell-mono', ticket.id));

                        const issueTd = el('td');
                        issueTd.appendChild(el('div', 'cell-primary', ticket.title));
                        issueTd.appendChild(
                            el('div', 'cell-secondary', ticket.requester + (ticket.reopened ? ' • Reopened' : ''))
                        );
                        tr.appendChild(issueTd);

                        const catTd = el('td');
                        catTd.appendChild(
                            buildSelect(
                                CATEGORIES.map(function (c) { return { value: c, label: c }; }),
                                ticket.category,
                                'table-select table-select--subtle',
                                'Category for ' + ticket.id,
                                function (val) { updateTicketField(ticket.id, 'category', val); }
                            )
                        );
                        tr.appendChild(catTd);

                        const priTd = el('td');
                        priTd.appendChild(
                            buildSelect(
                                PRIORITIES.map(function (p) { return { value: p, label: p }; }),
                                ticket.priority,
                                'table-select',
                                'Priority for ' + ticket.id,
                                function (val) { updateTicketField(ticket.id, 'priority', val); }
                            )
                        );
                        tr.appendChild(priTd);

                        const assignTd = el('td');
                        assignTd.appendChild(
                            buildSelect(
                                devOptions,
                                ticket.assignee || '',
                                'table-select',
                                'Assign developer for ' + ticket.id,
                                function (val) { updateTicketField(ticket.id, 'assignee', val); }
                            )
                        );
                        tr.appendChild(assignTd);

                        tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                        const actTd = el('td');
                        const inspectBtn = el('button', 'btn btn--outline btn--xs', 'Inspect');
                        inspectBtn.type = 'button';
                        inspectBtn.addEventListener('click', function () {
                            openTicketModal(ticket.id);
                        });
                        actTd.appendChild(inspectBtn);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            const advisorList = document.getElementById('triage-advisor-list');
            if (advisorList) {
                advisorList.textContent = '';
                activeDevs.forEach(function (dev) {
                    const activeCount = Store.getActiveTicketCountForDev(state, dev.name);
                    const pct = Math.min(100, Math.round((activeCount / dev.maxCapacity) * 100));
                    const tone = pct >= 95 ? 'danger' : pct >= 75 ? 'warning' : 'success';
                    const li = el('li', 'capacity-item');

                    const userWrap = el('div', 'capacity-item__user');
                    userWrap.appendChild(el('span', 'avatar ' + dev.avatarClass, dev.initials));
                    const info = el('div');
                    info.appendChild(el('div', 'cell-primary', dev.name));
                    info.appendChild(el('div', 'cell-secondary', dev.specialty));
                    userWrap.appendChild(info);

                    const meter = el('div', 'capacity-item__meter');
                    meter.appendChild(el('span', 'meter-label', activeCount + '/' + dev.maxCapacity + ' slots'));
                    const track = el('div', 'progress-track');
                    const fill = el('span', 'progress-fill progress-fill--' + tone);
                    fill.style.width = pct + '%';
                    track.appendChild(fill);
                    meter.appendChild(track);

                    const assignTopBtn = el('button', 'btn btn--outline btn--xs', 'Assign Next');
                    assignTopBtn.type = 'button';
                    assignTopBtn.disabled = unassignedOnly.length === 0 || activeCount >= dev.maxCapacity;
                    assignTopBtn.addEventListener('click', function () {
                        if (unassignedOnly.length) {
                            updateTicketField(unassignedOnly[0].id, 'assignee', dev.name);
                        }
                    });

                    li.appendChild(userWrap);
                    li.appendChild(meter);
                    li.appendChild(assignTopBtn);
                    advisorList.appendChild(li);
                });
            }
        }

        function renderDevTeamModule(state) {
            const counts = {
                all: state.developers.length,
                Active: 0,
                'At Capacity': 0,
                'Out of Office': 0,
                Invited: 0
            };

            state.developers.forEach(function (dev) {
                const activeCount = Store.getActiveTicketCountForDev(state, dev.name);
                if (dev.status === 'Invited') {
                    counts.Invited += 1;
                } else if (dev.status === 'Out of Office') {
                    counts['Out of Office'] += 1;
                } else if (activeCount >= dev.maxCapacity || dev.status === 'At Capacity') {
                    counts['At Capacity'] += 1;
                } else {
                    counts.Active += 1;
                }
            });

            const labels = {
                all: 'All Members',
                Active: 'Available',
                'At Capacity': 'At Capacity',
                'Out of Office': 'Out of Office',
                Invited: 'Pending Invites'
            };

            document.querySelectorAll('#devteam-filter-tabs .seg-tab').forEach(function (tab) {
                const key = tab.dataset.status;
                const isActive = key === uiState.devTeamFilter;
                tab.classList.toggle('is-active', isActive);
                tab.setAttribute('aria-selected', String(isActive));
                tab.textContent = labels[key] + ' (' + (counts[key] || 0) + ')';
            });

            const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const filtered = state.developers.filter(function (dev) {
                const activeCount = Store.getActiveTicketCountForDev(state, dev.name);
                const effectiveStatus =
                    dev.status === 'Invited' || dev.status === 'Out of Office'
                        ? dev.status
                        : activeCount >= dev.maxCapacity
                          ? 'At Capacity'
                          : 'Active';

                if (uiState.devTeamFilter !== 'all' && effectiveStatus !== uiState.devTeamFilter) {
                    return false;
                }
                if (query) {
                    const hay = (dev.name + ' ' + dev.email + ' ' + dev.specialty).toLowerCase();
                    if (!hay.includes(query)) {
                        return false;
                    }
                }
                return true;
            });

            const tbody = document.getElementById('devteam-roster-tbody');
            if (tbody) {
                tbody.textContent = '';
                if (!filtered.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'No team members match this filter.');
                    td.colSpan = 7;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    filtered.forEach(function (dev) {
                        const activeCount = Store.getActiveTicketCountForDev(state, dev.name);
                        const critCount = Store.getCriticalTicketCountForDev(state, dev.name);
                        const pct = dev.maxCapacity ? Math.min(100, Math.round((activeCount / dev.maxCapacity) * 100)) : 0;
                        const effectiveStatus =
                            dev.status === 'Invited' || dev.status === 'Out of Office'
                                ? dev.status
                                : activeCount >= dev.maxCapacity
                                  ? 'At Capacity'
                                  : 'Active';

                        const tr = el('tr');

                        const engTd = el('td');
                        const uCell = el('div', 'user-cell');
                        uCell.appendChild(el('span', 'avatar ' + dev.avatarClass, dev.initials));
                        const uMeta = el('div');
                        uMeta.appendChild(el('div', 'cell-primary', dev.name));
                        uMeta.appendChild(el('div', 'cell-secondary', dev.email));
                        uCell.appendChild(uMeta);
                        engTd.appendChild(uCell);
                        tr.appendChild(engTd);

                        const specTd = el('td');
                        specTd.appendChild(el('span', 'tag-neutral', dev.specialty));
                        tr.appendChild(specTd);

                        const loadTd = el('td');
                        if (effectiveStatus === 'Invited') {
                            loadTd.className = 'text-muted';
                            loadTd.textContent = 'Pending Invite';
                        } else if (effectiveStatus === 'Out of Office') {
                            loadTd.className = 'text-muted';
                            loadTd.textContent = '—';
                        } else {
                            const loadBox = el('div', 'load-cell');
                            loadBox.appendChild(el('span', 'load-cell__text', activeCount + ' / ' + dev.maxCapacity + ' tickets active'));
                            const loadRow = el('div', 'load-cell__row');
                            const track = el('div', 'progress-track');
                            const tone = pct >= 95 ? 'danger' : pct >= 75 ? 'warning' : pct === 0 ? 'neutral' : 'success';
                            const fill = el('span', 'progress-fill progress-fill--' + tone);
                            fill.style.width = pct + '%';
                            track.appendChild(fill);
                            loadRow.appendChild(track);
                            loadRow.appendChild(el('span', 'load-cell__pct', pct + '%'));
                            loadBox.appendChild(loadRow);
                            loadTd.appendChild(loadBox);
                        }
                        tr.appendChild(loadTd);

                        const critTd = el('td');
                        if (effectiveStatus === 'Invited' || effectiveStatus === 'Out of Office') {
                            critTd.className = 'text-muted';
                            critTd.textContent = '—';
                        } else {
                            critTd.appendChild(el('span', 'badge badge--danger-soft', critCount + ' Critical'));
                        }
                        tr.appendChild(critTd);

                        const slaTd = el('td', effectiveStatus === 'Invited' ? 'text-muted' : 'text-medium');
                        slaTd.textContent = dev.slaRate !== null ? dev.slaRate.toFixed(1) + '% on-time' : '—';
                        tr.appendChild(slaTd);

                        const statTd = el('td');
                        const pillTone =
                            effectiveStatus === 'Active'
                                ? 'success'
                                : effectiveStatus === 'At Capacity'
                                  ? 'warning'
                                  : effectiveStatus === 'Invited'
                                    ? 'info'
                                    : 'muted';
                        statTd.appendChild(el('span', 'status-pill status-pill--' + pillTone, effectiveStatus));
                        if (dev.statusNote) {
                            statTd.appendChild(el('div', 'status-note', dev.statusNote));
                        }
                        tr.appendChild(statTd);

                        const actTd = el('td');
                        const grp = el('div', 'action-group');
                        if (effectiveStatus === 'Invited') {
                            const resendBtn = el('button', 'btn btn--outline btn--xs', 'Resend Invite');
                            resendBtn.type = 'button';
                            resendBtn.addEventListener('click', function () {
                                const fresh = Store.loadState();
                                const target = fresh.developers.find(function (d) { return d.id === dev.id; });
                                if (target) {
                                    target.statusNote = 'Resent just now';
                                    Store.appendAuditLog(fresh, {
                                        actor: 'Lead Tech',
                                        actorAvatar: 'LT',
                                        actorClass: 'avatar--lead',
                                        action: 'Invite Resent',
                                        actionBadge: 'badge--tertiary',
                                        target: target.email,
                                        targetIsTicket: false,
                                        details: 'Resent onboarding invite to ' + target.name
                                    });
                                    Store.saveState(fresh);
                                    showToast('Invite resent to ' + target.email, 'success');
                                    renderAll();
                                }
                            });
                            grp.appendChild(resendBtn);
                        } else {
                            const viewBtn = el('button', 'btn btn--outline btn--xs', 'View Tickets');
                            viewBtn.type = 'button';
                            viewBtn.addEventListener('click', function () {
                                openDevTicketsModal(dev.id);
                            });
                            grp.appendChild(viewBtn);
                        }

                        const kebabBtn = el('button', 'btn-kebab', '⋮');
                        kebabBtn.type = 'button';
                        kebabBtn.setAttribute('aria-label', 'Manage ' + dev.name);
                        kebabBtn.addEventListener('click', function () {
                            openDevTicketsModal(dev.id);
                        });
                        grp.appendChild(kebabBtn);
                        actTd.appendChild(grp);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            // Capacity Health
            const activePool = state.developers.filter(function (d) {
                return d.status !== 'Invited' && d.status !== 'Out of Office';
            });
            const totalMax = activePool.reduce(function (s, d) { return s + d.maxCapacity; }, 0);
            const totalUsed = activePool.reduce(function (s, d) {
                return s + Store.getActiveTicketCountForDev(state, d.name);
            }, 0);
            const totalPct = totalMax ? Math.round((totalUsed / totalMax) * 100) : 0;
            const unassignedCount = state.tickets.filter(function (t) {
                return !t.assignee || t.status === 'Unassigned';
            }).length;

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = val;
                }
            };
            setTxt('health-total-active', totalUsed + ' / ' + totalMax + ' max capacity');
            setTxt('health-total-pct', totalPct + '% total load');
            setTxt('health-unassigned', unassignedCount + ' tickets waiting');
            setTxt(
                'health-onduty',
                activePool.length + ' devs active, ' + counts['Out of Office'] + ' OOO, ' + counts.Invited + ' pending'
            );
        }

        function renderSlaModule(state) {
            const ds = SLA_RANGE_DATASETS[uiState.slaRange] || SLA_RANGE_DATASETS['30d'];
            const targetGoal = state.slaSettings ? state.slaSettings.targetCompliance : 95;

            document.querySelectorAll('#sla-range-bar .seg-btn').forEach(function (btn) {
                btn.classList.toggle('is-active', btn.dataset.range === uiState.slaRange);
            });

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = val;
                }
            };

            setTxt('sla-kpi-compliance', ds.compliance);
            setTxt('sla-kpi-target-sub', 'Target: >' + targetGoal.toFixed(1) + '% • ' + ds.complianceSub);
            setTxt('sla-kpi-response', ds.response);
            setTxt('sla-kpi-resolve', ds.resolve);
            setTxt('sla-kpi-breaches', ds.breaches);
            setTxt('sla-kpi-breaches-sub', ds.breachesSub);
            setTxt('sla-target-label', '— SLA Target (' + targetGoal + '%)');
            setTxt('legend-incoming', 'Incoming (' + ds.incoming + ')');
            setTxt('legend-resolved', 'Resolved (' + ds.resolved + ')');
            setTxt('legend-backlog', 'Active Backlog (' + ds.backlog + ')');

            // Update SVG target line position (y=20 is 100%, y=164 is 0%, height 144)
            const targetLine = document.getElementById('sla-target-line');
            if (targetLine) {
                const y = Math.round(164 - (targetGoal / 100) * 144);
                targetLine.setAttribute('y1', String(y));
                targetLine.setAttribute('y2', String(y));
            }

            // Update priority bars
            const barIds = [
                ['bar-crit-a', 'bar-crit-b'],
                ['bar-high-a', 'bar-high-b'],
                ['bar-med-a', 'bar-med-b'],
                ['bar-low-a', 'bar-low-b']
            ];
            ds.bars.forEach(function (item, idx) {
                const rectA = document.getElementById(barIds[idx][0]);
                const rectB = document.getElementById(barIds[idx][1]);
                if (rectA) {
                    rectA.setAttribute('height', String(item.hA));
                    rectA.setAttribute('y', String(164 - item.hA));
                }
                if (rectB) {
                    rectB.setAttribute('height', String(item.hB));
                    rectB.setAttribute('y', String(164 - item.hB));
                }
            });

            const barLabels = document.getElementById('sla-bar-labels');
            if (barLabels) {
                barLabels.textContent = '';
                ds.bars.forEach(function (b) {
                    const col = el('div', 'bar-label-col');
                    col.appendChild(el('span', 'bar-label-title', b.title));
                    col.appendChild(el('strong', 'bar-label-pct', b.pct));
                    col.appendChild(el('span', 'bar-label-meta', b.meta));
                    barLabels.appendChild(col);
                });
            }

            // Update trend SVG lines
            const tInLine = document.getElementById('trend-incoming-line');
            const tInArea = document.getElementById('trend-incoming-area');
            const tResLine = document.getElementById('trend-resolved-line');
            const tResArea = document.getElementById('trend-resolved-area');
            const tBackLine = document.getElementById('trend-backlog-line');

            if (tInLine) { tInLine.setAttribute('points', ds.trendIncoming); }
            if (tInArea) { tInArea.setAttribute('points', ds.trendIncoming + ' 498,164 48,164'); }
            if (tResLine) { tResLine.setAttribute('points', ds.trendResolved); }
            if (tResArea) { tResArea.setAttribute('points', ds.trendResolved + ' 498,164 48,164'); }
            if (tBackLine) { tBackLine.setAttribute('points', ds.trendBacklog); }

            // Category compliance table
            const catTbody = document.getElementById('sla-category-tbody');
            if (catTbody) {
                catTbody.textContent = '';
                const filteredCats = CATEGORY_COMPLIANCE.filter(function (c) {
                    return uiState.slaCategory === 'all' || c.name.toLowerCase().includes(uiState.slaCategory.toLowerCase());
                });
                filteredCats.forEach(function (cat) {
                    const tr = el('tr');
                    tr.appendChild(el('td', 'cell-primary', cat.name));
                    const barTd = el('td');
                    const row = el('div', 'cat-bar-row');
                    const track = el('div', 'progress-track progress-track--lg');
                    const fill = el('span', 'progress-fill progress-fill--' + cat.tone);
                    fill.style.width = cat.pct + '%';
                    track.appendChild(fill);
                    row.appendChild(track);
                    row.appendChild(el('strong', 'cat-pct', cat.pct.toFixed(1) + '%'));
                    barTd.appendChild(row);
                    tr.appendChild(barTd);
                    tr.appendChild(el('td', 'text-right text-muted', cat.tickets + ' tickets'));
                    catTbody.appendChild(tr);
                });
            }

            // Engineer leaderboard
            const leaderTbody = document.getElementById('sla-leaderboard-tbody');
            if (leaderTbody) {
                leaderTbody.textContent = '';
                const devs = state.developers.filter(function (d) {
                    if (d.slaRate === null) {
                        return false;
                    }
                    if (uiState.slaTeam !== 'all' && d.specialty !== uiState.slaTeam) {
                        return false;
                    }
                    return true;
                });
                if (!devs.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'No engineers match the selected team filter.');
                    td.colSpan = 5;
                    tr.appendChild(td);
                    leaderTbody.appendChild(tr);
                } else {
                    devs.forEach(function (d) {
                        const tr = el('tr');
                        tr.appendChild(el('td', 'cell-primary', d.name));
                        tr.appendChild(el('td', '', d.assignedLifetime + ' tickets'));
                        tr.appendChild(el('td', '', d.avgResponse));
                        tr.appendChild(el('td', '', d.avgResolve));
                        tr.appendChild(el('td', 'text-right text-medium', d.slaRate.toFixed(1) + '%'));
                        leaderTbody.appendChild(tr);
                    });
                }
            }
        }

        function renderAuditModule(state) {
            const rangeFilter = (document.getElementById('audit-filter-range') || {}).value || 'all';
            const actorFilter = (document.getElementById('audit-filter-actor') || {}).value || 'all';
            const actionFilter = (document.getElementById('audit-filter-action') || {}).value || 'all';
            const localQuery = ((document.getElementById('audit-search-input') || {}).value || '').trim().toLowerCase();
            const globalQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const query = localQuery || globalQuery;

            const filtered = state.auditLogs.filter(function (entry) {
                if (rangeFilter === '7d' && entry.range !== '7d') {
                    return false;
                }
                if (actorFilter !== 'all' && entry.actor !== actorFilter) {
                    return false;
                }
                if (actionFilter !== 'all' && entry.action !== actionFilter) {
                    return false;
                }
                if (query) {
                    const hay = (entry.actor + ' ' + entry.action + ' ' + entry.target + ' ' + entry.details).toLowerCase();
                    if (!hay.includes(query)) {
                        return false;
                    }
                }
                return true;
            });

            const activeDevCount = state.developers.filter(function (d) { return d.status === 'Active' || d.status === 'At Capacity'; }).length;
            const pendingCount = state.developers.filter(function (d) { return d.status === 'Invited'; }).length;
            const leadActions = state.auditLogs.filter(function (a) { return a.actor === 'Lead Tech'; }).length;
            const critEvents = state.auditLogs.filter(function (a) {
                return a.action.includes('Critical') || a.action.includes('Escalated') || a.action.includes('SLA');
            }).length;

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) {
                    n.textContent = val;
                }
            };
            setTxt('audit-kpi-total', String(state.auditLogs.length));
            setTxt('audit-kpi-lead', String(leadActions));
            setTxt('audit-kpi-devs', activeDevCount + ' active');
            setTxt('audit-kpi-pending', pendingCount + ' pending invite');
            setTxt('audit-kpi-critical', String(critEvents));

            const pageSize = 5;
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            if (uiState.auditPage > totalPages) {
                uiState.auditPage = totalPages;
            }
            const startIdx = (uiState.auditPage - 1) * pageSize;
            const pageItems = filtered.slice(startIdx, startIdx + pageSize);

            const tbody = document.getElementById('audit-logs-tbody');
            if (tbody) {
                tbody.textContent = '';
                if (!pageItems.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'No audit events match the active filters.');
                    td.colSpan = 6;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    pageItems.forEach(function (entry) {
                        const tr = el('tr');
                        tr.appendChild(el('td', 'cell-nowrap', entry.timestamp));

                        const actorTd = el('td');
                        const actorCell = el('div', 'actor-cell');
                        if (entry.actorClass === 'system') {
                            const sys = el('span', 'system-badge');
                            sys.textContent = 'S';
                            sys.setAttribute('aria-hidden', 'true');
                            actorCell.appendChild(sys);
                        } else {
                            actorCell.appendChild(el('span', 'avatar avatar--xs ' + entry.actorClass, entry.actorAvatar));
                        }
                        actorCell.appendChild(el('span', '', entry.actor));
                        actorTd.appendChild(actorCell);
                        tr.appendChild(actorTd);

                        const actTd = el('td');
                        actTd.appendChild(el('span', 'badge ' + entry.actionBadge, entry.action));
                        tr.appendChild(actTd);

                        const targetTd = el('td');
                        if (entry.targetIsTicket && state.tickets.some(function (t) { return t.id === entry.target; })) {
                            const linkBtn = el('button', 'link-btn', entry.target);
                            linkBtn.type = 'button';
                            linkBtn.addEventListener('click', function () {
                                openTicketModal(entry.target);
                            });
                            targetTd.appendChild(linkBtn);
                        } else {
                            targetTd.className = 'cell-mono';
                            targetTd.textContent = entry.target;
                        }
                        tr.appendChild(targetTd);

                        tr.appendChild(el('td', '', entry.details));
                        tr.appendChild(el('td', 'cell-nowrap text-muted', entry.source));
                        tbody.appendChild(tr);
                    });
                }
            }

            const infoEl = document.getElementById('audit-pagination-info');
            if (infoEl) {
                const startNum = filtered.length ? startIdx + 1 : 0;
                const endNum = startIdx + pageItems.length;
                infoEl.textContent = 'Showing ' + startNum + ' to ' + endNum + ' of ' + filtered.length + ' events';
            }

            const navEl = document.getElementById('audit-pagination-nav');
            if (navEl) {
                navEl.textContent = '';
                const prevBtn = el('button', 'page-btn', 'Previous');
                prevBtn.type = 'button';
                prevBtn.disabled = uiState.auditPage <= 1;
                prevBtn.addEventListener('click', function () {
                    uiState.auditPage = Math.max(1, uiState.auditPage - 1);
                    renderAuditModule(Store.loadState());
                });
                navEl.appendChild(prevBtn);

                for (let p = 1; p <= totalPages; p++) {
                    const pBtn = el('button', 'page-btn' + (p === uiState.auditPage ? ' is-active' : ''), String(p));
                    pBtn.type = 'button';
                    if (p === uiState.auditPage) {
                        pBtn.setAttribute('aria-current', 'page');
                    }
                    pBtn.addEventListener('click', function () {
                        uiState.auditPage = p;
                        renderAuditModule(Store.loadState());
                    });
                    navEl.appendChild(pBtn);
                }

                const nextBtn = el('button', 'page-btn', 'Next');
                nextBtn.type = 'button';
                nextBtn.disabled = uiState.auditPage >= totalPages;
                nextBtn.addEventListener('click', function () {
                    uiState.auditPage = Math.min(totalPages, uiState.auditPage + 1);
                    renderAuditModule(Store.loadState());
                });
                navEl.appendChild(nextBtn);
            }
        }

        function renderNotifications(state) {
            if (!notifyList) {
                return;
            }
            notifyList.textContent = '';
            const alerts = state.tickets.filter(function (t) {
                return t.status === 'Blocked' || (t.status !== 'Resolved' && (t.overdue || t.priority === 'Critical'));
            });
            if (notifyDot) {
                notifyDot.hidden = uiState.alertsRead || alerts.length === 0;
            }
            if (!alerts.length) {
                const empty = el('div', 'popover-menu__item');
                empty.appendChild(el('span', 'popover-menu__item-sub', 'All SLA and triage queues are clear.'));
                notifyList.appendChild(empty);
                return;
            }
            alerts.slice(0, 5).forEach(function (t) {
                const btn = el('button', 'popover-menu__item');
                btn.type = 'button';
                btn.appendChild(el('span', 'popover-menu__item-title', t.id + ' • ' + t.title));
                btn.appendChild(el('span', 'popover-menu__item-sub', t.priority + ' • ' + t.status + ' • ' + t.slaLabel));
                btn.addEventListener('click', function () {
                    closeAllPopovers();
                    openTicketModal(t.id);
                });
                notifyList.appendChild(btn);
            });
        }

        function renderGlobalSearchResults(state) {
            if (!searchInput || !searchResultsPopover || !searchResultsList) {
                return;
            }
            const query = searchInput.value.trim().toLowerCase();
            if (!query) {
                searchResultsPopover.hidden = true;
                return;
            }
            const matchingTickets = state.tickets.filter(function (t) {
                return (t.id + ' ' + t.title + ' ' + t.requester + ' ' + (t.assignee || '')).toLowerCase().includes(query);
            }).slice(0, 4);
            const matchingDevs = state.developers.filter(function (d) {
                return (d.name + ' ' + d.email + ' ' + d.specialty).toLowerCase().includes(query);
            }).slice(0, 3);

            searchResultsList.textContent = '';
            if (!matchingTickets.length && !matchingDevs.length) {
                const empty = el('div', 'popover-menu__item');
                empty.appendChild(el('span', 'popover-menu__item-sub', 'No tickets or team members matched "' + query + '".'));
                searchResultsList.appendChild(empty);
            } else {
                matchingTickets.forEach(function (t) {
                    const btn = el('button', 'popover-menu__item');
                    btn.type = 'button';
                    btn.appendChild(el('span', 'popover-menu__item-title', t.id + ' — ' + t.title));
                    btn.appendChild(el('span', 'popover-menu__item-sub', t.status + ' • ' + (t.assignee || 'Unassigned')));
                    btn.addEventListener('click', function () {
                        closeAllPopovers();
                        openTicketModal(t.id);
                    });
                    searchResultsList.appendChild(btn);
                });
                matchingDevs.forEach(function (d) {
                    const btn = el('button', 'popover-menu__item');
                    btn.type = 'button';
                    btn.appendChild(el('span', 'popover-menu__item-title', d.name + ' (' + d.specialty + ')'));
                    btn.appendChild(el('span', 'popover-menu__item-sub', 'Engineer • ' + d.email));
                    btn.addEventListener('click', function () {
                        closeAllPopovers();
                        activateModule('dev-team', true);
                        openDevTicketsModal(d.id);
                    });
                    searchResultsList.appendChild(btn);
                });
            }
            searchResultsPopover.hidden = false;
        }

        function renderAll() {
            const state = Store.loadState();
            renderDashboardModule(state);
            renderTicketsModule(state);
            renderTriageModule(state);
            renderDevTeamModule(state);
            renderSlaModule(state);
            renderAuditModule(state);
            renderNotifications(state);
        }

        function activateModule(moduleId, updateHash) {
            const safeModuleId = Object.prototype.hasOwnProperty.call(MODULE_META, moduleId)
                ? moduleId
                : 'dashboard';
            uiState.activeModule = safeModuleId;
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

            if (breadcrumbSection) { breadcrumbSection.textContent = meta.section; }
            if (breadcrumbPage) { breadcrumbPage.textContent = meta.page; }
            if (searchInput) { searchInput.placeholder = meta.searchPlaceholder; }
            document.title = meta.title;

            if (updateHash && window.location.hash !== '#' + safeModuleId) {
                window.history.replaceState(null, '', '#' + safeModuleId);
            }

            if (contentPane) {
                contentPane.scrollTop = 0;
            }
            setSidebarOpen(false);
        }

        // Navigation & jumps
        navButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                if (button.dataset.module) {
                    activateModule(button.dataset.module, true);
                }
            });
        });

        jumpButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                if (button.dataset.moduleJump) {
                    activateModule(button.dataset.moduleJump, true);
                }
            });
        });

        window.addEventListener('hashchange', function () {
            const hashModule = window.location.hash.replace(/^#/, '');
            activateModule(hashModule || 'dashboard', false);
        });

        // Dashboard queue tabs
        document.querySelectorAll('#dash-queue-tabs .pill-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.dashQueueFilter = tab.dataset.filter || 'all';
                renderDashboardModule(Store.loadState());
            });
        });

        const dashAddDevBtn = document.getElementById('dash-add-dev-btn');
        if (dashAddDevBtn) {
            dashAddDevBtn.addEventListener('click', function () {
                activateModule('dev-team', true);
                const inviteName = document.getElementById('invite-name');
                if (inviteName) {
                    inviteName.focus();
                }
            });
        }

        // Tickets module filters & actions
        ['tickets-filter-status', 'tickets-filter-priority', 'tickets-filter-category'].forEach(function (id) {
            const node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    renderTicketsModule(Store.loadState());
                });
            }
        });
        const ticketsSearchInput = document.getElementById('tickets-search-input');
        if (ticketsSearchInput) {
            ticketsSearchInput.addEventListener('input', function () {
                renderTicketsModule(Store.loadState());
            });
        }

        const openNewTicketBtn = document.getElementById('open-new-ticket-btn');
        if (openNewTicketBtn) {
            openNewTicketBtn.addEventListener('click', openCreateTicketModal);
        }

        const exportTicketsBtn = document.getElementById('export-tickets-csv-btn');
        if (exportTicketsBtn) {
            exportTicketsBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const rows = [['Ticket ID', 'Subject', 'Requester', 'Category', 'Priority', 'Status', 'Assignee', 'SLA']];
                state.tickets.forEach(function (t) {
                    rows.push([
                        t.id,
                        '"' + (t.title || '').replace(/"/g, '""') + '"',
                        t.requester,
                        t.category,
                        t.priority,
                        t.status,
                        t.assignee || 'Unassigned',
                        t.slaLabel
                    ]);
                });
                Store.downloadTextFile('lead-engine-tickets.csv', rows.map(function (r) { return r.join(','); }).join('\n'), 'text/csv;charset=utf-8');
                showToast('Exported tickets CSV', 'success');
            });
        }

        // Triage auto-assign next
        const autoAssignBtn = document.getElementById('auto-assign-next-btn');
        if (autoAssignBtn) {
            autoAssignBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const nextTicket = state.tickets.find(function (t) {
                    return !t.assignee || t.status === 'Unassigned';
                });
                if (!nextTicket) {
                    showToast('All tickets are already assigned.', 'warning');
                    return;
                }
                const candidates = getAssignableDevs(state)
                    .map(function (d) {
                        return {
                            dev: d,
                            load: Store.getActiveTicketCountForDev(state, d.name)
                        };
                    })
                    .filter(function (item) {
                        return item.load < item.dev.maxCapacity;
                    })
                    .sort(function (a, b) {
                        const aMatch = a.dev.specialty === nextTicket.category ? -1 : 0;
                        const bMatch = b.dev.specialty === nextTicket.category ? -1 : 0;
                        if (aMatch !== bMatch) {
                            return aMatch - bMatch;
                        }
                        return a.load - b.load;
                    });

                if (!candidates.length) {
                    showToast('No engineers currently have open capacity slots.', 'danger');
                    return;
                }

                updateTicketField(nextTicket.id, 'assignee', candidates[0].dev.name);
            });
        }

        // Dev Team tabs & invite form
        document.querySelectorAll('#devteam-filter-tabs .seg-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.devTeamFilter = tab.dataset.status || 'all';
                renderDevTeamModule(Store.loadState());
            });
        });

        const focusInviteBtn = document.getElementById('focus-invite-dev-btn');
        if (focusInviteBtn) {
            focusInviteBtn.addEventListener('click', function () {
                const nameInput = document.getElementById('invite-name');
                if (nameInput) {
                    nameInput.focus();
                }
            });
        }

        const inviteForm = document.getElementById('invite-dev-form');
        const inviteCancelBtn = document.getElementById('invite-cancel-btn');
        const inviteFeedback = document.getElementById('invite-form-feedback');

        if (inviteForm) {
            inviteForm.addEventListener('submit', function (event) {
                event.preventDefault();
                const nameEl = document.getElementById('invite-name');
                const emailEl = document.getElementById('invite-email');
                const specEl = document.getElementById('invite-specialty');
                const capEl = document.getElementById('invite-capacity');

                const name = nameEl.value.trim();
                const email = emailEl.value.trim().toLowerCase();
                const specialty = specEl.value;
                const cap = Math.max(1, Math.min(15, parseInt(capEl.value, 10) || 5));

                if (name.length < 2) {
                    if (inviteFeedback) {
                        inviteFeedback.textContent = 'Enter a valid full name for the developer.';
                        inviteFeedback.className = 'field-help text-danger';
                    }
                    nameEl.focus();
                    return;
                }

                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    if (inviteFeedback) {
                        inviteFeedback.textContent = 'Enter a valid work email address.';
                        inviteFeedback.className = 'field-help text-danger';
                    }
                    emailEl.focus();
                    return;
                }

                const state = Store.loadState();
                if (state.developers.some(function (d) { return d.email.toLowerCase() === email; })) {
                    if (inviteFeedback) {
                        inviteFeedback.textContent = 'A developer with that email already exists on the roster.';
                        inviteFeedback.className = 'field-help text-danger';
                    }
                    emailEl.focus();
                    return;
                }

                state.developers.push({
                    id: 'dev-' + Date.now(),
                    name: name,
                    email: email,
                    initials: Store.computeInitials(name),
                    avatarClass: 'avatar--indigo',
                    roleTitle: specialty + ' Developer',
                    specialty: specialty,
                    maxCapacity: cap,
                    slaRate: null,
                    avgResponse: '—',
                    avgResolve: '—',
                    lifetimeResolved: 0,
                    assignedLifetime: 0,
                    status: 'Invited',
                    statusNote: 'Sent just now',
                    dutyStatus: 'Out of Office'
                });

                Store.appendAuditLog(state, {
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Dev Account Created',
                    actionBadge: 'badge--success-solid',
                    target: email,
                    targetIsTicket: false,
                    details: 'Created developer invite for ' + name + ' (' + specialty + ') • max ' + cap + ' tickets'
                });

                Store.saveState(state);
                inviteForm.reset();
                capEl.value = '5';
                if (inviteFeedback) {
                    inviteFeedback.textContent = 'Invite sent to ' + email + '.';
                    inviteFeedback.className = 'field-help text-success';
                }
                showToast('Developer invite sent to ' + name, 'success');
                renderAll();
            });
        }

        if (inviteCancelBtn && inviteForm) {
            inviteCancelBtn.addEventListener('click', function () {
                inviteForm.reset();
                const capEl = document.getElementById('invite-capacity');
                if (capEl) {
                    capEl.value = '5';
                }
                if (inviteFeedback) {
                    inviteFeedback.textContent = "Role restricted to 'dev' (Developer)";
                    inviteFeedback.className = 'field-help';
                }
            });
        }

        // SLA range & filters
        document.querySelectorAll('#sla-range-bar .seg-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                uiState.slaRange = btn.dataset.range || '30d';
                renderSlaModule(Store.loadState());
            });
        });
        const slaPrioritySel = document.getElementById('sla-filter-priority');
        const slaTeamSel = document.getElementById('sla-filter-team');
        const slaCatSel = document.getElementById('sla-filter-category');
        if (slaPrioritySel) {
            slaPrioritySel.addEventListener('change', function () {
                uiState.slaPriority = slaPrioritySel.value;
                renderSlaModule(Store.loadState());
            });
        }
        if (slaTeamSel) {
            slaTeamSel.addEventListener('change', function () {
                uiState.slaTeam = slaTeamSel.value;
                renderSlaModule(Store.loadState());
            });
        }
        if (slaCatSel) {
            slaCatSel.addEventListener('change', function () {
                uiState.slaCategory = slaCatSel.value;
                renderSlaModule(Store.loadState());
            });
        }

        const exportSlaBtn = document.getElementById('export-sla-report-btn');
        if (exportSlaBtn) {
            exportSlaBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const ds = SLA_RANGE_DATASETS[uiState.slaRange] || SLA_RANGE_DATASETS['30d'];
                const lines = [
                    'Metric,Value',
                    'Window,' + uiState.slaRange,
                    'Overall SLA Compliance,' + ds.compliance,
                    'Avg First Response,' + ds.response,
                    'Avg Time to Resolution,' + ds.resolve,
                    'SLA Breaches,' + ds.breaches,
                    '',
                    'Engineer,Assigned,Avg Response,Avg Resolve,SLA Met %'
                ];
                state.developers.filter(function (d) { return d.slaRate !== null; }).forEach(function (d) {
                    lines.push([d.name, d.assignedLifetime, d.avgResponse, d.avgResolve, d.slaRate.toFixed(1) + '%'].join(','));
                });
                Store.downloadTextFile('lead-engine-sla-report.csv', lines.join('\n'), 'text/csv;charset=utf-8');
                showToast('Exported SLA Analytics report', 'success');
            });
        }

        const openSlaSettingsBtn = document.getElementById('open-sla-settings-btn');
        if (openSlaSettingsBtn) {
            openSlaSettingsBtn.addEventListener('click', openSlaSettingsModal);
        }

        // Audit logs filters & export
        ['audit-filter-range', 'audit-filter-actor', 'audit-filter-action'].forEach(function (id) {
            const node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    uiState.auditPage = 1;
                    renderAuditModule(Store.loadState());
                });
            }
        });
        const auditSearchInput = document.getElementById('audit-search-input');
        if (auditSearchInput) {
            auditSearchInput.addEventListener('input', function () {
                uiState.auditPage = 1;
                renderAuditModule(Store.loadState());
            });
        }
        const resetAuditBtn = document.getElementById('reset-audit-filters-btn');
        if (resetAuditBtn) {
            resetAuditBtn.addEventListener('click', function () {
                const r = document.getElementById('audit-filter-range');
                const a = document.getElementById('audit-filter-actor');
                const act = document.getElementById('audit-filter-action');
                if (r) { r.value = 'all'; }
                if (a) { a.value = 'all'; }
                if (act) { act.value = 'all'; }
                if (auditSearchInput) { auditSearchInput.value = ''; }
                uiState.auditPage = 1;
                renderAuditModule(Store.loadState());
            });
        }

        const exportAuditBtn = document.getElementById('export-audit-csv-btn');
        if (exportAuditBtn) {
            exportAuditBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const rows = [['Timestamp', 'Actor', 'Action', 'Target', 'Details', 'Source']];
                state.auditLogs.forEach(function (e) {
                    rows.push([
                        '"' + e.timestamp + '"',
                        e.actor,
                        e.action,
                        e.target,
                        '"' + (e.details || '').replace(/"/g, '""') + '"',
                        '"' + e.source + '"'
                    ]);
                });
                Store.downloadTextFile('lead-engine-audit-logs.csv', rows.map(function (r) { return r.join(','); }).join('\n'), 'text/csv;charset=utf-8');
                showToast('Exported Audit Logs CSV', 'success');
            });
        }

        // Global search & Ctrl+K
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                const state = Store.loadState();
                renderGlobalSearchResults(state);
                renderDashboardModule(state);
                renderTicketsModule(state);
                renderDevTeamModule(state);
                renderAuditModule(state);
            });
            searchInput.addEventListener('focus', function () {
                if (searchInput.value.trim()) {
                    renderGlobalSearchResults(Store.loadState());
                }
            });
        }

        if (topbarFilterBtn) {
            topbarFilterBtn.addEventListener('click', function () {
                activateModule('tickets', true);
            });
        }

        if (notifyBtn && notifyPopover) {
            notifyBtn.addEventListener('click', function (event) {
                event.stopPropagation();
                const willOpen = notifyPopover.hidden;
                closeAllPopovers();
                notifyPopover.hidden = !willOpen;
                notifyBtn.setAttribute('aria-expanded', String(willOpen));
            });
        }

        if (markAlertsReadBtn) {
            markAlertsReadBtn.addEventListener('click', function () {
                uiState.alertsRead = true;
                if (notifyDot) {
                    notifyDot.hidden = true;
                }
                closeAllPopovers();
                showToast('Notifications marked as read', 'success');
            });
        }

        if (sidebarUserBtn && accountMenuPopover) {
            sidebarUserBtn.addEventListener('click', function (event) {
                event.stopPropagation();
                const willOpen = accountMenuPopover.hidden;
                closeAllPopovers();
                accountMenuPopover.hidden = !willOpen;
                sidebarUserBtn.setAttribute('aria-expanded', String(willOpen));
            });
        }

        if (switchToDevBtn) {
            switchToDevBtn.addEventListener('click', function () {
                Store.setSession({
                    id: 'acct-dev',
                    username: 'dev',
                    email: 'alex.r@leadtech.com',
                    displayName: 'Alex Rivera',
                    role: 'dev',
                    roleLabel: 'Backend Dev',
                    specialty: 'Backend',
                    initials: 'AR',
                    avatarClass: 'avatar--blue',
                    signedInAt: new Date().toISOString()
                });
                window.location.href = '../dev/dev-dashboard.html';
            });
        }

        if (resetDemoBtn) {
            resetDemoBtn.addEventListener('click', function () {
                Store.resetState();
                closeAllPopovers();
                uiState.alertsRead = false;
                uiState.auditPage = 1;
                showToast('Demo state restored to seed data', 'success');
                renderAll();
            });
        }

        function signOut() {
            Store.clearSession();
            window.location.href = '../index.html';
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', signOut);
        }
        if (menuSignoutBtn) {
            menuSignoutBtn.addEventListener('click', signOut);
        }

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

        // Global click & keyboard handlers
        document.addEventListener('click', function (event) {
            const target = event.target;
            if (
                !target.closest('#notify-popover') &&
                !target.closest('#notify-btn') &&
                !target.closest('#account-menu-popover') &&
                !target.closest('#sidebar-user-btn') &&
                !target.closest('.global-search')
            ) {
                closeAllPopovers();
            }
        });

        document.addEventListener('keydown', function (event) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                if (searchInput) {
                    searchInput.focus();
                    searchInput.select();
                }
            } else if (event.key === 'Escape') {
                closeModal();
                closeAllPopovers();
                setSidebarOpen(false);
            }
        });

        renderAll();
        const initialModule = window.location.hash.replace(/^#/, '') || 'dashboard';
        activateModule(initialModule, false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
        initDashboard();
    }
})();
