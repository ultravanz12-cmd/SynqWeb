// Figma pages for dashboard.html. Sample data only; resets on refresh.
(() => {
  const main = document.querySelector('main'), home = [...main.children];
  const view = main.appendChild(document.createElement('div'));
  view.className = 'hidden space-y-4';
  let current = 'Dashboard', tab = 0, picked = null, actor = 'All', action = 'All';

  teamMembers.push({ id: 'liam', name: 'Liam Foster', role: 'Mobile', active: 0, max: 4, initials: 'LF' }, { id: 'marcus', name: 'Marcus Vance', role: 'Infrastructure', active: 5, max: 5, initials: 'MV' });
  tickets.push({ id: 'TCK-1031', title: 'Memory spike on background workers', requester: 'ops@firm.com', category: 'Infrastructure', priority: 'High', waiting: '2h 35m', isOverdue: true, description: 'Worker memory climbs until the process restarts.' });
  const offDuty = [['David Kim', 'Backend', '93.0%', 'Out of Office'], ['Elena Rostova', 'Frontend', '—', 'Invited']];
  const stats = { alex: ['96.4%', 0, 35, '14m', '1.8h'], maya: ['94.8%', 1, 42, '19m', '2.1h'], jordan: ['98.1%', 0, 28, '16m', '2.2h'], sarah: ['95.5%', 0, 31, '22m', '3.1h'], liam: ['100%', 0, 0, '—', '—'], marcus: ['91.2%', 2, 24, '31m', '3.8h'] };
  const logs = [
    ['Jun 8, 11:24 AM', 'Lead Tech', 'Ticket Assigned', 'TCK-1042', 'Assigned TCK-1042 (Checkout Error) to Alex Rivera', '192.168.1.42'],
    ['Jun 8, 10:15 AM', 'Dev', 'Dev Account Created', 'elena.r@ledtech.com', 'Invite sent to Elena Rostova', '192.168.1.42'],
    ['Jun 8, 9:35 AM', 'System', 'Priority Escalated', 'TCK-1041', 'Low → Critical on DB timeout report', '192.168.1.42'],
    ['Jun 7, 7:36 AM', 'Lead Tech', 'Status Resolved', 'TCK-1039', 'Fixed mobile CSS layout issue', '10.0.4.112'],
    ['Jun 7, 9:22 AM', 'Lead Tech', 'Auto-Categorized', 'TCK-1032', 'Auth & Access (94% confidence)', 'sys-worker-02'],
    ['Jun 7, 8:46 AM', 'Dev', 'Account Deactivated', 'david.k@ledtech.com', 'David Kim offboarding', '192.168.1.42'],
    ['Jun 6, 3:06 AM', 'System', 'SLA Breached Alert', 'TCK-1025', 'Unresolved after 24h limit', 'sla-cron-job']];

  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const card = (t, b, x = '') => `<section class="bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto ${x}">${t ? `<h2 class="font-bold mb-3">${t}</h2>` : ''}${b}</section>`;
  const btn = (label, attr = '', on = false) => `<button ${attr} class="px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${on ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200'}">${label}</button>`;
  const select = (attr, opts, val = '') => `<select ${attr} class="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs">${opts.map(o => `<option ${o === val ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  const devSelect = attr => `<select ${attr} class="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"><option value="">Select Developer</option>${teamMembers.filter(m => m.active < m.max).map(m => `<option value="${m.id}">${m.name} (${m.active}/${m.max})</option>`).join('')}</select>`;
  const table = (heads, rows) => `<table class="w-full text-left text-xs"><thead><tr class="text-slate-500 border-b">${heads.map(h => `<th class="p-2">${h}</th>`).join('')}</tr></thead><tbody class="divide-y divide-slate-100">${rows.map(r => `<tr data-row>${r.map(c => `<td class="p-2">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const tag = (t, c = 'bg-slate-100 text-slate-700') => `<span class="px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${c}">${t}</span>`;
  const bar = (p, c) => `<div class="h-1.5 w-full min-w-[80px] bg-slate-200 rounded"><div class="h-full rounded ${c}" style="width:${p}%"></div></div>`;
  const kpis = list => `<div class="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">${list.map(([l, v, n, c = '']) => card('', `<div class="text-xs font-semibold">${l}</div><div class="text-2xl font-bold ${c}">${v}</div><div class="text-xs text-slate-500">${n}</div>`)).join('')}</div>`;
  const tabs = list => `<div class="flex flex-wrap gap-2">${list.map((l, i) => btn(l, `data-tab="${i}"`, i === tab)).join('')}</div>`;
  const sub = t => `<p class="text-sm text-slate-500">${t}</p>`;
  const split = (a, b) => `<div class="grid xl:grid-cols-3 gap-4 items-start"><div class="xl:col-span-2 min-w-0">${a}</div><div class="space-y-4">${b}</div></div>`;

  function triage() {
    const filters = [() => true, t => t.category === 'Infrastructure', t => t.blocked, t => t.category === 'Auth'];
    const list = tickets.filter(filters[tab]);
    const t = list.find(x => x.id === picked) || list[0];
    const rows = list.map(x => [`<input type="checkbox" data-check="${x.id}" aria-label="Select ${x.id}">`, x.id,
    `<b>${x.title}</b><div class="text-slate-500">${x.requester}</div>`, tag('Cat: ' + x.category), getPriorityBadgeHTML(x.priority),
    devSelect(`data-quick="${x.id}"`), x.waiting, btn('Triage', `data-pick="${x.id}"`)]);
    const preview = !t ? card('Quick Triage Preview', 'No tickets here.') : card(`Quick Triage Preview • ${t.id}`, `<div class="space-y-3 text-xs">
    <div><b>Issue Summary</b><p>${t.description}</p></div>
    <div class="p-3 rounded-lg bg-blue-50"><b>✦ AI Suggested</b><p>Alex Rivera (Backend) or Jordan K. (Fullstack)</p></div>
    <div class="flex gap-3"><label>Verify Category<br>${select('id="cat"', ['Auth', 'Backend', 'Frontend', 'Billing', 'Infrastructure'], t.category)}</label><label>Set Priority<br>${select('id="pri"', ['Critical', 'High', 'Medium', 'Low'], t.priority)}</label></div>
    <label class="block">Assign Developer<br>${devSelect('id="dev"')}</label>
    <label class="block">Add Internal Lead Note<input id="note" maxlength="200" placeholder="e.g. Check auth token expiration..." class="w-full p-2 border rounded-lg"></label>
    <div class="flex flex-wrap gap-2">${btn('Assign & Route', `data-route="${t.id}"`, true)}${btn('Mark as Duplicate', `data-dup="${t.id}"`)}${btn('Escalate to Team', `data-escalate="${t.id}"`)}</div></div>`);
    return sub(`${tickets.length} sample tickets waiting for routing and developer assignment`) +
      tabs(['Unassigned', 'Needs Categorization', 'Escalated to Lead', 'AI Auto-Triage Review']) +
      split(card('', `<div class="flex flex-wrap gap-2 mb-3">${devSelect('data-bulk').replace('Select Developer', 'Assign Selected to...')}</div>` + table(['', 'Ticket ID', 'Subject & Reporter', 'Auto-Category', 'Priority', 'Quick Assignee', 'Waiting', ''], rows)), preview);
  }

  function team() {
    const all = teamMembers.map(m => ({ ...m, status: m.active >= m.max ? 'At Capacity' : 'Active' })).concat(offDuty.map(([name, role, sla, status]) => ({ name, role, sla, status })));
    const list = all.filter(m => [true, m.status === 'Active', m.status === 'At Capacity', m.status === 'Out of Office', m.status === 'Invited'][tab]);
    const rows = list.map(m => {
      const s = stats[m.id] || [m.sla || '—', '—']; const p = m.max ? Math.round(m.active / m.max * 100) : 0;
      return [`<b>${m.name}</b>`, tag(m.role), m.max ? `${m.active} / ${m.max} tickets ${bar(p, p >= 100 ? 'bg-red-500' : p >= 80 ? 'bg-amber-500' : 'bg-emerald-500')}` : '—',
      tag(`${s[1]} Critical`, 'bg-red-50 text-red-700'), s[0], tag(m.status, m.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'), btn(m.status === 'Invited' ? 'Resend Invite' : 'View Tickets', `data-demo="${m.status === 'Invited' ? 'Resend invite' : 'Ticket view'}"`)];
    });
    const total = teamMembers.reduce((a, m) => a + m.active, 0), max = teamMembers.reduce((a, m) => a + m.max, 0);
    const field = 'w-full p-2 border rounded-lg';
    return sub('Manage engineer availability, active workloads, and team permissions') +
      tabs(['All Members', 'Available', 'At Capacity', 'Out of Office', 'Pending Invites']) +
      split(card('Developer Roster & Active Load', table(['Engineer', 'Specialty', 'Current Load', 'Active Critical', 'SLA On-time', 'Status', 'Actions'], rows)),
        card('Team Capacity Health', `<div class="grid grid-cols-2 gap-3 text-xs"><div>Total active tickets<br><b>${total} / ${max} max</b></div><div>Unassigned backlog<br><b>${tickets.length} waiting</b></div><div>Members<br><b>${all.length}</b></div><div>Top expertise needed<br><b>Auth, Backend</b></div></div>`) +
        card('Add Dev to Team', `<form id="invite" class="space-y-2 text-xs"><label class="block">Full Name<input name="name" required maxlength="50" class="${field}"></label><label class="block">Work Email<input name="email" type="email" required class="${field}"></label><label class="block">Specialty ${select('name="role"', ['Backend', 'Frontend', 'Fullstack', 'Database', 'Mobile'])}</label><label class="block">Capacity Limit<input name="max" type="number" min="1" max="10" value="5" class="${field}"></label><p class="text-slate-500">Demo only: no email is sent.</p>${btn('Send Invite Link', 'type="submit"', true)} ${btn('Cancel', 'type="reset"')}</form>`));
  }

  function sla() {
    const pri = [['Critical (<2h)', 92.1, 40, 'bg-red-500'], ['High (<4h)', 94.6, 55, 'bg-orange-500'], ['Medium (<24h)', 96.2, 70, 'bg-amber-400'], ['Low (<48h)', 97.4, 82, 'bg-blue-500']];
    const chart = `<div class="flex items-end gap-4 h-40 border-b">${pri.map(([, a, b, c]) => `<div class="flex-1 h-full flex items-end justify-center gap-1"><div class="w-6 ${c}" style="height:${a}%"></div><div class="w-6 ${c}" style="height:${b}%"></div></div>`).join('')}</div><div class="flex text-center text-xs">${pri.map(([n, a]) => `<div class="flex-1">${n}<br><b>${a}%</b></div>`).join('')}</div>`;
    const area = (pts, c) => { const p = pts.map((v, i) => `${i * 60},${100 - v}`).join(' '); return `<polygon fill="${c}" opacity=".15" points="0,100 ${p} 300,100"/><polyline fill="none" stroke="${c}" stroke-width="1.5" points="${p}"/>`; };
    const trend = `<svg viewBox="0 0 300 100" class="w-full">${area([42, 67, 55, 80, 65, 89], '#3b82f6')}${area([33, 55, 43, 76, 55, 73], '#10b981')}${area([5, 13, 5, 13, 5, 12], '#8b5cf6')}</svg><div class="flex justify-between text-xs"><span>May 1</span><span>May 14</span><span>Jun 4</span></div><p class="text-xs"><span class="text-blue-500">● Incoming (248)</span> <span class="text-emerald-500">● Resolved (232)</span> <span class="text-violet-500">● Backlog (16)</span></p>`;
    return `<div class="flex flex-wrap gap-2">${['Last 30 Days', 'Last 7 Days', 'This Quarter', 'Priority: All', 'Team: All Devs', 'Category: All', 'Export Report', 'SLA Settings'].map((l, i) => btn(l, `data-demo="${l}"`, i === 0)).join('')}</div>` +
      kpis([['Overall SLA Compliance', '94.2%', 'Target: >95% • -0.8% vs last month', 'text-emerald-600'], ['Avg. First Response Time', '18 mins', 'Target: 30m • 4m faster'], ['Avg. Time to Resolution', '2.4 hrs', 'Target: 4h • On track'], ['SLA Breaches This Week', '4', '2 Critical • 2 High', 'text-red-600']]) +
      `<div class="grid lg:grid-cols-2 gap-4">${card('SLA Resolution Performance by Priority', chart)}${card('Ticket Resolution Volume & Backlog Trend', trend)}${card('SLA Compliance by Category', table(['Category', 'Ranking Met', '', 'Tickets'], [['Auth & Access', 97.8, 45], ['Backend API', 95.2, 88], ['Frontend UI', 94.1, 64], ['Database', 93.6, 32], ['Billing & Payments', 91.5, 19], ['Infrastructure', 90, 12]].map(([n, v, t]) => [n, bar(v, v > 95 ? 'bg-emerald-500' : v > 90 ? 'bg-amber-400' : 'bg-red-500'), v + '%', t + ' tickets'])))}${card('Engineer SLA & Response Leaderboard', table(['Engineer', 'Assigned', 'Avg Response', 'Avg Resolve', 'SLA Met'], teamMembers.filter(m => stats[m.id]).map(m => { const s = stats[m.id]; return [m.name, s[2] + ' tickets', s[3], s[4], s[0]]; })))}</div>`;
  }

  const colors = { 'Ticket Assigned': 'bg-blue-600', 'Dev Account Created': 'bg-emerald-600', 'Priority Escalated': 'bg-red-500', 'Status Resolved': 'bg-emerald-600', 'Auto-Categorized': 'bg-violet-600', 'Account Deactivated': 'bg-amber-500', 'SLA Breached Alert': 'bg-red-700' };
  function audit() {
    const list = logs.filter(l => (actor === 'All' || l[1] === actor) && (action === 'All' || l[2] === action));
    return sub('Track ticket state changes, assignments, role updates, and system events') +
      `<div class="flex flex-wrap gap-2">${btn('Last 7 Days', 'data-demo="Date range"')}${select('data-actor', ['All', 'Lead Tech', 'Dev', 'System'], actor)}${select('data-action', ['All', ...Object.keys(colors)], action)}${btn('Export CSV', 'data-csv')}</div>` +
      kpis([['Total Events', '1,428', '+12% vs last week'], ['Actions by Lead', '342', 'Assignments & triage'], ['Dev Accounts', '12 active', '1 pending invite'], ['Critical Events', '14', 'Priority & SLA overrides', 'text-red-600']]) +
      card('AUDIT LOGS', table(['Timestamp', 'Actor', 'Action', 'Target', 'Details', 'IP / Source'], list.map(l => [l[0], l[1], tag(l[2], (colors[l[2]] || 'bg-slate-600') + ' text-white'), `<span class="text-blue-600">${esc(l[3])}</span>`, esc(l[4]), l[5]])) + `<p class="text-xs text-slate-500 pt-3">Showing ${list.length} sample events</p>`);
  }

  const pages = { 'Tickets': () => card('Tickets', 'Wala pang design para sa page na to.'), 'Triage Queue': triage, 'Dev Team': team, 'SLA & Analytics': sla, 'Audit Logs': audit };
  const filterRows = () => { const q = document.getElementById('global-search').value.trim().toLowerCase(); view.querySelectorAll('[data-row]').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(q)); };
  function render() {
    const isHome = current === 'Dashboard';
    home.forEach(el => el.classList.toggle('hidden', !isHome));
    view.classList.toggle('hidden', isHome);
    view.innerHTML = isHome ? '' : pages[current]();
    if (!isHome) filterRows();
    lucide.createIcons();
  }
  const log = (a, target, details) => logs.unshift([new Date().toLocaleString(), 'Lead Tech', a, target, details, 'Lead Console']);

  const nav = window.switchNav, search = window.handleSearch, create = window.openNewTicketModal, confirmIt = window.confirmAssignment;
  window.switchNav = (el, name) => { nav(el, name); current = name; tab = 0; resetFilters(); render(); };
  window.handleSearch = v => { search(v); filterRows(); };
  window.openNewTicketModal = () => { create(); render(); };
  window.confirmAssignment = () => {
    const id = selectedTicketId, m = teamMembers.find(x => x.id === selectedAssigneeId);
    confirmIt();
    if (m) log('Ticket Assigned', id, `Assigned ${id} to ${m.name}`);
    render();
  };
  function assign(id, devId, priority) {
    const t = tickets.find(x => x.id === id), m = teamMembers.find(x => x.id === devId);
    if (!t || !m) return showToast('Pumili muna ng developer.');
    if (m.active >= m.max) return showToast(`${m.name} is at capacity.`);
    selectedTicketId = id; selectedAssigneeId = devId; selectedDrawerPriority = t.priority = priority || t.priority;
    confirmAssignment();
  }
  const val = id => view.querySelector('#' + id).value;

  view.addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.quick) assign(d.quick, e.target.value);
    if ('bulk' in d) { const devId = e.target.value, ids = [...view.querySelectorAll('[data-check]:checked')].map(c => c.dataset.check); if (!ids.length) showToast('Mag-check muna ng ticket.'); ids.forEach(id => assign(id, devId)); }
    if ('actor' in d) { actor = e.target.value; render(); }
    if ('action' in d) { action = e.target.value; render(); }
  });
  view.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { tab = +d.tab; render(); }
    if (d.pick) { picked = d.pick; render(); }
    if (d.demo) showToast(`${d.demo}: display only for now`);
    if (d.route) { const t = tickets.find(x => x.id === d.route), note = val('note').trim(); t.category = val('cat'); if (note && val('dev')) log('Lead Note', t.id, note); assign(t.id, val('dev'), val('pri')); }
    if (d.dup) { tickets.splice(tickets.findIndex(x => x.id === d.dup), 1); kpiState.triageTotal--; log('Marked Duplicate', d.dup, 'Removed from queue'); updateCounters(); renderTable(); render(); }
    if (d.escalate) { tickets.find(x => x.id === d.escalate).blocked = true; log('Priority Escalated', d.escalate, 'Escalated to team'); renderTable(); render(); showToast(`${d.escalate} escalated`); }
    if ('csv' in d) {
      const csv = [['Timestamp', 'Actor', 'Action', 'Target', 'Details', 'Source'], ...logs].map(r => r.map(c => `"${String(c).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'audit-logs.csv'; a.click();
    }
  });
  view.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    offDuty.push([esc(f.name), f.role, '—', 'Invited']);
    log('Dev Account Created', f.email, `Invite (demo) for ${f.name}`);
    render();
  });
  renderTable(); renderTeamCapacity(); lucide.createIcons();
})();