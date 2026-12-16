(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';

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
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const contentPane = document.querySelector('.content');

        // Enforce role-based routing when an active dev session visits the Lead Tech portal
        const session = getActiveSession();
        if (session && session.role === 'dev') {
            window.location.replace('../dev/dev-dashboard.html');
            return;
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
            const safeModuleId = Object.prototype.hasOwnProperty.call(MODULE_META, moduleId)
                ? moduleId
                : 'dashboard';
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
            if (event.key === 'Escape') {
                setSidebarOpen(false);
            }
        });

        // Populate signed-in user name if session exists (still allows direct UI preview)
        if (session && session.displayName && sidebarUserName) {
            sidebarUserName.textContent = session.displayName;
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', function () {
                clearActiveSession();
                window.location.href = '../login.html';
            });
        }

        // Activate initial module from URL hash or default to dashboard
        const initialModule = window.location.hash.replace(/^#/, '') || 'dashboard';
        activateModule(initialModule, false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
        initDashboard();
    }
})();
