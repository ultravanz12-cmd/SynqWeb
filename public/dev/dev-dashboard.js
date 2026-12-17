(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';

    const DEV_MODULE_META = {
        dashboard: {
            section: 'Dashboard',
            page: 'Developer Overview',
            searchPlaceholder: 'Search ticket ID, description, or logs...',
            title: 'Dev Portal | SynqWeb'
        },
        'my-queue': {
            section: 'My Queue',
            page: 'Active Work Queue',
            searchPlaceholder: 'Search queued tickets or blockers...',
            title: 'My Queue | Dev Portal'
        },
        'all-assigned': {
            section: 'All Assigned',
            page: 'Assigned Tickets',
            searchPlaceholder: 'Search assigned ticket ID or reporter...',
            title: 'All Assigned | Dev Portal'
        },
        'resolved-history': {
            section: 'Resolved History',
            page: 'Completed Tickets',
            searchPlaceholder: 'Search resolved tickets or fix notes...',
            title: 'Resolved History | Dev Portal'
        },
        'enduser-accounts': {
            section: 'End User Accounts',
            page: 'Create Accounts',
            searchPlaceholder: 'Search End User accounts...',
            title: 'End User Accounts | Dev Portal'
        },
        portfolio: {
            section: 'Portfolio',
            page: 'Verified Work Showcase',
            searchPlaceholder: 'Search verified portfolio items...',
            title: 'Portfolio | Dev Portal'
        },
        'profile-availability': {
            section: 'Profile & Availability',
            page: 'Duty Status & Preferences',
            searchPlaceholder: 'Search profile settings or skills...',
            title: 'Profile & Availability | Dev Portal'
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

    function initDevPortal() {
        const navButtons = Array.from(document.querySelectorAll('.nav-item[data-module]'));
        const jumpButtons = Array.from(document.querySelectorAll('[data-module-jump]'));
        const moduleViews = Array.from(document.querySelectorAll('.module-view'));
        const breadcrumbSection = document.getElementById('breadcrumb-section');
        const breadcrumbPage = document.getElementById('breadcrumb-page');
        const searchInput = document.getElementById('global-search-input');
        const globalSearchWrap = searchInput ? searchInput.closest('.global-search') : null;
        const sidebar = document.getElementById('app-sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        const mobileMenuBtn = document.getElementById('mobile-menu-btn');
        const logoutBtn = document.getElementById('logout-btn');
        const topbarLogoutBtn = document.getElementById('topbar-logout-btn');
        const sidebarUserName = document.getElementById('sidebar-user-name');
        const sidebarUserRole = document.getElementById('sidebar-user-role');
        const topbarUserName = document.getElementById('topbar-user-name');
        const contentPane = document.querySelector('.content');

        // Each account type has its own portal; send Super Admins, Admins and End Users there
        const session = getActiveSession();
        if (session && (session.role === 'leadtech' || session.role === 'admin')) {
            window.location.replace('../synqweb/dashboard.html');
            return;
        }
        if (session && session.role === 'enduser') {
            window.location.replace('../enduser/portal.html');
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
            const safeModuleId = Object.prototype.hasOwnProperty.call(DEV_MODULE_META, moduleId)
                ? moduleId
                : 'dashboard';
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
                // The top-bar search filters tickets; the accounts screen has its own search box
                globalSearchWrap.hidden = safeModuleId === 'enduser-accounts';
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

        navButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                const targetModule = button.dataset.module;
                if (targetModule) {
                    activateModule(targetModule, true);
                }
            });
        });

        jumpButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                const targetModule = button.dataset.moduleJump;
                if (targetModule) {
                    activateModule(targetModule, true);
                }
            });
        });

        window.addEventListener('hashchange', function () {
            const hashModule = window.location.hash.replace(/^#/, '');
            activateModule(hashModule || 'dashboard', false);
        });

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

        if (session && session.displayName) {
            if (sidebarUserName) {
                sidebarUserName.textContent = session.displayName;
            }
            if (topbarUserName) {
                topbarUserName.textContent = session.displayName;
            }
            if (session.roleLabel && sidebarUserRole) {
                sidebarUserRole.textContent = session.roleLabel;
            }
        }

        async function performLogout() {
            if (window.SynqAudit && typeof window.SynqAudit.notifyLogout === 'function') {
                await window.SynqAudit.notifyLogout('manual');
            }
            clearActiveSession();
            window.location.href = '../login.html';
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', performLogout);
        }

        if (topbarLogoutBtn) {
            topbarLogoutBtn.addEventListener('click', performLogout);
        }

        const initialModule = window.location.hash.replace(/^#/, '') || 'dashboard';
        activateModule(initialModule, false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDevPortal);
    } else {
        initDevPortal();
    }
})();
