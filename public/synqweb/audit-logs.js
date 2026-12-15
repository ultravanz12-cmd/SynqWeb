'use strict';

(function () {
    const view = document.getElementById('view-audit-logs');
    if (!view) return;

    const tbody = document.getElementById('audit-logs-tbody');
    const exportBtn = document.getElementById('audit-export-btn');
    const kpiTotal = document.getElementById('audit-kpi-total');
    const kpiLead = document.getElementById('audit-kpi-lead');
    const kpiDevs = document.getElementById('audit-kpi-devs');
    const kpiCritical = document.getElementById('audit-kpi-critical');

    let currentEvents = [];

    function getToken() {
        try {
            return sessionStorage.getItem('synqweb_token') || localStorage.getItem('synqweb_token') || '';
        } catch {
            return '';
        }
    }

    function formatTime(iso) {
        if (!iso) return '--';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '--';
        return d.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    }

    function initials(name) {
        const parts = String(name || 'SY').trim().split(/\s+/);
        return (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '');
    }

    function formatAction(type) {
        const labels = {
            reported: 'Ticket Reported',
            assigned: 'Ticket Assigned',
            reassigned: 'Ticket Reassigned',
            priority_changed: 'Priority Changed',
            started: 'Work Started',
            resolved: 'Ticket Resolved',
            reopened: 'Ticket Reopened',
            confirmed: 'Fix Confirmed',
            closed: 'Ticket Closed',
        };
        return labels[type] || String(type || 'Event');
    }

    function badgeClass(type) {
        if (type === 'assigned' || type === 'reassigned') return 'badge badge--primary';
        if (type === 'resolved' || type === 'confirmed' || type === 'closed') return 'badge badge--success';
        if (type === 'reopened' || type === 'priority_changed') return 'badge badge--warning';
        return 'badge badge--neutral';
    }

    function renderRows(events) {
        if (!tbody) return;
        tbody.textContent = '';

        if (!events.length) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 6;
            td.className = 'text-muted';
            td.textContent = 'No audit events recorded yet.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        const frag = document.createDocumentFragment();
        for (const ev of events) {
            const tr = document.createElement('tr');

            const tdTime = document.createElement('td');
            tdTime.className = 'cell-nowrap';
            tdTime.textContent = formatTime(ev.at);
            tr.appendChild(tdTime);

            const tdActor = document.createElement('td');
            const actorWrap = document.createElement('div');
            actorWrap.className = 'actor-cell';
            const avatar = document.createElement('span');
            avatar.className = 'avatar avatar--xs ' + (ev.actorRole === 'leadtech' ? 'avatar--lead' : 'avatar--blue');
            avatar.setAttribute('aria-hidden', 'true');
            avatar.textContent = initials(ev.actorName).toUpperCase();
            const actorName = document.createElement('span');
            actorName.textContent = ev.actorName || 'System';
            actorWrap.appendChild(avatar);
            actorWrap.appendChild(actorName);
            tdActor.appendChild(actorWrap);
            tr.appendChild(tdActor);

            const tdAction = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = badgeClass(ev.type);
            badge.textContent = formatAction(ev.type);
            tdAction.appendChild(badge);
            tr.appendChild(tdAction);

            const tdTarget = document.createElement('td');
            const ref = document.createElement('span');
            ref.className = 'link-ref';
            ref.textContent = ev.ticketCode;
            tdTarget.appendChild(ref);
            tr.appendChild(tdTarget);

            const tdDetails = document.createElement('td');
            const parts = [ev.ticketTitle];
            if (ev.assigneeName) parts.push('Assignee: ' + ev.assigneeName);
            if (ev.note) parts.push('Note: ' + ev.note);
            tdDetails.textContent = parts.filter(Boolean).join(' \u2022 ');
            tr.appendChild(tdDetails);

            const tdSource = document.createElement('td');
            tdSource.className = 'cell-nowrap text-muted';
            tdSource.textContent = ev.actorRole ? ev.actorRole.toUpperCase() + ' Portal' : 'PostgreSQL';
            tr.appendChild(tdSource);

            frag.appendChild(tr);
        }

        tbody.appendChild(frag);
    }

    async function loadAuditLogs() {
        const token = getToken();
        if (!token) return;
        const headers = { Authorization: 'Bearer ' + token };

        try {
            const [tRes, teamRes] = await Promise.all([
                fetch('/api/tickets?limit=25', { headers }),
                fetch('/api/workspace/team', { headers }),
            ]);

            if (teamRes.ok) {
                const teamData = await teamRes.json();
                const members = Array.isArray(teamData.members) ? teamData.members : [];
                if (kpiDevs) kpiDevs.textContent = members.length + ' active';
            }

            if (!tRes.ok) return;
            const tData = await tRes.json();
            const tickets = Array.isArray(tData.tickets) ? tData.tickets : [];

            const details = await Promise.all(
                tickets.map((t) =>
                    fetch('/api/tickets/' + encodeURIComponent(t.id), { headers })
                        .then((r) => (r.ok ? r.json() : null))
                        .catch(() => null)
                )
            );

            const events = [];
            for (const d of details) {
                const ticket = d && d.ticket;
                if (!ticket || !Array.isArray(ticket.history)) continue;
                for (const h of ticket.history) {
                    events.push({
                        ...h,
                        ticketCode: ticket.code,
                        ticketTitle: ticket.title,
                    });
                }
            }

            events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
            currentEvents = events;

            if (kpiTotal) kpiTotal.textContent = String(events.length);
            if (kpiLead) {
                kpiLead.textContent = String(events.filter((e) => e.actorRole === 'leadtech').length);
            }
            if (kpiCritical) {
                kpiCritical.textContent = String(events.filter((e) => e.priority === 'critical').length);
            }

            renderRows(events);
        } catch (err) {
            console.error('[Audit Logs] Failed to load:', err);
        }
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Ticket', 'Details'];
            const rows = currentEvents.map((e) => [
                e.at,
                '"' + String(e.actorName || '').replace(/"/g, '""') + '"',
                e.actorRole || '',
                formatAction(e.type),
                e.ticketCode,
                '"' + String(e.note || e.ticketTitle || '').replace(/"/g, '""') + '"',
            ]);
            const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'synqweb-audit-logs.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        });
    }

    const auditNav = document.querySelector('[data-module="audit-logs"]');
    if (auditNav) {
        auditNav.addEventListener('click', loadAuditLogs);
    }

    loadAuditLogs();
})();
