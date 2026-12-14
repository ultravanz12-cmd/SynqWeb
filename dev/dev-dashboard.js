(function () {
    'use strict';

    const DEV_MODULE_META = {
        dashboard: {
            section: 'Dashboard',
            page: 'Developer Overview',
            searchPlaceholder: 'Search ticket ID, description, or logs...',
            title: 'Dev Portal | Lead Engine',
            topBtnLabel: '+ Generate Portfolio'
        },
        'my-queue': {
            section: 'My Queue',
            page: 'Active Ticket Queue',
            searchPlaceholder: 'Search my queue by ticket ID, title, or tags...',
            title: 'My Queue | Dev Portal',
            topBtnLabel: '+ Add to Portfolio'
        },
        'all-assigned': {
            section: 'All Assigned',
            page: 'Ticket Registry & Team View',
            searchPlaceholder: 'Search all assigned tickets, authors, or categories...',
            title: 'All Assigned | Dev Portal',
            topBtnLabel: '+ Add to Portfolio'
        },
        'resolved-history': {
            section: 'Resolved History',
            page: 'Completed Jobs & Archived Fixes',
            searchPlaceholder: 'Search resolved tickets, PRs, or keywords...',
            title: 'Resolved History | Dev Portal',
            topBtnLabel: '+ Add to Portfolio'
        },
        portfolio: {
            section: 'Portfolio',
            page: 'Work Showcase & Verified Contributions',
            searchPlaceholder: 'Search portfolio items, tech stack, or tickets...',
            title: 'Portfolio | Dev Portal',
            topBtnLabel: '+ Generate Public Portfolio Link'
        },
        'profile-availability': {
            section: 'Profile & Availability',
            page: 'My Developer Settings',
            searchPlaceholder: 'Search settings, specialties, or preferences...',
            title: 'Profile & Availability | Dev Portal',
            topBtnLabel: 'Save Changes'
        }
    };

    const AVATAR_TONES = ['avatar--blue', 'avatar--teal', 'avatar--indigo', 'avatar--slate', 'avatar--amber'];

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
                return 'badge badge--success-soft';
            case 'Blocked':
                return 'badge badge--danger-soft';
            case 'Pending User':
                return 'badge badge--tertiary-soft';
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

    function initDevPortal() {
        const Store = window.LeadEngineStore;
        if (!Store) {
            return;
        }

        const session = Store.getSession();
        if (session && session.role === 'leadtech') {
            window.location.replace('../leadteach/dashboard.html');
            return;
        }

        const currentDevName = session && session.displayName ? session.displayName : 'Alex Rivera';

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
        const sidebarUserAvatar = document.getElementById('sidebar-user-avatar');
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const sidebarUserRole = document.getElementById('sidebar-user-role');
        const topbarUserAvatar = document.getElementById('topbar-user-avatar');
        const topbarUserName = document.getElementById('topbar-user-name');
        const topbarPrimaryBtn = document.getElementById('topbar-primary-btn');
        const topbarStatusPill = document.getElementById('topbar-status-pill');
        const topbarSearchBtn = document.getElementById('topbar-search-btn');
        const accountMenuPopover = document.getElementById('account-menu-popover');
        const switchToLeadBtn = document.getElementById('switch-to-lead-btn');
        const resetDemoBtn = document.getElementById('reset-demo-btn');
        const menuSignoutBtn = document.getElementById('menu-signout-btn');
        const notifyBtn = document.getElementById('notify-btn');
        const notifyDot = document.getElementById('notify-dot');
        const notifyPopover = document.getElementById('notify-popover');
        const notifyList = document.getElementById('notify-list');
        const markAlertsReadBtn = document.getElementById('mark-alerts-read-btn');
        const contentPane = document.querySelector('.content');
        const toastStack = document.getElementById('toast-stack');

        const modalBackdrop = document.getElementById('dev-modal-backdrop');
        const modalTitle = document.getElementById('dev-modal-title');
        const modalBody = document.getElementById('dev-modal-body');
        const modalFooter = document.getElementById('dev-modal-footer');
        const modalCloseBtn = document.getElementById('dev-modal-close');

        const uiState = {
            activeModule: 'dashboard',
            dashFilter: 'all',
            queueFilter: 'all',
            selectedQueueIds: new Set(),
            activeWorkspaceTicketId: 'TCK-1042',
            allAssignedTab: 'all',
            resolvedTab: 'all',
            activeSolutionTicketId: 'TCK-1021',
            alertsRead: false
        };

        function getCurrentDevRecord(state) {
            let dev = state.developers.find(function (d) {
                return d.name === currentDevName;
            });
            if (!dev) {
                dev = state.developers[0];
            }
            if (!Array.isArray(dev.stackTags)) {
                dev.stackTags = [dev.specialty || 'Backend', 'Git'];
            }
            if (!Array.isArray(dev.oooSchedules)) {
                dev.oooSchedules = [];
            }
            if (!Array.isArray(dev.weeklyCoverage)) {
                dev.weeklyCoverage = [
                    { day: 'Mon', hours: '9:00 AM - 5:30 PM', active: true },
                    { day: 'Tue', hours: '9:00 AM - 5:30 PM', active: true },
                    { day: 'Wed', hours: '9:00 AM - 5:30 PM', active: true },
                    { day: 'Thu', hours: '9:00 AM - 5:30 PM', active: true },
                    { day: 'Fri', hours: '9:00 AM - 5:30 PM', active: true },
                    { day: 'Sat', hours: 'Offline', active: false },
                    { day: 'Sun', hours: 'Offline', active: false }
                ];
            }
            if (!dev.routingPrefs) {
                dev.routingPrefs = {
                    autoAssignAuth: true,
                    slackCritical: true,
                    dailyDigest: false,
                    autoSuggestPortfolio: true
                };
            }
            return dev;
        }

        function getMyActiveTickets(state) {
            return state.tickets.filter(function (t) {
                return t.assignee === currentDevName && t.status !== 'Resolved';
            });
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
            if (accountMenuPopover) { accountMenuPopover.hidden = true; }
            if (sidebarUserBtn) { sidebarUserBtn.setAttribute('aria-expanded', 'false'); }
            if (notifyPopover) { notifyPopover.hidden = true; }
            if (notifyBtn) { notifyBtn.setAttribute('aria-expanded', 'false'); }
            if (searchResultsPopover) { searchResultsPopover.hidden = true; }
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

        function syncIdentityChrome(state) {
            const dev = getCurrentDevRecord(state);
            const initials = session && session.initials ? session.initials : dev.initials;
            const avatarCls = dev.avatarClass || 'avatar--blue';
            const roleLabel = session && session.roleLabel ? session.roleLabel : dev.specialty + ' Dev';

            if (sidebarUserName) { sidebarUserName.textContent = currentDevName; }
            if (sidebarUserRole) { sidebarUserRole.textContent = roleLabel; }
            if (topbarUserName) { topbarUserName.textContent = currentDevName; }
            if (sidebarUserAvatar) {
                sidebarUserAvatar.textContent = initials;
                sidebarUserAvatar.className = 'avatar ' + avatarCls;
            }
            if (topbarUserAvatar) {
                topbarUserAvatar.textContent = initials;
                topbarUserAvatar.className = 'avatar ' + avatarCls;
            }

            if (topbarStatusPill) {
                const duty = dev.dutyStatus || 'Available';
                topbarStatusPill.textContent = 'Status: ' + duty;
                topbarStatusPill.className =
                    'status-pill status-toggle-btn ' +
                    (duty === 'Available'
                        ? 'status-pill--success'
                        : duty === 'Busy'
                          ? 'status-pill--warning'
                          : 'status-pill--muted');
            }
        }

        function openAddPortfolioModal(prefillTicket) {
            const state = Store.loadState();
            const resolvedList = state.tickets.filter(function (t) {
                return t.status === 'Resolved';
            });

            let titleInput;
            let ticketSelect;
            let categoryInput;
            let tagsInput;
            let summaryInput;
            let impactInput;
            let prInput;
            let errText;

            openModal(
                'Add Completed Job to Portfolio',
                function (body) {
                    errText = el('p', 'text-danger', '');
                    errText.hidden = true;
                    body.appendChild(errText);

                    const gTicket = el('div', 'field-group');
                    const lTicket = el('label', 'field-label', 'Linked Resolved Ticket');
                    lTicket.setAttribute('for', 'port-modal-ticket');
                    ticketSelect = el('select', 'field-control');
                    ticketSelect.id = 'port-modal-ticket';
                    const customOpt = document.createElement('option');
                    customOpt.value = '';
                    customOpt.textContent = 'Custom Verified Contribution';
                    ticketSelect.appendChild(customOpt);
                    resolvedList.forEach(function (t) {
                        const opt = document.createElement('option');
                        opt.value = t.id;
                        opt.textContent = t.id + ' — ' + t.title;
                        if (prefillTicket && prefillTicket.id === t.id) {
                            opt.selected = true;
                        }
                        ticketSelect.appendChild(opt);
                    });
                    gTicket.appendChild(lTicket);
                    gTicket.appendChild(ticketSelect);
                    body.appendChild(gTicket);

                    const gTitle = el('div', 'field-group');
                    const lTitle = el('label', 'field-label', 'Showcase Title');
                    lTitle.setAttribute('for', 'port-modal-title');
                    titleInput = el('input', 'field-control');
                    titleInput.id = 'port-modal-title';
                    titleInput.value = prefillTicket ? prefillTicket.title : '';
                    titleInput.placeholder = 'e.g., Stripe Webhook Signature Replay Fix';
                    gTitle.appendChild(lTitle);
                    gTitle.appendChild(titleInput);
                    body.appendChild(gTitle);

                    const row = el('div', 'field-row');
                    const gCat = el('div', 'field-group');
                    const lCat = el('label', 'field-label', 'Category');
                    lCat.setAttribute('for', 'port-modal-cat');
                    categoryInput = el('select', 'field-control');
                    categoryInput.id = 'port-modal-cat';
                    ['Auth', 'Backend', 'Database', 'Billing', 'Frontend', 'Infrastructure'].forEach(function (c) {
                        const opt = document.createElement('option');
                        opt.value = c;
                        opt.textContent = c;
                        if (prefillTicket && prefillTicket.category === c) {
                            opt.selected = true;
                        }
                        categoryInput.appendChild(opt);
                    });
                    gCat.appendChild(lCat);
                    gCat.appendChild(categoryInput);

                    const gTags = el('div', 'field-group');
                    const lTags = el('label', 'field-label', 'Tech Stack (comma separated)');
                    lTags.setAttribute('for', 'port-modal-tags');
                    tagsInput = el('input', 'field-control');
                    tagsInput.id = 'port-modal-tags';
                    tagsInput.value =
                        prefillTicket && prefillTicket.techTags
                            ? prefillTicket.techTags.join(', ')
                            : 'Node.js, PostgreSQL, TypeScript';
                    gTags.appendChild(lTags);
                    gTags.appendChild(tagsInput);
                    row.appendChild(gCat);
                    row.appendChild(gTags);
                    body.appendChild(row);

                    const gSum = el('div', 'field-group');
                    const lSum = el('label', 'field-label', 'Technical Summary');
                    lSum.setAttribute('for', 'port-modal-summary');
                    summaryInput = el('textarea', 'field-textarea');
                    summaryInput.id = 'port-modal-summary';
                    summaryInput.value = prefillTicket ? prefillTicket.fixSummary || prefillTicket.description || '' : '';
                    summaryInput.placeholder = 'Describe the root cause, fix architecture, and safeguards...';
                    gSum.appendChild(lSum);
                    gSum.appendChild(summaryInput);
                    body.appendChild(gSum);

                    const gImpact = el('div', 'field-group');
                    const lImpact = el('label', 'field-label', 'Measurable Impact');
                    lImpact.setAttribute('for', 'port-modal-impact');
                    impactInput = el('input', 'field-control');
                    impactInput.id = 'port-modal-impact';
                    impactInput.value = prefillTicket ? prefillTicket.impactSummary || '' : '';
                    impactInput.placeholder = 'e.g., Reduced p95 latency by 65% with 0 production regressions';
                    gImpact.appendChild(lImpact);
                    gImpact.appendChild(impactInput);
                    body.appendChild(gImpact);

                    const gPr = el('div', 'field-group');
                    const lPr = el('label', 'field-label', 'Pull Request URL');
                    lPr.setAttribute('for', 'port-modal-pr');
                    prInput = el('input', 'field-control');
                    prInput.id = 'port-modal-pr';
                    prInput.value = prefillTicket && prefillTicket.prUrl ? prefillTicket.prUrl : 'github.com/leadtech/core-api/pull/501';
                    gPr.appendChild(lPr);
                    gPr.appendChild(prInput);
                    body.appendChild(gPr);

                    ticketSelect.addEventListener('change', function () {
                        const found = resolvedList.find(function (t) { return t.id === ticketSelect.value; });
                        if (found) {
                            titleInput.value = found.title;
                            categoryInput.value = found.category;
                            summaryInput.value = found.fixSummary || found.description || '';
                            impactInput.value = found.impactSummary || '';
                            if (found.techTags) {
                                tagsInput.value = found.techTags.join(', ');
                            }
                            if (found.prUrl) {
                                prInput.value = found.prUrl;
                            }
                        }
                    });
                },
                function (footer) {
                    const cancelBtn = el('button', 'btn btn--outline', 'Cancel');
                    cancelBtn.type = 'button';
                    cancelBtn.addEventListener('click', closeModal);

                    const saveBtn = el('button', 'btn btn--primary', 'Add to Portfolio');
                    saveBtn.type = 'button';
                    saveBtn.addEventListener('click', function () {
                        const title = titleInput.value.trim();
                        if (title.length < 4) {
                            errText.textContent = 'Enter a showcase title (at least 4 characters).';
                            errText.hidden = false;
                            titleInput.focus();
                            return;
                        }
                        const freshState = Store.loadState();
                        const linkedId = ticketSelect.value || 'TCK-' + (1050 + freshState.portfolio.length);
                        const tags = tagsInput.value
                            .split(',')
                            .map(function (s) { return s.trim(); })
                            .filter(Boolean);

                        freshState.portfolio.unshift({
                            id: 'PORT-' + Date.now(),
                            ticketId: linkedId,
                            title: title,
                            categoryLabel: 'Verified Fix • ' + categoryInput.value,
                            category: categoryInput.value,
                            priority: prefillTicket ? prefillTicket.priority + ' Priority' : 'High Priority',
                            impactLevel: 'High',
                            tags: tags.length ? tags : [categoryInput.value],
                            summary: summaryInput.value.trim() || 'Delivered verified fix meeting SLA target.',
                            impact: impactInput.value.trim() || 'Verified in production with zero regressions.',
                            verifiedMeta: 'Verified by Jay Cee (Lead Tech) • Added ' + Store.formatNowTimestamp(),
                            prUrl: prInput.value.trim(),
                            publicShare: true,
                            addedAt: 'Jun 8, 2024'
                        });

                        const linkedTicket = freshState.tickets.find(function (t) { return t.id === linkedId; });
                        if (linkedTicket) {
                            linkedTicket.showcased = true;
                        }

                        Store.appendAuditLog(freshState, {
                            actor: 'Dev',
                            actorAvatar: 'DV',
                            actorClass: 'avatar--blue',
                            action: 'Portfolio Updated',
                            actionBadge: 'badge--success-solid',
                            target: linkedId,
                            targetIsTicket: Boolean(linkedTicket),
                            details: currentDevName + ' added "' + title + '" to Verified Portfolio'
                        });

                        Store.saveState(freshState);
                        closeModal();
                        showToast('Added "' + title + '" to Portfolio Showcase', 'success');
                        renderAll();
                    });

                    footer.appendChild(cancelBtn);
                    footer.appendChild(saveBtn);
                }
            );
        }

        function openInspectTicketModal(ticketId) {
            const state = Store.loadState();
            const ticket = state.tickets.find(function (t) { return t.id === ticketId; });
            if (!ticket) {
                return;
            }
            openModal(
                ticket.id + ' • ' + ticket.title,
                function (body) {
                    const meta = el('div', 'workspace-meta-badges');
                    meta.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                    meta.appendChild(el('span', statusBadgeClass(ticket.status), ticket.status));
                    meta.appendChild(el('span', 'tag-neutral', ticket.category));
                    meta.appendChild(el('span', 'tag-neutral', 'Assignee: ' + (ticket.assignee || 'Unassigned')));
                    body.appendChild(meta);

                    body.appendChild(el('p', 'workspace-issue-desc', ticket.description || ticket.fixSummary || 'No details recorded.'));

                    if (ticket.leadNote) {
                        const note = el('div', 'handoff-note');
                        note.appendChild(el('div', 'handoff-note__author', 'Lead Tech Note (Jay Cee)'));
                        note.appendChild(el('div', 'handoff-note__body', ticket.leadNote));
                        body.appendChild(note);
                    }
                    if (ticket.prUrl) {
                        body.appendChild(el('p', 'field-help', 'Pull Request: ' + ticket.prUrl));
                    }
                },
                function (footer) {
                    if (ticket.status !== 'Resolved' && ticket.assignee !== currentDevName) {
                        const claimBtn = el('button', 'btn btn--outline', 'Assign / Take Ticket');
                        claimBtn.type = 'button';
                        claimBtn.addEventListener('click', function () {
                            const fresh = Store.loadState();
                            const target = fresh.tickets.find(function (t) { return t.id === ticket.id; });
                            if (target) {
                                target.assignee = currentDevName;
                                if (target.status === 'Unassigned') {
                                    target.status = 'In Progress';
                                }
                                Store.appendAuditLog(fresh, {
                                    actor: 'Dev',
                                    actorAvatar: 'DV',
                                    actorClass: 'avatar--blue',
                                    action: 'Ticket Assigned',
                                    actionBadge: 'badge--primary',
                                    target: target.id,
                                    targetIsTicket: true,
                                    details: currentDevName + ' claimed ' + target.id
                                });
                                Store.saveState(fresh);
                                uiState.activeWorkspaceTicketId = target.id;
                                closeModal();
                                showToast('Claimed ' + target.id + ' into My Queue', 'success');
                                renderAll();
                                activateModule('my-queue', true);
                            }
                        });
                        footer.appendChild(claimBtn);
                    }
                    const closeBtn = el('button', 'btn btn--primary', 'Close');
                    closeBtn.type = 'button';
                    closeBtn.addEventListener('click', closeModal);
                    footer.appendChild(closeBtn);
                }
            );
        }

        function renderDevDashboardModule(state) {
            const myTickets = getMyActiveTickets(state);
            const critCount = myTickets.filter(function (t) { return t.priority === 'Critical'; }).length;
            const dueSoonCount = myTickets.filter(function (t) { return t.overdue || t.slaMinutesLeft <= 120; }).length;
            const dev = getCurrentDevRecord(state);

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('dev-dash-kpi-active', myTickets.length);
            setTxt('dev-dash-kpi-critical', critCount);
            setTxt('dev-dash-kpi-due', dueSoonCount);
            setTxt('dev-dash-kpi-portfolio', state.portfolio.length);
            setTxt('dev-dash-portfolio-count', state.portfolio.length);
            setTxt('dev-nav-queue-badge', myTickets.length);
            setTxt('dev-nav-portfolio-badge', state.portfolio.length);
            setTxt('dev-stat-turnaround', (dev.avgResolve || '2.1h').replace('h', ' hours'));
            setTxt('dev-stat-duty', dev.dutyStatus === 'Available' ? 'Active & Available' : dev.dutyStatus);

            const inProgCount = myTickets.filter(function (t) { return t.status === 'In Progress'; }).length;
            const pendingCount = myTickets.filter(function (t) {
                return t.status === 'Pending User' || t.status === 'Awaiting Review' || t.status === 'Blocked';
            }).length;

            const tabLabels = {
                all: 'All Active (' + myTickets.length + ')',
                'In Progress': 'In Progress (' + inProgCount + ')',
                Pending: 'Pending / Review (' + pendingCount + ')'
            };
            document.querySelectorAll('#dev-dash-tabs .seg-tab').forEach(function (tab) {
                const key = tab.dataset.filter;
                const active = key === uiState.dashFilter;
                tab.classList.toggle('is-active', active);
                tab.setAttribute('aria-selected', String(active));
                tab.textContent = tabLabels[key];
            });

            let filtered = myTickets;
            if (uiState.dashFilter === 'In Progress') {
                filtered = myTickets.filter(function (t) { return t.status === 'In Progress'; });
            } else if (uiState.dashFilter === 'Pending') {
                filtered = myTickets.filter(function (t) {
                    return t.status === 'Pending User' || t.status === 'Awaiting Review' || t.status === 'Blocked';
                });
            }

            const tbody = document.getElementById('dev-dash-tbody');
            if (tbody) {
                tbody.textContent = '';
                if (!filtered.length) {
                    const tr = el('tr');
                    const td = el(
                        'td',
                        'empty-row-cell',
                        myTickets.length === 0
                            ? 'No tickets assigned to ' + currentDevName + ' yet. Visit All Assigned to claim a ticket.'
                            : 'No tickets match this tab.'
                    );
                    td.colSpan = 7;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    filtered.forEach(function (ticket) {
                        const tr = el('tr');
                        tr.appendChild(el('td', 'cell-mono', ticket.id));

                        const issueTd = el('td');
                        issueTd.appendChild(el('div', 'cell-primary', ticket.title));
                        issueTd.appendChild(el('div', 'cell-secondary', ticket.requester + ' • ' + ticket.environment));
                        tr.appendChild(issueTd);

                        tr.appendChild(el('td', '', ticket.category));

                        const priTd = el('td');
                        priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                        tr.appendChild(priTd);

                        const statTd = el('td');
                        statTd.appendChild(el('span', statusBadgeClass(ticket.status), ticket.status));
                        tr.appendChild(statTd);

                        tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                        const actTd = el('td');
                        const openBtn = el('button', 'btn btn--outline btn--xs', 'Open');
                        openBtn.type = 'button';
                        openBtn.addEventListener('click', function () {
                            uiState.activeWorkspaceTicketId = ticket.id;
                            activateModule('my-queue', true);
                            renderMyQueueModule(Store.loadState());
                        });
                        actTd.appendChild(openBtn);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            const portList = document.getElementById('dev-dash-portfolio-list');
            if (portList) {
                portList.textContent = '';
                state.portfolio.slice(0, 2).forEach(function (item) {
                    const li = el('li', 'portfolio-item');
                    const left = el('div');
                    left.appendChild(el('div', 'cell-primary', item.ticketId + ' - ' + item.title));
                    left.appendChild(el('div', 'cell-secondary', 'Added to portfolio • ' + item.addedAt));
                    li.appendChild(left);
                    li.appendChild(el('span', 'portfolio-item__tag', item.categoryLabel));
                    portList.appendChild(li);
                });
            }
        }

        function renderMyQueueModule(state) {
            const myTickets = getMyActiveTickets(state);
            const critCount = myTickets.filter(function (t) { return t.priority === 'Critical'; }).length;
            const reviewCount = myTickets.filter(function (t) { return t.status === 'Awaiting Review'; }).length;
            const inProgCount = myTickets.filter(function (t) { return t.status === 'In Progress'; }).length;
            const blockedCount = myTickets.filter(function (t) { return t.status === 'Blocked'; }).length;

            const positiveSlas = myTickets
                .filter(function (t) { return typeof t.slaMinutesLeft === 'number'; })
                .sort(function (a, b) { return a.slaMinutesLeft - b.slaMinutesLeft; });
            const shortest = positiveSlas.length ? positiveSlas[0].slaLabel.replace(' left', '') : '—';

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('queue-kpi-total', myTickets.length);
            setTxt('queue-kpi-critical', critCount);
            setTxt('queue-kpi-shortest', shortest);
            setTxt('queue-kpi-review', reviewCount);
            setTxt('queue-table-heading', 'Active Assignments (' + myTickets.length + ' tickets)');

            const tabNames = {
                all: 'All Tickets (' + myTickets.length + ')',
                'In Progress': 'In Progress (' + inProgCount + ')',
                Blocked: 'Blocked (' + blockedCount + ')',
                'Awaiting Review': 'Awaiting Review (' + reviewCount + ')'
            };
            document.querySelectorAll('#queue-filter-tabs .seg-tab').forEach(function (tab) {
                const key = tab.dataset.filter;
                const active = key === uiState.queueFilter;
                tab.classList.toggle('is-active', active);
                tab.setAttribute('aria-selected', String(active));
                tab.textContent = tabNames[key];
            });

            const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const filtered = myTickets.filter(function (t) {
                if (uiState.queueFilter !== 'all' && t.status !== uiState.queueFilter) {
                    return false;
                }
                if (query) {
                    const hay = (t.id + ' ' + t.title + ' ' + t.requester + ' ' + t.category).toLowerCase();
                    if (!hay.includes(query)) {
                        return false;
                    }
                }
                return true;
            });

            if (filtered.length && !filtered.some(function (t) { return t.id === uiState.activeWorkspaceTicketId; })) {
                uiState.activeWorkspaceTicketId = filtered[0].id;
            }

            const tbody = document.getElementById('queue-tbody');
            const selectAll = document.getElementById('queue-select-all');
            if (tbody) {
                tbody.textContent = '';
                if (!filtered.length) {
                    const tr = el('tr');
                    const td = el(
                        'td',
                        'empty-row-cell',
                        'No tickets in this queue filter. Browse All Assigned to inspect or claim team tickets.'
                    );
                    td.colSpan = 8;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    filtered.forEach(function (ticket) {
                        const isActiveRow = ticket.id === uiState.activeWorkspaceTicketId;
                        const tr = el('tr', isActiveRow ? 'is-active-row' : '');

                        const cbTd = el('td');
                        const cb = el('input', 'row-checkbox');
                        cb.type = 'checkbox';
                        cb.checked = uiState.selectedQueueIds.has(ticket.id);
                        cb.setAttribute('aria-label', 'Select ' + ticket.id);
                        cb.addEventListener('change', function () {
                            if (cb.checked) {
                                uiState.selectedQueueIds.add(ticket.id);
                            } else {
                                uiState.selectedQueueIds.delete(ticket.id);
                            }
                            setTxt('queue-selected-label', 'Selected ' + uiState.selectedQueueIds.size + ' tickets');
                        });
                        cbTd.appendChild(cb);
                        tr.appendChild(cbTd);

                        tr.appendChild(el('td', 'cell-mono', ticket.id));

                        const subjTd = el('td');
                        subjTd.appendChild(el('div', 'cell-primary', ticket.title));
                        subjTd.appendChild(el('div', 'cell-secondary', ticket.requester + ' • ' + ticket.environment));
                        tr.appendChild(subjTd);

                        tr.appendChild(el('td', '', ticket.category));

                        const priTd = el('td');
                        priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                        tr.appendChild(priTd);

                        const statTd = el('td');
                        const statSel = el('select', 'table-select');
                        statSel.setAttribute('aria-label', 'Status for ' + ticket.id);
                        ['In Progress', 'Blocked', 'Awaiting Review', 'Pending User'].forEach(function (st) {
                            const opt = document.createElement('option');
                            opt.value = st;
                            opt.textContent = st;
                            if (st === ticket.status) {
                                opt.selected = true;
                            }
                            statSel.appendChild(opt);
                        });
                        statSel.addEventListener('change', function () {
                            const fresh = Store.loadState();
                            const target = fresh.tickets.find(function (t) { return t.id === ticket.id; });
                            if (target) {
                                target.status = statSel.value;
                                Store.appendAuditLog(fresh, {
                                    actor: 'Dev',
                                    actorAvatar: 'DV',
                                    actorClass: 'avatar--blue',
                                    action: 'Ticket Updated',
                                    actionBadge: 'badge--primary',
                                    target: target.id,
                                    targetIsTicket: true,
                                    details: currentDevName + ' changed ' + target.id + ' status to ' + statSel.value
                                });
                                Store.saveState(fresh);
                                showToast(target.id + ' updated to ' + statSel.value, 'success');
                                renderAll();
                            }
                        });
                        statTd.appendChild(statSel);
                        tr.appendChild(statTd);

                        tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                        const actTd = el('td');
                        const wsBtn = el('button', 'btn btn--primary btn--xs', 'Open Workspace');
                        wsBtn.type = 'button';
                        wsBtn.addEventListener('click', function () {
                            uiState.activeWorkspaceTicketId = ticket.id;
                            renderMyQueueModule(Store.loadState());
                        });
                        actTd.appendChild(wsBtn);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            if (selectAll) {
                selectAll.checked = filtered.length > 0 && filtered.every(function (t) { return uiState.selectedQueueIds.has(t.id); });
            }
            setTxt('queue-selected-label', 'Selected ' + uiState.selectedQueueIds.size + ' tickets');

            // Render right workspace panel
            const wsHeader = document.getElementById('ws-header-title');
            const wsBody = document.getElementById('ws-content');
            const activeTicket = myTickets.find(function (t) { return t.id === uiState.activeWorkspaceTicketId; });

            if (!wsBody || !wsHeader) {
                return;
            }
            wsBody.textContent = '';

            if (!activeTicket) {
                wsHeader.textContent = 'Active Ticket Workspace';
                wsBody.appendChild(
                    el('p', 'field-help', 'Select a ticket from Active Assignments or claim one in All Assigned to begin working.')
                );
                return;
            }

            wsHeader.textContent = 'Active Ticket Workspace • ' + activeTicket.id;

            const badges = el('div', 'workspace-meta-badges');
            badges.appendChild(el('span', statusBadgeClass(activeTicket.status), activeTicket.status));
            badges.appendChild(el('span', priorityBadgeClass(activeTicket.priority), activeTicket.priority));
            wsBody.appendChild(badges);

            wsBody.appendChild(el('h3', 'workspace-issue-title', activeTicket.title));
            wsBody.appendChild(el('p', 'workspace-issue-desc', activeTicket.description));

            const handoff = el('div', 'handoff-note');
            handoff.appendChild(el('div', 'handoff-note__author', 'Lead Tech (Jay Cee)'));
            handoff.appendChild(
                el(
                    'div',
                    'handoff-note__body',
                    activeTicket.leadNote || 'Investigate root cause, attach PR link, and submit for Lead Tech review.'
                )
            );
            wsBody.appendChild(handoff);

            wsBody.appendChild(el('span', 'workspace-section-label', 'Quick Actions'));
            const stack = el('div', 'workspace-actions-stack');

            const noteInput = el('input', 'field-control');
            noteInput.type = 'text';
            noteInput.id = 'ws-progress-note';
            noteInput.value = activeTicket.progressNote || '';
            noteInput.placeholder = 'Update Progress Note';
            noteInput.setAttribute('aria-label', 'Update Progress Note');
            stack.appendChild(noteInput);

            const prGroup = el('div', 'pr-input-group');
            const prInput = el('input', 'field-control');
            prInput.type = 'text';
            prInput.id = 'ws-pr-url';
            prInput.value = activeTicket.prUrl || 'github.com/leadtech/checkout-api/pull/482';
            prInput.setAttribute('aria-label', 'Pull Request URL');
            const prBtn = el('button', 'pr-input-link', '↗');
            prBtn.type = 'button';
            prBtn.title = 'Inspect Pull Request';
            prBtn.setAttribute('aria-label', 'Inspect Pull Request');
            prBtn.addEventListener('click', function () {
                showToast('PR linked: ' + (prInput.value.trim() || 'none'), 'success');
            });
            prGroup.appendChild(prInput);
            prGroup.appendChild(prBtn);
            stack.appendChild(prGroup);

            const resolveBtn = el('button', 'btn btn--primary btn--full', '✓ Mark Resolved & Add to Portfolio');
            resolveBtn.type = 'button';
            resolveBtn.addEventListener('click', function () {
                const fresh = Store.loadState();
                const target = fresh.tickets.find(function (t) { return t.id === activeTicket.id; });
                if (!target) {
                    return;
                }
                const noteVal = noteInput.value.trim();
                const prVal = prInput.value.trim();
                target.status = 'Resolved';
                target.slaLabel = 'Met (On-Time)';
                target.overdue = false;
                target.resolvedDate = 'Jun 8, 2024';
                target.timeframe = 'This Month';
                target.resolvedIn = '1h 22m (SLA target met)';
                target.deployedTo = 'Production (v2.41.0)';
                target.verifiedBy = 'Jay Cee (Lead Tech)';
                target.prUrl = prVal;
                target.fixSummary = noteVal || target.description;
                target.impactSummary = 'Resolved within SLA with verified pull request ' + (prVal || 'attached') + '.';
                target.showcased = true;

                const alreadyInPort = fresh.portfolio.some(function (p) { return p.ticketId === target.id; });
                if (!alreadyInPort) {
                    fresh.portfolio.unshift({
                        id: 'PORT-' + Date.now(),
                        ticketId: target.id,
                        title: target.title,
                        categoryLabel: 'Verified Fix • ' + target.category,
                        category: target.category,
                        priority: target.priority + ' Priority',
                        impactLevel: 'High',
                        tags: [target.category, 'Verified Fix', target.priority],
                        summary: target.fixSummary,
                        impact: target.impactSummary,
                        verifiedMeta: 'Verified by Jay Cee (Lead Tech) • Resolved Jun 8, 2024',
                        prUrl: prVal,
                        publicShare: true,
                        addedAt: 'Jun 8, 2024'
                    });
                }

                Store.appendAuditLog(fresh, {
                    actor: 'Dev',
                    actorAvatar: 'DV',
                    actorClass: 'avatar--blue',
                    action: 'Status Resolved',
                    actionBadge: 'badge--success-solid',
                    target: target.id,
                    targetIsTicket: true,
                    details: currentDevName + ' resolved ' + target.id + ' and showcased it in Portfolio'
                });

                Store.saveState(fresh);
                uiState.activeSolutionTicketId = target.id;
                showToast(target.id + ' resolved & added to Portfolio!', 'success');
                renderAll();
            });
            stack.appendChild(resolveBtn);

            const blockerBtn = el('button', 'btn btn--danger-outline btn--full', '⚑ Flag Blocker / Need Lead');
            blockerBtn.type = 'button';
            blockerBtn.addEventListener('click', function () {
                const fresh = Store.loadState();
                const target = fresh.tickets.find(function (t) { return t.id === activeTicket.id; });
                if (target) {
                    target.status = 'Blocked';
                    target.progressNote = noteInput.value.trim() || 'Flagged blocker requiring Lead Tech escalation.';
                    target.leadNote = 'Blocked • ' + target.progressNote;
                    Store.appendAuditLog(fresh, {
                        actor: 'Dev',
                        actorAvatar: 'DV',
                        actorClass: 'avatar--blue',
                        action: 'Priority Escalated',
                        actionBadge: 'badge--danger-solid',
                        target: target.id,
                        targetIsTicket: true,
                        details: currentDevName + ' flagged blocker on ' + target.id
                    });
                    Store.saveState(fresh);
                    showToast('Flagged blocker on ' + target.id + ' for Lead Tech', 'warning');
                    renderAll();
                }
            });
            stack.appendChild(blockerBtn);

            const updateUserBtn = el('button', 'btn btn--outline btn--full', '✉ Send Update to User');
            updateUserBtn.type = 'button';
            updateUserBtn.addEventListener('click', function () {
                const fresh = Store.loadState();
                const target = fresh.tickets.find(function (t) { return t.id === activeTicket.id; });
                if (target) {
                    target.progressNote = noteInput.value.trim() || 'Sent diagnostic status update to requester.';
                    target.status = 'Pending User';
                    Store.saveState(fresh);
                    showToast('Sent progress update to ' + target.requester, 'success');
                    renderAll();
                }
            });
            stack.appendChild(updateUserBtn);

            wsBody.appendChild(stack);
        }

        function renderAllAssignedModule(state) {
            const assignedTickets = state.tickets.filter(function (t) {
                return t.status !== 'Resolved' && t.assignee;
            });
            const mineCount = assignedTickets.filter(function (t) { return t.assignee === currentDevName; }).length;
            const riskCount = assignedTickets.filter(function (t) { return t.overdue || t.slaMinutesLeft <= 90; }).length;
            const resolvedCount = state.tickets.filter(function (t) { return t.status === 'Resolved'; }).length;

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('all-kpi-mine', mineCount);
            setTxt('all-kpi-team', assignedTickets.length);
            setTxt('all-kpi-risk', riskCount);
            setTxt('all-kpi-resolved', resolvedCount);

            // Populate assignee select once cleanly
            const assigneeSel = document.getElementById('all-filter-assignee');
            if (assigneeSel) {
                const prev = assigneeSel.value || 'all';
                assigneeSel.textContent = '';
                const allOpt = document.createElement('option');
                allOpt.value = 'all';
                allOpt.textContent = 'Assignee: All Devs';
                assigneeSel.appendChild(allOpt);
                state.developers.filter(function (d) { return d.status !== 'Invited'; }).forEach(function (d) {
                    const opt = document.createElement('option');
                    opt.value = d.name;
                    opt.textContent = d.name;
                    if (d.name === prev) {
                        opt.selected = true;
                    }
                    assigneeSel.appendChild(opt);
                });
            }

            const tabLabels = {
                all: 'All Team Assigned (' + assignedTickets.length + ')',
                mine: 'Assigned to Me (' + mineCount + ')',
                'high-crit': 'High / Critical (' + assignedTickets.filter(function (t) {
                    return t.priority === 'High' || t.priority === 'Critical';
                }).length + ')',
                review: 'Pending Review (' + assignedTickets.filter(function (t) {
                    return t.status === 'Awaiting Review' || t.status === 'Pending User';
                }).length + ')',
                blocked: 'Stuck / Blocked (' + assignedTickets.filter(function (t) {
                    return t.status === 'Blocked';
                }).length + ')'
            };
            document.querySelectorAll('#all-assigned-tabs .seg-tab').forEach(function (tab) {
                const key = tab.dataset.tab;
                const active = key === uiState.allAssignedTab;
                tab.classList.toggle('is-active', active);
                tab.setAttribute('aria-selected', String(active));
                tab.textContent = tabLabels[key];
            });

            const catFilter = (document.getElementById('all-filter-cat') || {}).value || 'all';
            const priFilter = (document.getElementById('all-filter-pri') || {}).value || 'all';
            const devFilter = (document.getElementById('all-filter-assignee') || {}).value || 'all';
            const slaFilter = (document.getElementById('all-filter-sla') || {}).value || 'all';
            const localQuery = ((document.getElementById('all-assigned-search') || {}).value || '').trim().toLowerCase();
            const globalQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const query = localQuery || globalQuery;

            const filtered = assignedTickets.filter(function (t) {
                if (uiState.allAssignedTab === 'mine' && t.assignee !== currentDevName) { return false; }
                if (uiState.allAssignedTab === 'high-crit' && t.priority !== 'High' && t.priority !== 'Critical') { return false; }
                if (uiState.allAssignedTab === 'review' && t.status !== 'Awaiting Review' && t.status !== 'Pending User') { return false; }
                if (uiState.allAssignedTab === 'blocked' && t.status !== 'Blocked') { return false; }
                if (catFilter !== 'all' && t.category !== catFilter) { return false; }
                if (priFilter !== 'all' && t.priority !== priFilter) { return false; }
                if (devFilter !== 'all' && t.assignee !== devFilter) { return false; }
                if (slaFilter === 'overdue' && !t.overdue && t.slaMinutesLeft > 90) { return false; }
                if (slaFilter === 'healthy' && (t.overdue || t.slaMinutesLeft <= 90)) { return false; }
                if (query) {
                    const hay = (t.id + ' ' + t.title + ' ' + t.requester + ' ' + t.assignee + ' ' + t.category).toLowerCase();
                    if (!hay.includes(query)) { return false; }
                }
                return true;
            });

            const tbody = document.getElementById('all-assigned-tbody');
            if (!tbody) {
                return;
            }
            tbody.textContent = '';

            if (!filtered.length) {
                const tr = el('tr');
                const td = el('td', 'empty-row-cell', 'No assigned tickets match the selected filters.');
                td.colSpan = 8;
                tr.appendChild(td);
                tbody.appendChild(tr);
                return;
            }

            filtered.forEach(function (ticket) {
                const tr = el('tr');
                tr.appendChild(el('td', 'cell-mono', ticket.id));

                const subjTd = el('td');
                subjTd.appendChild(el('div', 'cell-primary', ticket.title));
                subjTd.appendChild(el('div', 'cell-secondary', ticket.requester + ' • ' + ticket.environment));
                tr.appendChild(subjTd);

                tr.appendChild(el('td', '', ticket.category));

                const priTd = el('td');
                priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                tr.appendChild(priTd);

                const devTd = el('td');
                const isMe = ticket.assignee === currentDevName;
                devTd.textContent = isMe ? ticket.assignee + ' (Me)' : ticket.assignee;
                tr.appendChild(devTd);

                const statTd = el('td');
                statTd.appendChild(el('span', statusBadgeClass(ticket.status), ticket.status));
                tr.appendChild(statTd);

                tr.appendChild(el('td', slaTextClass(ticket), ticket.slaLabel));

                const actTd = el('td');
                const btn = el('button', 'btn btn--outline btn--xs', isMe ? 'View Workspace' : 'Inspect');
                btn.type = 'button';
                btn.addEventListener('click', function () {
                    if (isMe) {
                        uiState.activeWorkspaceTicketId = ticket.id;
                        activateModule('my-queue', true);
                        renderMyQueueModule(Store.loadState());
                    } else {
                        openInspectTicketModal(ticket.id);
                    }
                });
                actTd.appendChild(btn);
                tr.appendChild(actTd);

                tbody.appendChild(tr);
            });
        }

        function renderResolvedHistoryModule(state) {
            const resolvedTickets = state.tickets.filter(function (t) {
                return t.status === 'Resolved';
            });
            const showcasedCount = resolvedTickets.filter(function (t) { return t.showcased; }).length;

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('resolved-kpi-count', resolvedTickets.length);
            setTxt('resolved-kpi-showcased', showcasedCount + ' / ' + resolvedTickets.length);

            const tabNames = {
                all: 'All Resolved (' + resolvedTickets.length + ')',
                showcased: 'Portfolio Showcased (' + showcasedCount + ')',
                'not-showcased': 'Not Showcased (' + (resolvedTickets.length - showcasedCount) + ')'
            };
            document.querySelectorAll('#resolved-tabs .seg-tab').forEach(function (tab) {
                const key = tab.dataset.tab;
                const active = key === uiState.resolvedTab;
                tab.classList.toggle('is-active', active);
                tab.setAttribute('aria-selected', String(active));
                tab.textContent = tabNames[key];
            });

            const catFilter = (document.getElementById('resolved-filter-cat') || {}).value || 'all';
            const priFilter = (document.getElementById('resolved-filter-pri') || {}).value || 'all';
            const localQuery = ((document.getElementById('resolved-search-input') || {}).value || '').trim().toLowerCase();
            const globalQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const query = localQuery || globalQuery;

            const filtered = resolvedTickets.filter(function (t) {
                if (uiState.resolvedTab === 'showcased' && !t.showcased) { return false; }
                if (uiState.resolvedTab === 'not-showcased' && t.showcased) { return false; }
                if (catFilter !== 'all' && t.category !== catFilter) { return false; }
                if (priFilter !== 'all' && t.priority !== priFilter) { return false; }
                if (query) {
                    const hay = (t.id + ' ' + t.title + ' ' + t.requester + ' ' + t.category).toLowerCase();
                    if (!hay.includes(query)) { return false; }
                }
                return true;
            });

            if (filtered.length && !filtered.some(function (t) { return t.id === uiState.activeSolutionTicketId; })) {
                uiState.activeSolutionTicketId = filtered[0].id;
            }

            const tbody = document.getElementById('resolved-tbody');
            if (tbody) {
                tbody.textContent = '';
                if (!filtered.length) {
                    const tr = el('tr');
                    const td = el('td', 'empty-row-cell', 'No resolved tickets match this filter.');
                    td.colSpan = 8;
                    tr.appendChild(td);
                    tbody.appendChild(tr);
                } else {
                    filtered.forEach(function (ticket) {
                        const isActiveRow = ticket.id === uiState.activeSolutionTicketId;
                        const tr = el('tr', isActiveRow ? 'is-active-row' : '');
                        tr.appendChild(el('td', 'cell-mono', ticket.id));

                        const subjTd = el('td');
                        subjTd.appendChild(el('div', 'cell-primary', ticket.title));
                        subjTd.appendChild(el('div', 'cell-secondary', ticket.requester));
                        tr.appendChild(subjTd);

                        tr.appendChild(el('td', '', ticket.category));

                        const priTd = el('td');
                        priTd.appendChild(el('span', priorityBadgeClass(ticket.priority), ticket.priority));
                        tr.appendChild(priTd);

                        tr.appendChild(el('td', 'cell-nowrap', ticket.resolvedDate || 'Jun 8, 2024'));
                        tr.appendChild(el('td', 'text-success text-medium', ticket.slaLabel));

                        const portTd = el('td');
                        if (ticket.showcased) {
                            portTd.appendChild(el('span', 'badge badge--success-soft', 'Showcased'));
                        } else {
                            const addBtn = el('button', 'btn btn--outline btn--xs', '+ Add to Portfolio');
                            addBtn.type = 'button';
                            addBtn.addEventListener('click', function () {
                                openAddPortfolioModal(ticket);
                            });
                            portTd.appendChild(addBtn);
                        }
                        tr.appendChild(portTd);

                        const actTd = el('td');
                        const viewBtn = el('button', 'btn btn--outline btn--xs', 'View Solution');
                        viewBtn.type = 'button';
                        viewBtn.addEventListener('click', function () {
                            uiState.activeSolutionTicketId = ticket.id;
                            renderResolvedHistoryModule(Store.loadState());
                        });
                        actTd.appendChild(viewBtn);
                        tr.appendChild(actTd);

                        tbody.appendChild(tr);
                    });
                }
            }

            // Solution Overview Right Panel
            const solHeader = document.getElementById('solution-header-title');
            const solBody = document.getElementById('solution-overview-body');
            const selected = resolvedTickets.find(function (t) { return t.id === uiState.activeSolutionTicketId; });

            if (!solBody || !solHeader) {
                return;
            }
            solBody.textContent = '';

            if (!selected) {
                solHeader.textContent = 'Solution Overview';
                solBody.appendChild(el('p', 'field-help', 'Select a resolved ticket to inspect its fix details.'));
                return;
            }

            solHeader.textContent = 'Solution Overview • ' + selected.id;

            const badges = el('div', 'workspace-meta-badges');
            badges.appendChild(el('span', 'badge badge--success-soft', 'Resolved'));
            badges.appendChild(el('span', priorityBadgeClass(selected.priority), selected.priority));
            badges.appendChild(el('span', 'badge badge--tertiary-soft', 'SLA Met'));
            solBody.appendChild(badges);

            solBody.appendChild(el('h3', 'workspace-issue-title', selected.title));
            solBody.appendChild(
                el(
                    'p',
                    'cell-secondary',
                    'Resolved on ' + (selected.resolvedDate || 'Jun 8, 2024') + ' • Verified by ' + (selected.verifiedBy || 'Lead Tech (Jay Cee)')
                )
            );

            solBody.appendChild(el('span', 'workspace-section-label', 'Summary of Fix'));
            solBody.appendChild(el('p', 'workspace-issue-desc', selected.fixSummary || selected.description));

            solBody.appendChild(el('span', 'workspace-section-label', 'Metrics & Impact'));
            const metrics = el('div', 'stats-list');
            const m1 = el('div', 'stats-row');
            m1.appendChild(el('span', 'stats-row__label', 'Resolved in:'));
            m1.appendChild(el('strong', 'stats-row__main', selected.resolvedIn || '2h 10m'));
            metrics.appendChild(m1);

            const m2 = el('div', 'stats-row');
            m2.appendChild(el('span', 'stats-row__label', 'PR Link:'));
            m2.appendChild(el('span', 'link-ref', selected.prUrl || 'github.com/leadtech/core/pull/410'));
            metrics.appendChild(m2);

            const m3 = el('div', 'stats-row');
            m3.appendChild(el('span', 'stats-row__label', 'Deployed to:'));
            m3.appendChild(el('strong', 'stats-row__main', selected.deployedTo || 'Production'));
            metrics.appendChild(m3);
            solBody.appendChild(metrics);

            const callout = el('div', 'solution-callout');
            callout.appendChild(el('span', 'solution-callout__title', 'Portfolio Status'));
            if (selected.showcased) {
                callout.appendChild(
                    el('p', 'solution-callout__text', '✓ This item is added to your Portfolio Showcase and visible on your public dev profile.')
                );
                const jumpBtn = el('button', 'btn btn--outline btn--full', 'View in Portfolio');
                jumpBtn.type = 'button';
                jumpBtn.addEventListener('click', function () {
                    activateModule('portfolio', true);
                });
                callout.appendChild(jumpBtn);
            } else {
                callout.appendChild(
                    el('p', 'solution-callout__text', 'Not yet showcased. Promote this verified fix to highlight your impact.')
                );
                const promoteBtn = el('button', 'btn btn--primary btn--full', '+ Add to Portfolio');
                promoteBtn.type = 'button';
                promoteBtn.addEventListener('click', function () {
                    openAddPortfolioModal(selected);
                });
                callout.appendChild(promoteBtn);
            }
            solBody.appendChild(callout);
        }

        function renderPortfolioModule(state) {
            const resolvedCount = state.tickets.filter(function (t) { return t.status === 'Resolved'; }).length;
            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('port-kpi-items', state.portfolio.length);
            setTxt('port-kpi-resolved', resolvedCount);
            setTxt('port-ratio-val', state.portfolio.length + ' / ' + resolvedCount + ' tickets');

            const slug = currentDevName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const urlBox = document.getElementById('port-public-url');
            if (urlBox) {
                urlBox.textContent = 'leadengine.ledtech.com/p/' + (slug || 'developer');
            }

            const toggleBtn = document.getElementById('port-public-toggle-btn');
            if (toggleBtn) {
                toggleBtn.classList.toggle('is-on', Boolean(state.portfolioPublicEnabled));
                toggleBtn.textContent = state.portfolioPublicEnabled ? 'Public / Active' : 'Private / Hidden';
            }

            const shareFilter = (document.getElementById('port-filter-share') || {}).value || 'all';
            const catFilter = (document.getElementById('port-filter-category') || {}).value || 'all';
            const localQuery = ((document.getElementById('port-search-input') || {}).value || '').trim().toLowerCase();
            const globalQuery = searchInput ? searchInput.value.trim().toLowerCase() : '';
            const query = localQuery || globalQuery;

            const filtered = state.portfolio.filter(function (item) {
                if (shareFilter === 'public' && !item.publicShare) { return false; }
                if (shareFilter === 'private' && item.publicShare) { return false; }
                if (catFilter !== 'all' && item.category !== catFilter) { return false; }
                if (query) {
                    const hay = (item.ticketId + ' ' + item.title + ' ' + item.summary + ' ' + item.tags.join(' ')).toLowerCase();
                    if (!hay.includes(query)) { return false; }
                }
                return true;
            });

            const list = document.getElementById('port-showcase-list');
            if (!list) {
                return;
            }
            list.textContent = '';

            if (!filtered.length) {
                list.appendChild(el('p', 'field-help', 'No portfolio showcase items match your filters.'));
                return;
            }

            filtered.forEach(function (item) {
                const card = el('div', 'showcase-card');

                const top = el('div', 'showcase-card__top');
                top.appendChild(el('h3', 'showcase-card__title', item.ticketId + ' • ' + item.title));
                top.appendChild(el('span', 'showcase-card__meta', item.categoryLabel));
                card.appendChild(top);

                const tagRow = el('div', 'tag-row');
                item.tags.forEach(function (tag) {
                    const isPri = tag.toLowerCase().includes('priority');
                    tagRow.appendChild(el('span', isPri ? 'badge badge--danger-soft' : 'tag-neutral', tag));
                });
                card.appendChild(tagRow);

                card.appendChild(el('p', 'showcase-card__desc', item.summary));

                const impact = el('p', 'showcase-card__impact');
                const strong = el('strong', '', 'Measurable Impact: ');
                impact.appendChild(strong);
                impact.appendChild(document.createTextNode(item.impact));
                card.appendChild(impact);

                const footer = el('div', 'showcase-card__footer');
                footer.appendChild(el('span', 'showcase-card__verified', item.verifiedMeta));

                const actions = el('div', 'action-group');

                const editBtn = el('button', 'btn btn--outline btn--xs', 'Edit Item');
                editBtn.type = 'button';
                editBtn.addEventListener('click', function () {
                    let editTitle;
                    let editImpact;
                    openModal(
                        'Edit Portfolio Showcase • ' + item.ticketId,
                        function (body) {
                            const g1 = el('div', 'field-group');
                            const l1 = el('label', 'field-label', 'Title');
                            l1.setAttribute('for', 'edit-port-title');
                            editTitle = el('input', 'field-control');
                            editTitle.id = 'edit-port-title';
                            editTitle.value = item.title;
                            g1.appendChild(l1);
                            g1.appendChild(editTitle);
                            body.appendChild(g1);

                            const g2 = el('div', 'field-group');
                            const l2 = el('label', 'field-label', 'Measurable Impact');
                            l2.setAttribute('for', 'edit-port-impact');
                            editImpact = el('textarea', 'field-textarea');
                            editImpact.id = 'edit-port-impact';
                            editImpact.value = item.impact;
                            g2.appendChild(l2);
                            g2.appendChild(editImpact);
                            body.appendChild(g2);
                        },
                        function (footerModal) {
                            const cancel = el('button', 'btn btn--outline', 'Cancel');
                            cancel.type = 'button';
                            cancel.addEventListener('click', closeModal);
                            const save = el('button', 'btn btn--primary', 'Save');
                            save.type = 'button';
                            save.addEventListener('click', function () {
                                const fresh = Store.loadState();
                                const target = fresh.portfolio.find(function (p) { return p.id === item.id; });
                                if (target) {
                                    target.title = editTitle.value.trim() || target.title;
                                    target.impact = editImpact.value.trim() || target.impact;
                                    Store.saveState(fresh);
                                    closeModal();
                                    showToast('Updated portfolio card', 'success');
                                    renderAll();
                                }
                            });
                            footerModal.appendChild(cancel);
                            footerModal.appendChild(save);
                        }
                    );
                });

                const copyBtn = el('button', 'btn btn--outline btn--xs', 'Copy Link');
                copyBtn.type = 'button';
                copyBtn.addEventListener('click', function () {
                    const link = 'https://leadengine.ledtech.com/p/' + (slug || 'dev') + '/' + item.ticketId.toLowerCase();
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(link).catch(function () {});
                    }
                    showToast('Copied showcase link for ' + item.ticketId, 'success');
                });

                const shareBtn = el(
                    'button',
                    'toggle-pill-btn' + (item.publicShare ? ' is-on' : ''),
                    'Public Share: ' + (item.publicShare ? 'ON' : 'OFF')
                );
                shareBtn.type = 'button';
                shareBtn.addEventListener('click', function () {
                    const fresh = Store.loadState();
                    const target = fresh.portfolio.find(function (p) { return p.id === item.id; });
                    if (target) {
                        target.publicShare = !target.publicShare;
                        Store.saveState(fresh);
                        renderPortfolioModule(fresh);
                    }
                });

                actions.appendChild(editBtn);
                actions.appendChild(copyBtn);
                actions.appendChild(shareBtn);
                footer.appendChild(actions);
                card.appendChild(footer);
                list.appendChild(card);
            });
        }

        function renderProfileModule(state) {
            const dev = getCurrentDevRecord(state);
            const myCount = getMyActiveTickets(state).length;
            const openSlots = Math.max(0, dev.maxCapacity - myCount);

            const setTxt = function (id, val) {
                const n = document.getElementById(id);
                if (n) { n.textContent = String(val); }
            };
            setTxt('prof-kpi-status', dev.dutyStatus || 'Available');
            setTxt('prof-kpi-capacity', myCount + ' / ' + dev.maxCapacity + ' Active');
            setTxt('prof-kpi-cap-sub', openSlots + ' ticket slots open');
            setTxt('prof-kpi-domain', (dev.primaryFocus || dev.specialty).split('/')[0].trim());
            setTxt('prof-kpi-stack-sub', dev.stackTags.slice(0, 3).join(' • '));
            setTxt('prof-display-name', dev.name);
            setTxt('prof-display-role', dev.roleTitle || dev.specialty + ' Developer');
            setTxt('prof-display-email', dev.email);
            setTxt('prof-align-assigned', myCount + ' active');
            setTxt('prof-align-open', openSlots + ' tickets');

            const avatarCircle = document.getElementById('prof-avatar-circle');
            if (avatarCircle) {
                avatarCircle.textContent = dev.initials;
                avatarCircle.className = 'avatar avatar--lg ' + (dev.avatarClass || 'avatar--blue');
            }

            const capInput = document.getElementById('prof-cap-input');
            const hoursInput = document.getElementById('prof-hours-input');
            const focusSelect = document.getElementById('prof-focus-select');
            if (capInput) { capInput.value = String(dev.maxCapacity); }
            if (hoursInput) { hoursInput.value = dev.workingHours || 'Mon - Fri, 9:00 AM - 5:30 PM (EST)'; }
            if (focusSelect && dev.primaryFocus) {
                focusSelect.value = dev.primaryFocus;
            }

            document.querySelectorAll('#prof-duty-grid .duty-option').forEach(function (label) {
                const radio = label.querySelector('input[type="radio"]');
                const match = radio && radio.value === (dev.dutyStatus || 'Available');
                if (radio) { radio.checked = match; }
                label.classList.toggle('is-selected', Boolean(match));
            });

            const prefAuto = document.getElementById('pref-auto-auth');
            const prefSlack = document.getElementById('pref-slack-crit');
            const prefDigest = document.getElementById('pref-daily-digest');
            const prefPort = document.getElementById('pref-auto-portfolio');
            if (prefAuto) { prefAuto.checked = Boolean(dev.routingPrefs.autoAssignAuth); }
            if (prefSlack) { prefSlack.checked = Boolean(dev.routingPrefs.slackCritical); }
            if (prefDigest) { prefDigest.checked = Boolean(dev.routingPrefs.dailyDigest); }
            if (prefPort) { prefPort.checked = Boolean(dev.routingPrefs.autoSuggestPortfolio); }

            // Stack tags chips
            const chipsBox = document.getElementById('prof-stack-chips');
            if (chipsBox) {
                chipsBox.textContent = '';
                dev.stackTags.forEach(function (tag) {
                    const chip = el('span', 'skill-chip');
                    chip.appendChild(document.createTextNode(tag));
                    const rm = el('button', 'skill-chip__remove', '×');
                    rm.type = 'button';
                    rm.setAttribute('aria-label', 'Remove ' + tag);
                    rm.addEventListener('click', function () {
                        const fresh = Store.loadState();
                        const d = getCurrentDevRecord(fresh);
                        d.stackTags = d.stackTags.filter(function (item) { return item !== tag; });
                        Store.saveState(fresh);
                        renderProfileModule(fresh);
                    });
                    chip.appendChild(rm);
                    chipsBox.appendChild(chip);
                });
            }

            // OOO schedule list
            const oooBox = document.getElementById('prof-ooo-list');
            if (oooBox) {
                oooBox.textContent = '';
                if (!dev.oooSchedules.length) {
                    oooBox.appendChild(el('p', 'field-help', 'Upcoming Out of Office: No upcoming OOO scheduled'));
                } else {
                    dev.oooSchedules.forEach(function (entry, idx) {
                        const row = el('div', 'stats-row');
                        row.appendChild(el('span', 'cell-primary', entry.dates + ' — ' + entry.reason));
                        const delBtn = el('button', 'link-btn link-btn--sm', 'Remove');
                        delBtn.type = 'button';
                        delBtn.addEventListener('click', function () {
                            const fresh = Store.loadState();
                            const d = getCurrentDevRecord(fresh);
                            d.oooSchedules.splice(idx, 1);
                            Store.saveState(fresh);
                            renderProfileModule(fresh);
                        });
                        row.appendChild(delBtn);
                        oooBox.appendChild(row);
                    });
                }
            }

            // Weekly coverage grid
            const weekGrid = document.getElementById('prof-weekly-grid');
            if (weekGrid) {
                weekGrid.textContent = '';
                dev.weeklyCoverage.forEach(function (dayObj, idx) {
                    const pill = el('button', 'day-pill' + (dayObj.active ? ' is-active' : ''));
                    pill.type = 'button';
                    pill.appendChild(el('span', 'day-pill__name', dayObj.day));
                    pill.appendChild(el('span', 'day-pill__hours', dayObj.active ? '9:00 AM\n5:30 PM' : 'Offline'));
                    pill.addEventListener('click', function () {
                        const fresh = Store.loadState();
                        const d = getCurrentDevRecord(fresh);
                        const targetDay = d.weeklyCoverage[idx];
                        targetDay.active = !targetDay.active;
                        targetDay.hours = targetDay.active ? '9:00 AM - 5:30 PM' : 'Offline';
                        Store.saveState(fresh);
                        renderProfileModule(fresh);
                    });
                    weekGrid.appendChild(pill);
                });
            }
        }

        function renderNotifications(state) {
            if (!notifyList) {
                return;
            }
            notifyList.textContent = '';
            const myUrgent = getMyActiveTickets(state).filter(function (t) {
                return t.priority === 'Critical' || t.leadNote;
            });
            if (notifyDot) {
                notifyDot.hidden = uiState.alertsRead || myUrgent.length === 0;
            }
            if (!myUrgent.length) {
                const empty = el('div', 'popover-menu__item');
                empty.appendChild(el('span', 'popover-menu__item-sub', 'No unread alerts or Lead Tech handoff notes.'));
                notifyList.appendChild(empty);
                return;
            }
            myUrgent.slice(0, 4).forEach(function (t) {
                const btn = el('button', 'popover-menu__item');
                btn.type = 'button';
                btn.appendChild(el('span', 'popover-menu__item-title', t.id + ' • ' + t.title));
                btn.appendChild(el('span', 'popover-menu__item-sub', t.leadNote || t.slaLabel));
                btn.addEventListener('click', function () {
                    closeAllPopovers();
                    uiState.activeWorkspaceTicketId = t.id;
                    activateModule('my-queue', true);
                    renderMyQueueModule(Store.loadState());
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
                return (t.id + ' ' + t.title + ' ' + t.requester + ' ' + t.category).toLowerCase().includes(query);
            }).slice(0, 5);
            const matchingPort = state.portfolio.filter(function (p) {
                return (p.ticketId + ' ' + p.title + ' ' + p.tags.join(' ')).toLowerCase().includes(query);
            }).slice(0, 3);

            searchResultsList.textContent = '';
            if (!matchingTickets.length && !matchingPort.length) {
                const empty = el('div', 'popover-menu__item');
                empty.appendChild(el('span', 'popover-menu__item-sub', 'No tickets or portfolio items matched "' + query + '".'));
                searchResultsList.appendChild(empty);
            } else {
                matchingTickets.forEach(function (t) {
                    const btn = el('button', 'popover-menu__item');
                    btn.type = 'button';
                    btn.appendChild(el('span', 'popover-menu__item-title', t.id + ' — ' + t.title));
                    btn.appendChild(el('span', 'popover-menu__item-sub', t.status + ' • ' + (t.assignee || 'Unassigned')));
                    btn.addEventListener('click', function () {
                        closeAllPopovers();
                        if (t.status === 'Resolved') {
                            uiState.activeSolutionTicketId = t.id;
                            activateModule('resolved-history', true);
                            renderResolvedHistoryModule(Store.loadState());
                        } else if (t.assignee === currentDevName) {
                            uiState.activeWorkspaceTicketId = t.id;
                            activateModule('my-queue', true);
                            renderMyQueueModule(Store.loadState());
                        } else {
                            openInspectTicketModal(t.id);
                        }
                    });
                    searchResultsList.appendChild(btn);
                });
                matchingPort.forEach(function (p) {
                    const btn = el('button', 'popover-menu__item');
                    btn.type = 'button';
                    btn.appendChild(el('span', 'popover-menu__item-title', 'Portfolio: ' + p.title));
                    btn.appendChild(el('span', 'popover-menu__item-sub', p.categoryLabel));
                    btn.addEventListener('click', function () {
                        closeAllPopovers();
                        activateModule('portfolio', true);
                    });
                    searchResultsList.appendChild(btn);
                });
            }
            searchResultsPopover.hidden = false;
        }

        function saveProfileForm() {
            const fresh = Store.loadState();
            const dev = getCurrentDevRecord(fresh);
            const selectedRadio = document.querySelector('#prof-duty-grid input[name="dutyStatus"]:checked');
            const capInput = document.getElementById('prof-cap-input');
            const hoursInput = document.getElementById('prof-hours-input');
            const focusSelect = document.getElementById('prof-focus-select');

            if (selectedRadio) {
                dev.dutyStatus = selectedRadio.value;
                dev.status = selectedRadio.value === 'Out of Office' ? 'Out of Office' : 'Active';
            }
            if (capInput) {
                dev.maxCapacity = Math.max(1, Math.min(15, parseInt(capInput.value, 10) || 5));
            }
            if (hoursInput) {
                dev.workingHours = hoursInput.value.trim() || dev.workingHours;
            }
            if (focusSelect) {
                dev.primaryFocus = focusSelect.value;
            }

            dev.routingPrefs = {
                autoAssignAuth: Boolean((document.getElementById('pref-auto-auth') || {}).checked),
                slackCritical: Boolean((document.getElementById('pref-slack-crit') || {}).checked),
                dailyDigest: Boolean((document.getElementById('pref-daily-digest') || {}).checked),
                autoSuggestPortfolio: Boolean((document.getElementById('pref-auto-portfolio') || {}).checked)
            };

            Store.appendAuditLog(fresh, {
                actor: 'Dev',
                actorAvatar: 'DV',
                actorClass: 'avatar--blue',
                action: 'Profile Updated',
                actionBadge: 'badge--tertiary',
                target: dev.email,
                targetIsTicket: false,
                details: currentDevName + ' saved availability (' + dev.dutyStatus + ') & capacity (' + dev.maxCapacity + ')'
            });

            Store.saveState(fresh);
            showToast('Developer profile & availability saved', 'success');
            renderAll();
        }

        function renderAll() {
            const state = Store.loadState();
            syncIdentityChrome(state);
            renderDevDashboardModule(state);
            renderMyQueueModule(state);
            renderAllAssignedModule(state);
            renderResolvedHistoryModule(state);
            renderPortfolioModule(state);
            renderProfileModule(state);
            renderNotifications(state);
        }

        function activateModule(moduleId, updateHash) {
            const safeModuleId = Object.prototype.hasOwnProperty.call(DEV_MODULE_META, moduleId)
                ? moduleId
                : 'dashboard';
            uiState.activeModule = safeModuleId;
            const meta = DEV_MODULE_META[safeModuleId];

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
            if (topbarPrimaryBtn) {
                topbarPrimaryBtn.textContent = meta.topBtnLabel;
                topbarPrimaryBtn.className =
                    safeModuleId === 'profile-availability' ? 'btn btn--primary btn--sm' : 'btn btn--outline btn--sm';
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

        // Topbar contextual primary button
        if (topbarPrimaryBtn) {
            topbarPrimaryBtn.addEventListener('click', function () {
                if (uiState.activeModule === 'profile-availability') {
                    saveProfileForm();
                } else if (uiState.activeModule === 'portfolio') {
                    const box = document.getElementById('port-public-url');
                    const link = box ? box.textContent.trim() : 'leadengine.ledtech.com/p/dev';
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText('https://' + link).catch(function () {});
                    }
                    showToast('Public portfolio link copied: https://' + link, 'success');
                } else {
                    openAddPortfolioModal(null);
                }
            });
        }

        if (topbarStatusPill) {
            topbarStatusPill.addEventListener('click', function () {
                const fresh = Store.loadState();
                const dev = getCurrentDevRecord(fresh);
                const order = ['Available', 'Busy', 'Out of Office'];
                const next = order[(order.indexOf(dev.dutyStatus || 'Available') + 1) % order.length];
                dev.dutyStatus = next;
                dev.status = next === 'Out of Office' ? 'Out of Office' : 'Active';
                Store.saveState(fresh);
                showToast('Duty status switched to ' + next, 'success');
                renderAll();
            });
        }

        if (topbarSearchBtn && searchInput) {
            topbarSearchBtn.addEventListener('click', function () {
                searchInput.focus();
            });
        }

        // Sidebar & jump navigation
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

        // Dashboard tabs & actions
        document.querySelectorAll('#dev-dash-tabs .seg-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.dashFilter = tab.dataset.filter || 'all';
                renderDevDashboardModule(Store.loadState());
            });
        });

        const devDashAddPortBtn = document.getElementById('dev-dash-add-portfolio-btn');
        if (devDashAddPortBtn) {
            devDashAddPortBtn.addEventListener('click', function () {
                openAddPortfolioModal(null);
            });
        }

        const openHandoffBtn = document.getElementById('open-handoff-note-btn');
        if (openHandoffBtn) {
            openHandoffBtn.addEventListener('click', function () {
                uiState.activeWorkspaceTicketId = 'TCK-1042';
                activateModule('my-queue', true);
                renderMyQueueModule(Store.loadState());
            });
        }

        // My Queue tabs & bulk actions
        document.querySelectorAll('#queue-filter-tabs .seg-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.queueFilter = tab.dataset.filter || 'all';
                renderMyQueueModule(Store.loadState());
            });
        });

        const selectAllQueue = document.getElementById('queue-select-all');
        if (selectAllQueue) {
            selectAllQueue.addEventListener('change', function () {
                const state = Store.loadState();
                const visible = getMyActiveTickets(state).filter(function (t) {
                    return uiState.queueFilter === 'all' || t.status === uiState.queueFilter;
                });
                if (selectAllQueue.checked) {
                    visible.forEach(function (t) { uiState.selectedQueueIds.add(t.id); });
                } else {
                    visible.forEach(function (t) { uiState.selectedQueueIds.delete(t.id); });
                }
                renderMyQueueModule(state);
            });
        }

        function applyBulkQueueStatus(nextStatus) {
            if (!uiState.selectedQueueIds.size) {
                showToast('Select at least one ticket checkbox first.', 'warning');
                return;
            }
            const fresh = Store.loadState();
            let updated = 0;
            fresh.tickets.forEach(function (t) {
                if (uiState.selectedQueueIds.has(t.id)) {
                    t.status = nextStatus;
                    updated += 1;
                }
            });
            if (updated) {
                Store.appendAuditLog(fresh, {
                    actor: 'Dev',
                    actorAvatar: 'DV',
                    actorClass: 'avatar--blue',
                    action: 'Bulk Status Update',
                    actionBadge: 'badge--primary',
                    target: updated + ' tickets',
                    targetIsTicket: false,
                    details: currentDevName + ' marked ' + updated + ' ticket(s) as ' + nextStatus
                });
                Store.saveState(fresh);
                uiState.selectedQueueIds.clear();
                showToast('Updated ' + updated + ' ticket(s) to ' + nextStatus, 'success');
                renderAll();
            }
        }

        const bulkBlockedBtn = document.getElementById('bulk-mark-blocked-btn');
        const bulkInProgBtn = document.getElementById('bulk-in-progress-btn');
        const bulkReviewBtn = document.getElementById('bulk-request-review-btn');
        if (bulkBlockedBtn) { bulkBlockedBtn.addEventListener('click', function () { applyBulkQueueStatus('Blocked'); }); }
        if (bulkInProgBtn) { bulkInProgBtn.addEventListener('click', function () { applyBulkQueueStatus('In Progress'); }); }
        if (bulkReviewBtn) { bulkReviewBtn.addEventListener('click', function () { applyBulkQueueStatus('Awaiting Review'); }); }

        // All Assigned tabs & filters
        document.querySelectorAll('#all-assigned-tabs .seg-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.allAssignedTab = tab.dataset.tab || 'all';
                renderAllAssignedModule(Store.loadState());
            });
        });
        ['all-filter-cat', 'all-filter-pri', 'all-filter-assignee', 'all-filter-sla'].forEach(function (id) {
            const node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    renderAllAssignedModule(Store.loadState());
                });
            }
        });
        const allSearch = document.getElementById('all-assigned-search');
        if (allSearch) {
            allSearch.addEventListener('input', function () {
                renderAllAssignedModule(Store.loadState());
            });
        }
        const exportAllBtn = document.getElementById('export-all-assigned-btn');
        if (exportAllBtn) {
            exportAllBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const rows = [['Ticket ID', 'Subject', 'Category', 'Priority', 'Assignee', 'Status', 'SLA']];
                state.tickets.filter(function (t) { return t.status !== 'Resolved' && t.assignee; }).forEach(function (t) {
                    rows.push([
                        t.id,
                        '"' + t.title.replace(/"/g, '""') + '"',
                        t.category,
                        t.priority,
                        t.assignee,
                        t.status,
                        t.slaLabel
                    ]);
                });
                Store.downloadTextFile('team-assigned-tickets.csv', rows.map(function (r) { return r.join(','); }).join('\n'), 'text/csv;charset=utf-8');
                showToast('Exported team assigned tickets CSV', 'success');
            });
        }

        // Resolved History tabs & filters
        document.querySelectorAll('#resolved-tabs .seg-tab').forEach(function (tab) {
            tab.addEventListener('click', function () {
                uiState.resolvedTab = tab.dataset.tab || 'all';
                renderResolvedHistoryModule(Store.loadState());
            });
        });
        ['resolved-filter-cat', 'resolved-filter-pri'].forEach(function (id) {
            const node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    renderResolvedHistoryModule(Store.loadState());
                });
            }
        });
        const resSearch = document.getElementById('resolved-search-input');
        if (resSearch) {
            resSearch.addEventListener('input', function () {
                renderResolvedHistoryModule(Store.loadState());
            });
        }

        // Portfolio filters & export
        const portAddBtn = document.getElementById('port-add-job-btn');
        if (portAddBtn) {
            portAddBtn.addEventListener('click', function () {
                openAddPortfolioModal(null);
            });
        }
        ['port-filter-share', 'port-filter-category'].forEach(function (id) {
            const node = document.getElementById(id);
            if (node) {
                node.addEventListener('change', function () {
                    renderPortfolioModule(Store.loadState());
                });
            }
        });
        const portSearch = document.getElementById('port-search-input');
        if (portSearch) {
            portSearch.addEventListener('input', function () {
                renderPortfolioModule(Store.loadState());
            });
        }
        const portPublicToggle = document.getElementById('port-public-toggle-btn');
        if (portPublicToggle) {
            portPublicToggle.addEventListener('click', function () {
                const fresh = Store.loadState();
                fresh.portfolioPublicEnabled = !fresh.portfolioPublicEnabled;
                Store.saveState(fresh);
                showToast(
                    fresh.portfolioPublicEnabled ? 'Public developer portfolio enabled' : 'Public developer portfolio set to private',
                    'success'
                );
                renderPortfolioModule(fresh);
            });
        }
        const portShareBtn = document.getElementById('port-share-link-btn');
        if (portShareBtn) {
            portShareBtn.addEventListener('click', function () {
                const box = document.getElementById('port-public-url');
                const link = box ? box.textContent.trim() : 'leadengine.ledtech.com/p/dev';
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText('https://' + link).catch(function () {});
                }
                showToast('Copied public portfolio URL: https://' + link, 'success');
            });
        }
        const portDownloadBtn = document.getElementById('port-download-report-btn');
        if (portDownloadBtn) {
            portDownloadBtn.addEventListener('click', function () {
                const state = Store.loadState();
                const lines = [
                    '# Verified Engineering Portfolio — ' + currentDevName,
                    '',
                    'Generated by Lead Engine Dev Portal',
                    'Total Verified Showcase Items: ' + state.portfolio.length,
                    ''
                ];
                state.portfolio.forEach(function (p) {
                    lines.push('## ' + p.ticketId + ' — ' + p.title);
                    lines.push('- Category: ' + p.categoryLabel);
                    lines.push('- Stack: ' + p.tags.join(', '));
                    lines.push('- Summary: ' + p.summary);
                    lines.push('- Impact: ' + p.impact);
                    lines.push('- Verification: ' + p.verifiedMeta);
                    lines.push('');
                });
                Store.downloadTextFile('verified-portfolio-report.md', lines.join('\n'), 'text/markdown;charset=utf-8');
                showToast('Downloaded Verified Portfolio Report', 'success');
            });
        }

        // Profile & Availability handlers
        const profileForm = document.getElementById('profile-settings-form');
        if (profileForm) {
            profileForm.addEventListener('submit', function (event) {
                event.preventDefault();
                saveProfileForm();
            });
        }
        document.querySelectorAll('#prof-duty-grid input[name="dutyStatus"]').forEach(function (radio) {
            radio.addEventListener('change', function () {
                document.querySelectorAll('#prof-duty-grid .duty-option').forEach(function (label) {
                    const r = label.querySelector('input[type="radio"]');
                    label.classList.toggle('is-selected', Boolean(r && r.checked));
                });
            });
        });
        const cycleAvatarBtn = document.getElementById('prof-cycle-avatar-btn');
        if (cycleAvatarBtn) {
            cycleAvatarBtn.addEventListener('click', function () {
                const fresh = Store.loadState();
                const dev = getCurrentDevRecord(fresh);
                const nextTone = AVATAR_TONES[(AVATAR_TONES.indexOf(dev.avatarClass) + 1) % AVATAR_TONES.length];
                dev.avatarClass = nextTone;
                Store.saveState(fresh);
                renderAll();
            });
        }
        const addSkillBtn = document.getElementById('prof-add-skill-btn');
        const newSkillInput = document.getElementById('prof-new-skill-input');
        function addSkillTag() {
            if (!newSkillInput) {
                return;
            }
            const val = newSkillInput.value.trim();
            if (!val) {
                return;
            }
            const fresh = Store.loadState();
            const dev = getCurrentDevRecord(fresh);
            if (!dev.stackTags.some(function (t) { return t.toLowerCase() === val.toLowerCase(); })) {
                dev.stackTags.push(val);
                Store.saveState(fresh);
                renderProfileModule(fresh);
            }
            newSkillInput.value = '';
        }
        if (addSkillBtn) {
            addSkillBtn.addEventListener('click', addSkillTag);
        }
        if (newSkillInput) {
            newSkillInput.addEventListener('keydown', function (event) {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    addSkillTag();
                }
            });
        }

        const scheduleOooBtn = document.getElementById('prof-schedule-ooo-btn');
        if (scheduleOooBtn) {
            scheduleOooBtn.addEventListener('click', function () {
                let datesInput;
                let reasonInput;
                openModal(
                    'Schedule Out of Office',
                    function (body) {
                        const g1 = el('div', 'field-group');
                        const l1 = el('label', 'field-label', 'Date Range');
                        l1.setAttribute('for', 'ooo-dates');
                        datesInput = el('input', 'field-control');
                        datesInput.id = 'ooo-dates';
                        datesInput.placeholder = 'e.g., Jun 18 - Jun 20';
                        g1.appendChild(l1);
                        g1.appendChild(datesInput);
                        body.appendChild(g1);

                        const g2 = el('div', 'field-group');
                        const l2 = el('label', 'field-label', 'Coverage / Reason');
                        l2.setAttribute('for', 'ooo-reason');
                        reasonInput = el('input', 'field-control');
                        reasonInput.id = 'ooo-reason';
                        reasonInput.placeholder = 'e.g., Handoff covered by Jordan K.';
                        g2.appendChild(l2);
                        g2.appendChild(reasonInput);
                        body.appendChild(g2);
                    },
                    function (footer) {
                        const cancel = el('button', 'btn btn--outline', 'Cancel');
                        cancel.type = 'button';
                        cancel.addEventListener('click', closeModal);
                        const save = el('button', 'btn btn--primary', 'Schedule OOO');
                        save.type = 'button';
                        save.addEventListener('click', function () {
                            const dates = datesInput.value.trim();
                            if (!dates) {
                                datesInput.focus();
                                return;
                            }
                            const fresh = Store.loadState();
                            const dev = getCurrentDevRecord(fresh);
                            dev.oooSchedules.push({
                                dates: dates,
                                reason: reasonInput.value.trim() || 'Planned PTO'
                            });
                            Store.saveState(fresh);
                            closeModal();
                            showToast('Scheduled OOO: ' + dates, 'success');
                            renderProfileModule(fresh);
                        });
                        footer.appendChild(cancel);
                        footer.appendChild(save);
                    }
                );
            });
        }

        // Global Search & Notifications & Account Menu
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                const state = Store.loadState();
                renderGlobalSearchResults(state);
                renderMyQueueModule(state);
                renderAllAssignedModule(state);
                renderResolvedHistoryModule(state);
                renderPortfolioModule(state);
            });
            searchInput.addEventListener('focus', function () {
                if (searchInput.value.trim()) {
                    renderGlobalSearchResults(Store.loadState());
                }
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
                if (notifyDot) { notifyDot.hidden = true; }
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

        if (switchToLeadBtn) {
            switchToLeadBtn.addEventListener('click', function () {
                Store.setSession({
                    id: 'acct-leadtech',
                    username: 'leadtech',
                    email: 'lead@leadtech.com',
                    displayName: 'Lead Engineer',
                    role: 'leadtech',
                    roleLabel: 'Lead Tech',
                    specialty: 'Engineering Lead',
                    initials: 'LE',
                    avatarClass: 'avatar--lead',
                    signedInAt: new Date().toISOString()
                });
                window.location.href = '../leadteach/dashboard.html';
            });
        }

        if (resetDemoBtn) {
            resetDemoBtn.addEventListener('click', function () {
                Store.resetState();
                closeAllPopovers();
                uiState.alertsRead = false;
                uiState.selectedQueueIds.clear();
                showToast('Demo data restored to seed state', 'success');
                renderAll();
            });
        }

        function signOut() {
            Store.clearSession();
            window.location.href = '../index.html';
        }
        if (logoutBtn) { logoutBtn.addEventListener('click', signOut); }
        if (menuSignoutBtn) { menuSignoutBtn.addEventListener('click', signOut); }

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
        document.addEventListener('DOMContentLoaded', initDevPortal);
    } else {
        initDevPortal();
    }
})();
