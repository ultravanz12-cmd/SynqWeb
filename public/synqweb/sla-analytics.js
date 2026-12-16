'use strict';

(function () {
    const view = document.getElementById('view-sla-analytics');
    if (!view) return;

    const rangeBar = document.getElementById('sla-range-bar');
    const priorityBtn = document.getElementById('sla-filter-priority');
    const categoryBtn = document.getElementById('sla-filter-category');
    const exportBtn = document.getElementById('sla-export-btn');
    const settingsBtn = document.getElementById('sla-settings-btn');

    const kpiCompliance = document.getElementById('sla-kpi-compliance');
    const kpiComplianceSub = document.getElementById('sla-kpi-compliance-sub');
    const kpiResponse = document.getElementById('sla-kpi-response');
    const kpiResponseSub = document.getElementById('sla-kpi-response-sub');
    const kpiResolution = document.getElementById('sla-kpi-resolution');
    const kpiResolutionSub = document.getElementById('sla-kpi-resolution-sub');
    const kpiBreaches = document.getElementById('sla-kpi-breaches');
    const kpiBreachesSub = document.getElementById('sla-kpi-breaches-sub');

    const bars = {
        critical: document.getElementById('sla-bar-critical'),
        high: document.getElementById('sla-bar-high'),
        medium: document.getElementById('sla-bar-medium'),
        low: document.getElementById('sla-bar-low'),
    };

    const PRIORITIES = ['all', 'critical', 'high', 'medium', 'low'];
    const state = {
        tickets: [],
        range: '30',
        priorityIdx: 0,
        categoryIdx: 0,
        categories: ['all'],
    };

    // The login token lives in the signed-in session (same key as every portal)
    function getToken() {
        try {
            const raw = sessionStorage.getItem('ticketing_active_session');
            const session = raw ? JSON.parse(raw) : null;
            return session && session.token ? String(session.token) : '';
        } catch {
            return '';
        }
    }

    function formatDuration(ms) {
        if (!Number.isFinite(ms) || ms < 0) return '--';
        const mins = Math.round(ms / 60000);
        if (mins < 60) return mins + ' mins';
        const hrs = (ms / 3600000).toFixed(1);
        return hrs + ' hrs';
    }

    function setChipLabel(btn, prefix, value) {
        if (!btn) return;
        btn.textContent = '';
        btn.appendChild(document.createTextNode(prefix + ': '));
        const strong = document.createElement('strong');
        strong.textContent = value;
        btn.appendChild(strong);
    }

    function getFilteredTickets() {
        const now = Date.now();
        const days = state.range === 'all' ? null : Number(state.range);
        const cutoff = days ? now - days * 86400000 : 0;
        const prio = PRIORITIES[state.priorityIdx];
        const cat = state.categories[state.categoryIdx] || 'all';

        return state.tickets.filter((t) => {
            if (cutoff && new Date(t.createdAt).getTime() < cutoff) return false;
            if (prio !== 'all' && t.priority !== prio) return false;
            if (cat !== 'all' && t.category !== cat) return false;
            return true;
        });
    }

    function updateBar(rect, pct) {
        if (!rect) return;
        const clamped = Math.max(0, Math.min(100, pct));
        const maxH = 144; // y=20 to y=164
        const h = Math.round((clamped / 100) * maxH);
        const y = 164 - h;
        rect.setAttribute('y', String(y));
        rect.setAttribute('height', String(h));
    }

    function render() {
        const list = getFilteredTickets();
        const total = list.length;

        // 1. SLA Compliance
        const compliant = list.filter((t) => t.slaState === 'on_track' || t.slaState === 'met').length;
        const compliancePct = total ? Math.round((compliant / total) * 1000) / 10 : null;
        if (kpiCompliance) {
            kpiCompliance.textContent = compliancePct === null ? '--' : compliancePct + '%';
        }
        if (kpiComplianceSub) {
            kpiComplianceSub.textContent = total
                ? compliant + ' of ' + total + ' tickets within SLA'
                : 'No tickets in selected range';
        }

        // 2. Avg First Response (createdAt -> assignedAt/startedAt)
        const responseTimes = list
            .map((t) => {
                const start = new Date(t.createdAt).getTime();
                const first = t.assignedAt || t.startedAt;
                if (!first) return null;
                return new Date(first).getTime() - start;
            })
            .filter((v) => v !== null && v >= 0);
        const avgResp = responseTimes.length
            ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
            : null;
        if (kpiResponse) kpiResponse.textContent = avgResp === null ? '--' : formatDuration(avgResp);
        if (kpiResponseSub) {
            kpiResponseSub.textContent = responseTimes.length
                ? 'Based on ' + responseTimes.length + ' assigned ticket(s)'
                : 'No assigned tickets yet';
        }

        // 3. Avg Time to Resolution
        const resTimes = list
            .map((t) => {
                const end = t.resolvedAt || t.closedAt;
                if (!end) return null;
                return new Date(end).getTime() - new Date(t.createdAt).getTime();
            })
            .filter((v) => v !== null && v >= 0);
        const avgRes = resTimes.length ? resTimes.reduce((a, b) => a + b, 0) / resTimes.length : null;
        if (kpiResolution) kpiResolution.textContent = avgRes === null ? '--' : formatDuration(avgRes);
        if (kpiResolutionSub) {
            kpiResolutionSub.textContent = resTimes.length
                ? 'Based on ' + resTimes.length + ' resolved ticket(s)'
                : 'No resolved tickets yet';
        }

        // 4. SLA Breaches
        const breaches = list.filter((t) => t.slaState === 'overdue' || t.slaState === 'missed');
        if (kpiBreaches) kpiBreaches.textContent = String(breaches.length);
        if (kpiBreachesSub) {
            const crit = breaches.filter((t) => t.priority === 'critical').length;
            const high = breaches.filter((t) => t.priority === 'high').length;
            kpiBreachesSub.textContent = breaches.length
                ? crit + ' Critical \u2022 ' + high + ' High priority'
                : 'No overdue or missed tickets';
        }

        // 5. Priority Bars
        for (const p of ['critical', 'high', 'medium', 'low']) {
            const group = list.filter((t) => t.priority === p);
            const pct = group.length
                ? (group.filter((t) => t.slaState === 'on_track' || t.slaState === 'met').length / group.length) * 100
                : 0;
            updateBar(bars[p], pct);
        }
    }

    async function loadAnalytics() {
        const token = getToken();
        if (!token) return;
        try {
            const res = await fetch('/api/tickets?limit=100', {
                headers: { Authorization: 'Bearer ' + token },
            });
            if (!res.ok) return;
            const data = await res.json();
            state.tickets = Array.isArray(data.tickets) ? data.tickets : [];
            const cats = Array.from(new Set(state.tickets.map((t) => t.category).filter(Boolean)));
            state.categories = ['all', ...cats];
            if (state.categoryIdx >= state.categories.length) state.categoryIdx = 0;
            render();
        } catch (err) {
            console.error('[SLA Analytics] Failed to load:', err);
        }
    }

    if (rangeBar) {
        rangeBar.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-range]');
            if (!btn) return;
            state.range = btn.getAttribute('data-range') || '30';
            rangeBar.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
            render();
        });
    }

    if (priorityBtn) {
        priorityBtn.addEventListener('click', () => {
            state.priorityIdx = (state.priorityIdx + 1) % PRIORITIES.length;
            const label = PRIORITIES[state.priorityIdx];
            setChipLabel(priorityBtn, 'Priority', label === 'all' ? 'All' : label.charAt(0).toUpperCase() + label.slice(1));
            render();
        });
    }

    if (categoryBtn) {
        categoryBtn.addEventListener('click', () => {
            state.categoryIdx = (state.categoryIdx + 1) % state.categories.length;
            const label = state.categories[state.categoryIdx];
            setChipLabel(categoryBtn, 'Category', label === 'all' ? 'All' : label);
            render();
        });
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            const list = getFilteredTickets();
            const header = ['Code', 'Title', 'Category', 'Priority', 'Status', 'SLA State', 'Created At', 'Due At'];
            const rows = list.map((t) => [
                t.code,
                '"' + String(t.title || '').replace(/"/g, '""') + '"',
                '"' + String(t.category || '').replace(/"/g, '""') + '"',
                t.priority,
                t.status,
                t.slaState,
                t.createdAt,
                t.dueAt,
            ]);
            const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'synqweb-sla-report.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        });
    }

    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            const nav = document.querySelector('[data-module="settings"]');
            if (nav) nav.click();
        });
    }

    const slaNav = document.querySelector('[data-module="sla-analytics"]');
    if (slaNav) {
        slaNav.addEventListener('click', loadAnalytics);
    }

    loadAnalytics();
})();
