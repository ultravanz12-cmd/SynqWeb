(() => {
    'use strict';

    const PORTFOLIO_ITEMS = [
        {
            id: 'SW-P01',
            title: 'SynqWeb Ticketing & SLA Portal',
            category: 'Web App',
            description: 'Role-based application support and project tracking platform with PostgreSQL persistence, audit logs, and SLA analytics.',
            system: 'SynqWeb Core',
            owner: 'Platform Team',
            completedDate: '2026-12',
            verifiedBy: 'Admin',
            slaMet: true
        },
        {
            id: 'SW-P02',
            title: 'End User Issue Submission Portal',
            category: 'Web App',
            description: 'Streamlined reporting workflow allowing staff to submit bugs with screenshots, track status updates, and confirm resolutions.',
            system: 'End User Portal',
            owner: 'Frontend Team',
            completedDate: '2026-11',
            verifiedBy: 'End User',
            slaMet: true
        },
        {
            id: 'SW-P03',
            title: 'Developer Ticket Queue & Workspace',
            category: 'Web App',
            description: 'Dedicated developer dashboard for managing assigned tickets, sub-end-user accounts, and resolution history.',
            system: 'Developer Portal',
            owner: 'Dev Portal Team',
            completedDate: '2026-11',
            verifiedBy: 'Admin',
            slaMet: true
        },
        {
            id: 'SW-P04',
            title: 'PostgreSQL Health & Container Stack',
            category: 'Infrastructure',
            description: 'Multi-stage Docker setup with non-root execution, graceful shutdown handling, and /health and /ready readiness probes.',
            system: 'Deployment Pipeline',
            owner: 'Infrastructure Team',
            completedDate: '2026-10',
            verifiedBy: 'Admin',
            slaMet: true
        },
        {
            id: 'SW-P05',
            title: 'Mobile Responsive Portal Pass',
            category: 'Mobile',
            description: 'Updated dashboard layouts, tables, and forms for tablet and mobile viewports with zero horizontal overflow.',
            system: 'Design System',
            owner: 'UI Engineering',
            completedDate: '2026-10',
            verifiedBy: 'End User',
            slaMet: true
        },
        {
            id: 'SW-P06',
            title: 'Automated Audit Log CSV Export',
            category: 'Maintenance',
            description: 'Resolved export formatting edge cases and improved query performance for large historical audit log downloads.',
            system: 'Audit Module',
            owner: 'Backend Team',
            completedDate: '2026-09',
            verifiedBy: 'End User',
            slaMet: true
        }
    ];

    const state = {
        category: 'All',
        query: ''
    };

    const gridEl = document.getElementById('portfolio-grid');
    const emptyEl = document.getElementById('empty-state');
    const statusEl = document.getElementById('results-status');
    const searchEl = document.getElementById('portfolio-search');
    const filterContainer = document.getElementById('filter-buttons');
    const resetBtn = document.getElementById('reset-filters-btn');
    const metricTotal = document.getElementById('metric-total');
    const metricCategories = document.getElementById('metric-categories');
    const metricVerified = document.getElementById('metric-verified');
    const metricSla = document.getElementById('metric-sla');

    function updateMetrics() {
        const categories = new Set(PORTFOLIO_ITEMS.map((item) => item.category));
        const verifiedCount = PORTFOLIO_ITEMS.filter((item) => Boolean(item.verifiedBy)).length;
        const slaCount = PORTFOLIO_ITEMS.filter((item) => item.slaMet).length;
        const slaPercent = PORTFOLIO_ITEMS.length
            ? Math.round((slaCount / PORTFOLIO_ITEMS.length) * 100)
            : 0;

        if (metricTotal) metricTotal.textContent = String(PORTFOLIO_ITEMS.length);
        if (metricCategories) metricCategories.textContent = String(categories.size);
        if (metricVerified) metricVerified.textContent = String(verifiedCount);
        if (metricSla) metricSla.textContent = `${slaPercent}%`;
    }

    function createMetaPair(label, value) {
        const wrapper = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.textContent = value;
        wrapper.appendChild(dt);
        wrapper.appendChild(dd);
        return wrapper;
    }

    function createCard(item) {
        const article = document.createElement('article');
        article.className = 'project-card';

        const top = document.createElement('div');
        top.className = 'card-top';

        const categoryBadge = document.createElement('span');
        categoryBadge.className = 'category-badge';
        categoryBadge.textContent = item.category;

        const verifiedBadge = document.createElement('span');
        verifiedBadge.className = 'verified-badge';
        verifiedBadge.textContent = `Verified: ${item.verifiedBy}`;

        top.appendChild(categoryBadge);
        top.appendChild(verifiedBadge);

        const title = document.createElement('h3');
        title.textContent = item.title;

        const desc = document.createElement('p');
        desc.className = 'project-desc';
        desc.textContent = item.description;

        const meta = document.createElement('dl');
        meta.className = 'card-meta';
        meta.appendChild(createMetaPair('System', item.system));
        meta.appendChild(createMetaPair('Owner', item.owner));
        meta.appendChild(createMetaPair('Completed', item.completedDate));
        meta.appendChild(createMetaPair('SLA', item.slaMet ? 'Met' : 'Missed'));

        article.appendChild(top);
        article.appendChild(title);
        article.appendChild(desc);
        article.appendChild(meta);

        return article;
    }

    function getFilteredItems() {
        const normalizedQuery = state.query.trim().toLowerCase();
        return PORTFOLIO_ITEMS.filter((item) => {
            const matchesCategory = state.category === 'All' || item.category === state.category;
            if (!matchesCategory) return false;
            if (!normalizedQuery) return true;
            return (
                item.title.toLowerCase().includes(normalizedQuery) ||
                item.description.toLowerCase().includes(normalizedQuery) ||
                item.system.toLowerCase().includes(normalizedQuery) ||
                item.owner.toLowerCase().includes(normalizedQuery)
            );
        });
    }

    function render() {
        if (!gridEl) return;

        const filtered = getFilteredItems();
        gridEl.textContent = '';

        const fragment = document.createDocumentFragment();
        filtered.forEach((item) => {
            fragment.appendChild(createCard(item));
        });
        gridEl.appendChild(fragment);

        if (emptyEl) {
            emptyEl.hidden = filtered.length > 0;
        }

        if (statusEl) {
            const label = filtered.length === 1 ? 'item' : 'items';
            statusEl.textContent = `Showing ${filtered.length} of ${PORTFOLIO_ITEMS.length} portfolio ${label}.`;
        }
    }

    function setActiveCategory(category) {
        state.category = category;
        if (filterContainer) {
            const buttons = filterContainer.querySelectorAll('.filter-btn');
            buttons.forEach((btn) => {
                const isActive = btn.dataset.category === category;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });
        }
        render();
    }

    function debounce(fn, delay) {
        let timerId = null;
        return (...args) => {
            window.clearTimeout(timerId);
            timerId = window.setTimeout(() => fn(...args), delay);
        };
    }

    function init() {
        updateMetrics();
        render();

        if (searchEl) {
            const handleSearch = debounce((event) => {
                state.query = event.target.value;
                render();
            }, 150);
            searchEl.addEventListener('input', handleSearch);
        }

        if (filterContainer) {
            filterContainer.addEventListener('click', (event) => {
                const button = event.target.closest('.filter-btn');
                if (!button || !button.dataset.category) return;
                setActiveCategory(button.dataset.category);
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                state.query = '';
                if (searchEl) searchEl.value = '';
                setActiveCategory('All');
                if (searchEl) searchEl.focus();
            });
        }
    }

    init();
})();
