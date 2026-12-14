// Sample data only: replace with API calls once the backend has these tables.
const devs = [
  ['Alex Rivera', 'Backend', 3, 5, 0, '96.4%'], ['Maya Lin', 'Frontend', 4, 5, 1, '94.8%'], ['Jordan K.', 'Fullstack', 1, 5, 0, '98.1%'],
  ['Sarah Chen', 'Database', 2, 5, 0, '95.5%'], ['Liam Foster', 'Mobile', 0, 4, 0, '100%'], ['Marcus Vance', 'Infrastructure', 5, 5, 2, '91.2%']];
const tickets = [
  [1042, 'Login Error on Checkout', 'user@email.com', 'Auth', 'Critical', '24m'], [1041, 'DB Timeout on API /checkout-v2', 'dev@example.com', 'Backend', 'High', '52m'],
  [1039, 'CSS Broken on Mobile Checkout', 'buyer@gmail.com', 'Frontend', 'Medium', '1h 15m'], [1035, 'Stripe Webhook Verification Failing', 'billing-bot@app.com', 'Billing', 'High', '1h 48m'],
  [1033, 'Analytics dashboard not loading charts', 'manager@corp.com', 'Frontend', 'Low', '2h 10m'], [1031, 'Memory spike on background workers', 'ops@firm.com', 'Infrastructure', 'High', '2h 35m']]
  .map(([id, title, email, cat, pri, age]) => ({ id, title, email, cat, pri, age, dev: '' }));
const logs = [
  ['Jun 8, 11:24 AM', 'Lead Tech', 'Ticket Assigned', 'TCK-1042', 'Assigned to Alex Rivera'], ['Jun 8, 10:15 AM', 'Dev', 'Dev Account Created', 'elena.r@leadtech.com', 'Invite sent'],
  ['Jun 8, 9:35 AM', 'System', 'Priority Escalated', 'TCK-1041', 'Low → Critical'], ['Jun 7, 7:36 AM', 'Lead Tech', 'Status Resolved', 'TCK-1039', 'Fixed mobile CSS layout'],
  ['Jun 7, 9:22 AM', 'Lead Tech', 'Auto-Categorized', 'TCK-1032', 'Auth & Access (94%)'], ['Jun 6, 3:06 AM', 'System', 'SLA Breached Alert', 'TCK-1025', 'Unresolved after 24h']];

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const color = { Critical: 'bg-red-100 text-red-700', High: 'bg-orange-100 text-orange-700', Medium: 'bg-yellow-100 text-yellow-800', Low: 'bg-slate-100 text-slate-600' };
const pill = (t, c = 'bg-blue-100 text-blue-700') => `<span class="pill ${c}">${esc(t)}</span>`;
const card = (title, body) => `<section class="card"><h2 class="font-bold text-base mb-3">${title}</h2>${body}</section>`;
const stats = list => `<div class="grid grid-cols-2 lg:grid-cols-4 gap-4">${list.map(([l, v, n, c = '']) => `<div class="card"><div class="font-semibold">${l}</div><div class="num text-3xl font-bold ${c}">${v}</div><div class="text-xs text-slate-500">${n}</div></div>`).join('')}</div>`;
const table = (heads, rows) => `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr data-row>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const bar = (p, c = 'bg-emerald-500') => `<div class="h-2 w-28 bg-slate-200 rounded"><div class="h-2 rounded ${c}" style="width:${p}%"></div></div>`;
const load = d => `<div>${d[2]}/${d[3]} active</div>${bar(d[2] / d[3] * 100, d[2] >= d[3] ? 'bg-red-500' : d[2] / d[3] >= .8 ? 'bg-amber-500' : 'bg-emerald-500')}`;

let filter = 'All', selected = tickets[0];
function queue() {
  const list = tickets.filter(t => !t.dev && (filter === 'All' || t.pri === filter));
  return `<div class="flex gap-2 mb-3 flex-wrap">${['All', 'Critical', 'High', 'Medium', 'Low'].map(f => `<button class="btn ${f === filter ? 'primary' : ''}" data-filter="${f}">${f}</button>`).join('')}</div>` +
    table(['Ticket', 'Issue / Requester', 'Category', 'Priority', 'Waiting', ''], list.map(t => [
      `TCK-${t.id}`, `<b>${t.title}</b><div class="text-xs text-slate-500">${t.email}</div>`, t.cat, pill(t.pri, color[t.pri]), t.age, `<button class="btn" data-ticket="${t.id}">Triage</button>`]));
}
function preview() {
  const t = selected;
  if (!t || t.dev) return card('Quick Triage Preview', 'Select a ticket to triage.');
  return card(`Quick Triage Preview: TCK-${t.id}`, `<p class="mb-3">${t.title}</p>
   <form id="assign" class="space-y-2"><label class="block">Priority<select name="pri" class="btn w-full">${Object.keys(color).map(p => `<option ${p === t.pri ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
   <label class="block">Developer<select name="dev" required class="btn w-full"><option value="">Select developer</option>${devs.map((d, i) => d[2] < d[3] ? `<option value="${i}">${esc(d[0])} (${d[2]}/${d[3]})</option>` : '').join('')}</select></label>
   <button class="btn primary">Assign & Route</button></form>`);
}
function trend() {
  const line = (pts, c) => `<polyline fill="none" stroke="${c}" stroke-width="2" points="${pts.map((v, i) => `${i * 60},${100 - v}`).join(' ')}"/>`;
  return `<svg viewBox="0 0 300 100" class="w-full" role="img" aria-label="Incoming, resolved and backlog trend">${line([42, 68, 55, 80, 65, 90], '#3b82f6')}${line([33, 55, 44, 77, 56, 74], '#10b981')}${line([5, 14, 6, 14, 6, 13], '#8b5cf6')}</svg><div class="text-xs">Blue: incoming, green: resolved, purple: backlog</div>`;
}
const split = (a, b) => `<div class="grid xl:grid-cols-3 gap-4 items-start"><div class="xl:col-span-2 min-w-0">${a}</div><div class="space-y-4">${b}</div></div>`;

const pages = {
  dashboard: ['Dashboard', () => stats([['Triage', 14, 'Waiting for assignment', 'text-blue-600'], ['Critical', 3, 'Needs focus', 'text-red-600'], ['Overdue / At Risk', 5, 'Nearing SLA deadline', 'text-amber-600'], ['Resolved', 28, 'Closed today', 'text-emerald-600']]) +
    split(card('Unassigned & Triage Queue', queue()), card('Dev Team Capacity', devs.slice(0, 4).map(d => `<div data-row class="flex justify-between py-2 border-b"><div><b>${esc(d[0])}</b><div class="text-xs">${esc(d[1])}</div></div><div>${load(d)}</div></div>`).join('')) + card('Escalations & Blockers', '<b>TCK-1035</b><div>Blocked: waiting for lead review</div>'))],
  tickets: ['Tickets', () => card('Tickets', 'No design for this screen yet.')],
  triage: ['Triage Queue', () => split(card('Unassigned tickets', queue()), preview())],
  team: ['Dev Team', () => split(card('Developer Roster & Active Load', table(['Engineer', 'Specialty', 'Current Load', 'Critical', 'SLA on-time'], devs.map(d => [esc(d[0]), esc(d[1]), load(d), d[4], d[5]]))),
    card('Add Dev to Team', `<form id="invite" class="space-y-2"><input name="name" required maxlength="50" placeholder="Full name" class="btn w-full"><input name="email" type="email" required placeholder="Work email" class="btn w-full"><select name="spec" class="btn w-full"><option>Backend</option><option>Frontend</option><option>Fullstack</option><option>Database</option></select><button class="btn primary">Add Developer</button><p class="text-xs">Demo only: no email is sent.</p></form>`))],
  sla: ['SLA & Analytics', () => stats([['SLA Compliance', '94.2%', 'Target above 95%', 'text-emerald-600'], ['First Response', '18 mins', 'Target 30m'], ['Time to Resolution', '2.4 hrs', 'Target 4h'], ['SLA Breaches', '4', 'This week', 'text-red-600']]) +
    `<div class="grid lg:grid-cols-2 gap-4">${card('SLA Performance by Priority', [['Critical', 92.1, 'bg-red-500'], ['High', 94.6, 'bg-orange-500'], ['Medium', 96.2, 'bg-yellow-500'], ['Low', 97.4, 'bg-blue-500']].map(([n, v, c]) => `<div class="flex items-center gap-3 py-2"><span class="w-16">${n}</span>${bar(v, c)}${v}%</div>`).join(''))}${card('Resolution Volume & Backlog Trend', trend())}
   ${card('SLA by Category', table(['Category', 'Met', 'Tickets'], [['Auth & Access', 97.8, 45], ['Backend API', 95.2, 88], ['Frontend UI', 94.1, 64], ['Database', 93.6, 32], ['Billing', 91.5, 19], ['Infrastructure', 90, 12]].map(([n, v, t]) => [n, bar(v) + v + '%', t])))}${card('Engineer Leaderboard', table(['Engineer', 'SLA met'], devs.map(d => [esc(d[0]), d[5]])))}</div>`],
  audit: ['Audit Logs', () => stats([['Total Events', '1,428', '+12% vs last week'], ['Actions by Lead', '342', 'Assignments and triage'], ['Dev Accounts', '12 active', '1 pending invite'], ['Critical Events', '14', 'Priority and SLA overrides', 'text-red-600']]) +
    card('Audit Logs', '<button class="btn mb-3" data-export>Export CSV</button>' + table(['Timestamp', 'Actor', 'Action', 'Target', 'Details'], logs.map(l => l.map((c, i) => i === 2 ? pill(c) : esc(c)))))]
};
const icons = { dashboard: 'squares-2x2', tickets: 'ticket', triage: 'clipboard-document-check', team: 'users', sla: 'chart-bar', audit: 'document-text' };

function search() {
  const q = $('#search').value.toLowerCase();
  document.querySelectorAll('[data-row]').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(q));
}
function render() {
  const key = pages[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  $('#nav').innerHTML = Object.entries(pages).map(([k, [n]]) => {
    const url = `url(https://cdn.jsdelivr.net/npm/heroicons@2.1.5/24/outline/${icons[k]}.svg) center/contain no-repeat`;
    return `<a href="#${k}" class="block rounded-md px-3 py-2 ${k === key ? 'bg-slate-700 text-white' : ''}"><i class="ico" style="mask:${url};-webkit-mask:${url}"></i>${n}</a>`;
  }).join('');
  $('#crumb').textContent = pages[key][0];
  $('#view').innerHTML = `<h1 class="text-xl font-bold">${pages[key][0]}</h1>` + pages[key][1]();
  search();
}
addEventListener('hashchange', () => { $('#search').value = ''; render(); });
$('#search').addEventListener('input', search);
$('#view').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.filter) { filter = b.dataset.filter; render(); }
  if (b.dataset.ticket) { selected = tickets.find(t => t.id == b.dataset.ticket); location.hash === '#triage' ? render() : location.hash = 'triage'; }
  if ('export' in b.dataset) {
    const csv = [['Timestamp', 'Actor', 'Action', 'Target', 'Details'], ...logs].map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'audit-logs.csv'; a.click();
  }
});
$('#view').addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (e.target.id === 'assign') { selected.pri = f.pri; selected.dev = devs[f.dev][0]; devs[f.dev][2]++; }
  if (e.target.id === 'invite') devs.push([f.name, f.spec, 0, 5, 0, 'n/a']);
  render();
});
render();

function toggleMobileSidebar() {
  document.getElementById('sidebar').classList.toggle('-translate-x-full');
  document.getElementById('mobile-backdrop').classList.toggle('hidden');
}