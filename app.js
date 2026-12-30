/* Dashboard for ESA, SDE, BM and Super Admin */
const T = store.get();
const RN = { esa: 'ESA', sde: 'SDE', bm: 'BM', admin: 'Super Admin' };
const STATUS = ['Pending', 'Approved', 'Rejected'];
let me, O = {}, tab = '', F = {}, page = 0, rows = [], overviewRows = [], ovListCache = { pending: [], approved: [] }, ovPendingExpanded = false, ovLastData = null, picked = new Set(), path = [], groups = [], notes = [], lastNote = null, view = 0, sdeActiveCompany = '', sdePrevPendingByCo = new Map(), sdeStatsReady = false;
let bmAllRows = [], bmLastDashSig = '', bmLastTreeSig = '', bmDashPeriod = 'all', bmDashFrom = '', bmDashTo = '', bmDashDay = '', bmDashSdeId = '', bmDashCoId = '', bmDashCallStatus = '', bmDashCallQ = '', bmDashCallPage = 0;
let bmTreeQ = '', bmTreeSde = '', bmTreeLc = '', bmTreeCo = '', bmTreeStatus = '', bmTreePeriod = 'all', bmTreeFrom = '', bmTreeTo = '';
const bmTreeOpenSdes = new Set(), bmTreeOpenLcs = new Set(), bmTreeOpenEsas = new Set(), bmTreeCallLimits = new Map();
let sidebarCollapsed = (() => { try { return localStorage.getItem('cc_sb_col') === '1'; } catch { return false; } })();
let rankPeriod = 'all', rankFrom = '', rankTo = '';
let adminTab = 'staff', dirTab = 'companies_lcodes', adminStaffQ = '', adminStaffRole = '', adminStaffStatus = '', adminCoQ = '', adminLcQ = '', adminLcCo = '', adminLcStatus = '', adminLcPage = 0, adminMapQ = '', adminPermQ = '', adminPermCat = '', pendingPermChanges = {}, bmPermsData = null, systemSubTab = 'storage', backupBusy = false, driveState = null, driveFiles = [], backupSched = null, localBackups = [];

/* ---------- dynamic BM permissions ---------- */
const IMPORTANT_PERMS = new Set(['calls.view', 'calls.respond', 'calls.delete', 'companies.view', 'users.view', 'users.edit', 'companies.delete']);
const PERM_FALLBACK_NAMES = {
  'companies.view': 'View ESA & L-Codes',
  'companies.add': 'Add ESA',
  'companies.edit': 'Edit ESA',
  'companies.delete': 'Delete ESA',
  'lcodes.manage': 'Manage L-Codes',
  'companies.assign': 'Assign ESA (Mapping)',
  'users.view': 'View Staff Users',
  'users.add': 'Add Staff Users',
  'users.edit': 'Edit / Manage Staff Users',
  'calls.view': 'View All Cancel Calls',
  'calls.respond': 'Manage Call Status',
  'calls.edit': 'Edit Cancel Call',
  'calls.delete': 'Delete Cancel Call',
  'calls.export': 'Export Calls',
  'reports.view': 'View Reports & Analytics',
  'settings.broadcast': 'Send Broadcast Alerts',
  'settings.secret_key': 'Manage Secret Key',
  'system.storage': 'Storage & System'
};

function permMeta(key) {
  return (O.bm_perms || []).find(p => p.key === key) || {
    key,
    name: PERM_FALLBACK_NAMES[key] || key,
    category: key === 'system.storage' ? 'System Management' : 'General',
    enabled: false,
    admin_only: key === 'system.storage'
  };
}

function hasPerm(key) {
  if (!me) return false;
  if (me.role === 'admin') return true;
  if (me.role !== 'bm') return false;
  if (key === 'system.storage') return false;
  const list = O.bm_perms || [];
  if (!list.length) return false;
  const p = list.find(x => x.key === key);
  return !!(p && p.enabled && !p.admin_only);
}

function permissionDeniedCard(permKey) {
  const p = permMeta(permKey);
  if (p.admin_only || permKey === 'system.storage') {
    return `<div class="nu card perm-denied-box">
      <div class="perm-denied-icon">${ico('lock', 26)}</div>
      <h2>Super Admin Only</h2>
      <p class="mu" style="max-width:460px;margin:8px auto 0"><b>${esc(p.name)}</b> is permanently restricted to Super Admin only.</p>
    </div>`;
  }
  const hasPending = (O.my_perm_requests || []).some(r => r.key === permKey && r.status === 'Pending');
  return `<div class="nu card perm-denied-box">
    <div class="perm-denied-icon">${ico('shield', 26)}</div>
    <h2>Permission Required: ${esc(p.name)}</h2>
    <p class="mu" style="max-width:480px;margin:8px auto 18px">You don't currently have permission to access this feature. You can request access from Admin.</p>
    ${hasPending
      ? `<span class="pill pending-req">${ico('clock', 14)} Request Pending Admin Approval</span>`
      : `<button type="button" class="btn pri" data-act="req_perm" data-id="${esc(permKey)}">${ico('key', 14)} Request Permission</button>`}
  </div>`;
}

function showPermissionDeniedModal(permKey) {
  const p = permMeta(permKey);
  if (p.admin_only || permKey === 'system.storage') {
    modal(`<div class="perm-denied-box" style="padding:18px 8px">
      <div class="perm-denied-icon">${ico('lock', 26)}</div>
      <h2>Super Admin Only</h2>
      <p class="mu" style="margin:8px auto 18px"><b>${esc(p.name)}</b> is permanently restricted to Super Admin only and cannot be requested.</p>
      <button type="button" class="btn pri" data-act="close">OK</button>
    </div>`);
    return;
  }
  const hasPending = (O.my_perm_requests || []).some(r => r.key === permKey && r.status === 'Pending');
  modal(`<div class="perm-denied-box" style="padding:16px 8px">
    <div class="perm-denied-icon">${ico('shield', 26)}</div>
    <h2>Permission Required</h2>
    <p class="mu" style="margin:8px auto 14px">You don't currently have permission to access <b>${esc(p.name)}</b>. You can request access from Admin.</p>
    ${hasPending
      ? `<div style="margin-bottom:16px"><span class="pill pending-req">${ico('clock', 14)} Request already pending Admin review</span></div>
         <button type="button" class="btn pri" data-act="close">Close</button>`
      : `<div style="text-align:left;margin-bottom:14px">
           <label class="l" for="req_perm_reason">Reason (optional)</label>
           <input id="req_perm_reason" placeholder="Briefly explain why you need access…" maxlength="300">
         </div>
         <div class="acts" style="justify-content:center">
           <button type="button" class="btn" data-act="close">Cancel</button>
           <button type="button" class="btn pri" id="btn_send_perm_req">${ico('key', 14)} Request Permission</button>
         </div>`}
  </div>`);
  const sendBtn = $('#btn_send_perm_req');
  if (sendBtn) {
    sendBtn.onclick = async () => {
      sendBtn.disabled = true;
      const reason = $('#req_perm_reason')?.value.trim() || '';
      const r = await call('api_bm_permission_request', { p_key: permKey, p_reason: reason });
      if (r && !r.error) {
        document.querySelectorAll('.ov').forEach(el => el.remove());
        toast('Permission request sent to Super Admin');
        O = await call('api_options') || O;
        if (tab && VIEWS[tab]) VIEWS[tab]();
      } else {
        sendBtn.disabled = false;
      }
    };
  }
}
window.onPermissionDenied = showPermissionDeniedModal;

const call = (fn, args = {}, quiet) => api(fn, { t: T, ...args }, quiet);
const admin = (action, d = {}) => call('api_admin', { p_action: action, d });
const fd = d => d ? new Date(d + (d.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-GB') : '';
const ft = d => d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '';
const badge = x => `<span class="bd ${x.status}"><i class="dot"></i>${x.status}</span>`;
const istDate = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDaysIso = (iso, delta) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10); };
const istDayMs = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const age = x => {
  if (!x.submitted_at) return '';
  const d = Math.round((istDayMs(istDate()) - istDayMs(istDate(x.submitted_at))) / 864e5);
  return d <= 0 ? 'today' : d + (d === 1 ? ' day' : ' days') + ' ago';
};
const emptyDrawing = (kind = 'empty') => kind === 'done'
  ? `<svg class="empty-svg" viewBox="0 0 140 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="70" cy="56" r="44" fill="#EFF6FF"/>
      <circle cx="114" cy="24" r="4" fill="#BFDBFE"/>
      <circle cx="25" cy="34" r="3" fill="#93C5FD"/>
      <circle cx="118" cy="80" r="3" fill="#A7F3D0"/>
      <rect x="34" y="24" width="64" height="66" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
      <rect x="52" y="18" width="28" height="11" rx="5.5" fill="#DBEAFE" stroke="#93C5FD" stroke-width="1.5"/>
      <path d="M48 44H84" stroke="#CBD5E1" stroke-width="3" stroke-linecap="round"/>
      <path d="M48 56H76" stroke="#E2E8F0" stroke-width="3" stroke-linecap="round"/>
      <path d="M48 68H68" stroke="#E2E8F0" stroke-width="3" stroke-linecap="round"/>
      <circle cx="94" cy="74" r="18" fill="#10B981" stroke="#FFFFFF" stroke-width="3"/>
      <path d="M86.5 74.2L91.5 79.2L101.8 68.8" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`
  : `<svg class="empty-svg" viewBox="0 0 140 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="70" cy="54" r="40" fill="#F1F5F9"/>
      <circle cx="28" cy="32" r="3" fill="#CBD5E1"/>
      <circle cx="112" cy="30" r="3.5" fill="#BFDBFE"/>
      <rect x="36" y="24" width="68" height="58" rx="11" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
      <path d="M36 42H104" stroke="#E2E8F0" stroke-width="2"/>
      <circle cx="46" cy="33" r="2.5" fill="#CBD5E1"/>
      <circle cx="54" cy="33" r="2.5" fill="#CBD5E1"/>
      <circle cx="62" cy="33" r="2.5" fill="#CBD5E1"/>
      <path d="M50 56H90" stroke="#E2E8F0" stroke-width="3" stroke-linecap="round"/>
      <path d="M56 66H84" stroke="#E2E8F0" stroke-width="3" stroke-linecap="round"/>
      <circle cx="94" cy="72" r="14" fill="#EFF6FF" stroke="#3B82F6" stroke-width="2"/>
      <path d="M104 82L111 89" stroke="#3B82F6" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`;
const empty = (m, title = '', kind = 'empty') => `<div class="empty-state">${emptyDrawing(kind)}${title ? `<div class="empty-title">${title}</div>` : ''}<p class="mu">${m}</p></div>`;
const options = (list, value, selected, label) => list.map(x => `<option value="${esc(value(x))}" ${value(x) === selected ? 'selected' : ''}>${esc(label(x))}</option>`).join('');
const table = (heads, body) => `<div class="tw"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
const btn = (act, label, id = '', cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;

/* ---------- dialogs ---------- */
function modal(html, cls = '') {
  document.querySelectorAll('.ov').forEach(el => el.remove());
  const o = document.createElement('div');
  o.className = 'ov';
  o.innerHTML = `<div class="nu card md ${cls}" role="dialog" aria-modal="true">${html}<div class="row"><button type="button" class="btn" data-act="close">Close</button></div></div>`;
  o.addEventListener('click', e => { if (e.target === o) o.remove(); });
  document.body.append(o);
}
function ask(title, { input, type, value = '', ok = 'Confirm' } = {}) {
  return new Promise(done => {
    const o = document.createElement('div');
    o.className = 'ov';
    const control = !input ? '' : type === 'password'
      ? '<input id="ai" type="password" autocomplete="new-password">'
      : `<textarea id="ai" rows="3" maxlength="500">${esc(value)}</textarea>`;
    o.innerHTML = `<div class="nu card md" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${control}<div class="row"><button type="button" class="btn" id="no">Cancel</button><button type="button" class="btn pri" id="yes">${ok}</button></div></div>`;
    document.body.append(o);
    const end = v => { o.remove(); done(v); };
    o.addEventListener('click', e => { if (e.target === o) end(null); });
    o.querySelector('#no').onclick = () => end(null);
    o.querySelector('#yes').onclick = () => {
      if (!input) return end(true);
      const v = o.querySelector('#ai').value.trim();
      if (!v) return toast('This field is required', true);
      end(v);
    };
    o.querySelector('#ai')?.focus();
  });
}

/* ---------- layout ---------- */
function tabsFor() {
  if (me.role === 'esa') return [['home', 'Dashboard'], ['mycalls', 'My Calls'], ['esa_analytics', 'Analytics'], ['esa_export', 'Export Cancel Calls'], ['profile', 'My Profile']];
  if (me.role === 'sde') return [
    ['calls', 'Cancel Calls'],
    ['sde_analytics', 'Analytics'],
    ['ranking', 'Cancellation Ranking'],
    ['sde_export', 'Export Cancel Calls'],
    ['sde_companies', 'My Selected ESA & Assigned L-Codes'],
    ['sde_profile', 'SDE Profile']
  ];
  if (me.role === 'admin') return [['manage', 'Manage'], ['records', 'Records'], ['ranking', 'Cancellation Ranking'], ['dir', 'ESA & L-Codes']];
  if (me.role === 'bm') {
    const t = [['bm_dashboard', 'Dashboard'], ['records', 'Records'], ['bm_tree', 'Mapping Tree']];
    if (hasPerm('users.view') || hasPerm('settings.broadcast') || hasPerm('settings.secret_key')) t.push(['manage', 'Manage']);
    if (hasPerm('reports.view')) t.push(['ranking', 'Cancellation Ranking']);
    t.push(['dir', 'ESA & L-Codes']);
    return t;
  }
  return [['records', 'Records'], ['dir', 'ESA & L-Codes']];
}
function sidebarItemsFor() {
  if (me.role === 'esa') return [
    { act: 'tab', id: 'home', icon: 'grid', label: 'Dashboard' },
    { act: 'tab', id: 'mycalls', icon: 'list', label: 'My Calls' },
    { act: 'tab', id: 'esa_analytics', icon: 'analytics', label: 'Analytics' },
    { act: 'bulk_import', id: '', icon: 'upload', label: 'Import' },
    { act: 'tab', id: 'esa_export', icon: 'download', label: 'Export' }
  ];
  if (me.role === 'sde') return [
    { act: 'tab', id: 'calls', icon: 'list', label: 'Cancel Calls' },
    { act: 'tab', id: 'sde_analytics', icon: 'analytics', label: 'Analytics' },
    { act: 'tab', id: 'ranking', icon: 'trophy', label: 'Cancellation Ranking' },
    { act: 'tab', id: 'sde_companies', icon: 'building', label: 'My ESA' },
    { act: 'tab', id: 'sde_export', icon: 'download', label: 'Export' }
  ];
  if (me.role === 'admin') return [
    { act: 'tab', id: 'manage', icon: 'settings', label: 'Manage' },
    { act: 'tab', id: 'records', icon: 'list', label: 'Cancel Calls' },
    { act: 'tab', id: 'ranking', icon: 'trophy', label: 'Cancellation Ranking' },
    { act: 'tab', id: 'dir', icon: 'building', label: 'ESA & L-Codes' }
  ];
  if (me.role === 'bm') {
    const items = [
      { act: 'tab', id: 'bm_dashboard', icon: 'grid', label: 'Dashboard' },
      { act: 'tab', id: 'records', icon: 'list', label: 'Cancel Calls' },
      { act: 'tab', id: 'bm_tree', icon: 'link', label: 'Mapping Tree' }
    ];
    if (hasPerm('users.view') || hasPerm('settings.broadcast') || hasPerm('settings.secret_key')) {
      items.push({ act: 'tab', id: 'manage', icon: 'settings', label: 'Manage' });
    }
    if (hasPerm('reports.view')) {
      items.push({ act: 'tab', id: 'ranking', icon: 'trophy', label: 'Cancellation Ranking' });
    }
    items.push({ act: 'tab', id: 'dir', icon: 'building', label: 'ESA & L-Codes' });
    return items;
  }
  return [];
}

function shell() {
  const displayName = me.role === 'esa' ? (me.company || me.lcode) : (me.name || me.user_id || RN[me.role]);
  const initials = String(displayName || 'U').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const navItems = sidebarItemsFor();
  const activeTabObj = tabsFor().find(([k]) => k === tab);
  const pageTitle = activeTabObj ? activeTabObj[1] : 'Dashboard Overview';
  const profileTab = me.role === 'esa' ? 'profile' : (me.role === 'sde' ? 'sde_profile' : '');

  $('#app').innerHTML = `
    <div class="app-shell ${sidebarCollapsed ? 'collapsed' : ''}" id="app_shell">
      <div class="sb-backdrop" data-act="sb_close"></div>
      <aside class="sb" id="sidebar">
        <div class="sb-top">
          <div class="sb-brand">
            <img src="icon.svg?v=20261219b" alt="Blue Star">
            <span class="sb-brand-txt"><b>Cancel Call</b><small>Portal</small></span>
          </div>
          <button type="button" class="sb-toggle" data-act="sb_collapse" title="Collapse sidebar" aria-label="Collapse sidebar">${ico('menu', 15)}</button>
        </div>
        <div class="sb-label">MAIN MENU</div>
        <nav class="sb-nav">
          ${navItems.map(it => `<button type="button" class="sb-item ${it.act === 'tab' && it.id === tab ? 'on' : ''}" data-act="${it.act}" data-id="${esc(it.id)}" title="${esc(it.label)}">${ico(it.icon, 16)}<span>${esc(it.label)}</span></button>`).join('')}
        </nav>
        <div class="sb-foot">
          <div class="sb-user">
            <div class="sb-avatar">${esc(initials)}</div>
            <div class="sb-user-info">
              <div class="sb-user-name">${esc(displayName)}</div>
              <div class="sb-user-meta">
                <span class="sb-role">${esc(RN[me.role] || me.role)}</span>
                ${me.role === 'esa' && me.lcode ? `<code>${esc(me.lcode)}</code>` : ''}
              </div>
            </div>
          </div>
          <div class="sb-foot-acts">
            ${profileTab ? `<button type="button" class="sb-item ${tab === profileTab ? 'on' : ''}" data-act="tab" data-id="${profileTab}" title="My Profile">${ico('user', 15)}<span>My Profile</span></button>` : ''}
            <button type="button" class="sb-item danger" data-act="logout" title="Sign Out">${ico('logout', 15)}<span>Sign Out</span></button>
          </div>
        </div>
      </aside>
      <div class="app-main">
        <header class="topbar">
          <div class="topbar-l">
            <button type="button" class="sb-mob-btn" data-act="sb_open" aria-label="Open menu">${ico('menu', 18)}</button>
            <h1 class="topbar-title">${esc(pageTitle)}</h1>
          </div>
          <div class="acts">
            <button class="btn sm bell" data-act="notes" id="bell">${ico('bell', 14)} Alerts</button>
          </div>
        </header>
        <main id="main" class="main-pad"></main>
      </div>
    </div>`;
  drawBell();
}
async function go(next) {
  tab = next; page = 0; F = {}; path = []; picked.clear(); view++;
  ovPendingExpanded = false;
  history.replaceState(null, '', '#' + tab);
  shell();
  await VIEWS[tab]();
}

/* ---------- shared: filters, list, pager ---------- */
const sel = (id, label, inner) => `<div><label class="l" for="f_${id}">${label}</label><select id="f_${id}" data-f="${id}"><option value="">All</option>${inner}</select></div>`;
const inp = (id, label, type = 'text') => `<div><label class="l" for="f_${id}">${label}</label><input id="f_${id}" data-f="${id}" type="${type}" value="${esc(F[id])}"></div>`;
function filterCard() {
  return `<form class="nu card" id="filters"><h2>Filters</h2><div class="frm">
    ${inp('q', 'Search ticket, customer, mobile, ESA, L-Code, remarks')}${inp('from', 'Created from', 'date')}${inp('to', 'Created to', 'date')}
    ${sel('company', 'ESA', options(O.companies, x => x.id, F.company, x => x.name))}
    ${sel('esa', 'L-Code', options(O.lcodes, x => x.id, F.esa, x => x.lcode + ' · ' + x.company))}
    ${sel('sde', 'SDE', options(O.staff.filter(s => s.role === 'sde'), x => x.id, F.sde, x => x.user_id))}
    ${sel('status', 'Status', options(STATUS, x => x, F.status, x => x))}
  </div><button class="btn pri">Apply Filters</button> ${btn('reset', 'Reset')}</form>`;
}
const readFilters = () => document.querySelectorAll('[data-f]').forEach(e => F[e.dataset.f] = e.value.trim());
const pager = (total, size) => {
  const n = Math.max(1, Math.ceil(total / size));
  return `<div class="row" style="margin:14px 0 0"><button class="btn sm" data-act="page" data-id="${page - 1}" ${page ? '' : 'disabled'}>Previous</button><span class="mu">Page ${page + 1} of ${n} · ${total} records</span><button class="btn sm" data-act="page" data-id="${page + 1}" ${page + 1 < n ? '' : 'disabled'}>Next</button></div>`;
};
const STAT_META = {
  '': {
    sub: 'All Records',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>'
  },
  Pending: {
    sub: 'Awaiting Action',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  },
  Approved: {
    sub: 'Verified & Closed',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>'
  },
  Rejected: {
    sub: 'Declined Calls',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>'
  },
  Rate: {
    sub: 'Resolution Ratio',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'
  },
  db: {
    sub: 'Storage Used',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/></svg>'
  },
  notes: {
    sub: 'Saved Alerts',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>'
  },
  sessions: {
    sub: 'Live Logins',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'
  }
};
const statCard = (k, label, value, clickable = false) => {
  const m = STAT_META[k] || STAT_META[''];
  const variant = k || 'Total';
  const inner = `
    <div class="stat-main">
      <div class="stat-val"><b>${value}</b></div>
      <div class="stat-lbl">${label}</div>
    </div>
    <span class="stat-ic" aria-hidden="true">${m.icon}</span>`;
  return clickable
    ? `<button type="button" class="nu stat ${variant} ${(F.status || '') === k ? 'sel' : ''}" data-act="status" data-id="${k}">${inner}</button>`
    : `<div class="nu stat ${variant}">${inner}</div>`;
};
const statCards = (c, clickable) => [['', 'Total Calls', c?.all ?? 0], ...STATUS.map(s => [s, s + ' Calls', c?.[s] ?? 0])]
  .map(([k, l, n]) => statCard(k, l, n, clickable)).join('');

function compute7DayTrendFromRows(list) {
  const today = istDate();
  const days = [];
  for (let i = -6; i <= 0; i++) days.push({ d: addDaysIso(today, i), n: 0 });
  const map = new Map(days.map(x => [x.d, x]));
  (list || []).forEach(r => {
    if (!r.submitted_at) return;
    const d = istDate(r.submitted_at);
    if (map.has(d)) map.get(d).n++;
  });
  return days;
}

function renderOverviewSkeleton() {
  const bars = Array(7).fill('<div class="ov-bar" style="height:6px"></div>').join('');
  const skelMini = `<div class="ov-stack cnt-1"><div class="ov-stack-item layer-0 static"><span class="ov-mini-ico amber">${ico('clock', 13)}</span><span class="ov-mini-body"><div class="ov-skel-line" style="width:65%;margin-bottom:4px"></div><div class="ov-skel-line" style="width:45%;height:8px"></div></span></div></div>`;
  const skelMiniOk = `<div class="ov-stack cnt-1"><div class="ov-stack-item layer-0 static"><span class="ov-mini-ico green">${ico('check', 13)}</span><span class="ov-mini-body"><div class="ov-skel-line" style="width:65%;margin-bottom:4px"></div><div class="ov-skel-line" style="width:45%;height:8px"></div></span></div></div>`;
  return `
    <div class="ov-card">
      <div class="ov-head"><span class="ov-kicker"><span class="ov-dot"></span>Total Calls</span></div>
      <div class="ov-bars">${bars}</div>
      <div class="ov-foot"><div class="ov-title">Total Requests</div><div class="ov-val">…</div><div class="ov-sub">Logged requests, last 7 days shown above</div></div>
    </div>
    <div class="ov-card">
      <div class="ov-head"><span class="ov-kicker">${me?.role === 'sde' ? 'Pending ESA' : 'Pending Cancels'}</span></div>
      ${skelMini}
      <div class="ov-foot"><div class="ov-title">Pending Approval</div><div class="ov-val">…</div><div class="ov-sub">Requests waiting on an SDE decision</div></div>
    </div>
    <div class="ov-card">
      <div class="ov-head"><span class="ov-kicker">Approved Calls</span></div>
      ${skelMiniOk}
      <div class="ov-foot"><div class="ov-title">Approved</div><div class="ov-val">…</div><div class="ov-sub">Successfully cancelled requests</div></div>
    </div>
    <div class="ov-card danger">
      <div class="ov-head"><span class="ov-kicker"><span class="ov-dot red"></span>Rejected Calls</span></div>
      <div class="ov-danger-strip"><span class="ov-mini-ico red">${ico('x', 13)}</span><span class="ov-danger-txt">Too Many Cancels? Protect Your Service Rank!</span></div>
      <div class="ov-foot"><div class="ov-title">Rejected</div><div class="ov-val">…</div></div>
    </div>
  `;
}

function renderOverviewCards({ counts, trend7, pendingItems, approvedItems, role }) {
  const total = Number(counts?.all || 0);
  const pending = Number(counts?.Pending || 0);
  const approved = Number(counts?.Approved || 0);
  const rejected = Number(counts?.Rejected || 0);

  const rejCrackLvl = rejected <= 0 ? 0 : (rejected <= 2 ? 1 : (rejected <= 5 ? 2 : (rejected <= 10 ? 3 : 4)));
  const rejCrackSvg = rejCrackLvl > 0 ? `<svg class="ov-cracks lvl-${rejCrackLvl}" viewBox="0 0 260 190" preserveAspectRatio="none" aria-hidden="true">
    <path class="cr-l1" d="M225 0 L205 26 L216 42 L192 64" />
    <path class="cr-l2" d="M205 26 L176 34 L162 52 M216 42 L242 58 L260 54" />
    <path class="cr-l3" d="M192 64 L164 78 L148 106 L124 118 M28 190 L52 158 L44 136 L70 116" />
    <path class="cr-l4" d="M164 78 L188 104 L175 134 L196 158 M52 158 L84 166 L102 146 M0 82 L32 96 L56 84" />
  </svg>` : '';

  const barsData = (trend7 && trend7.length ? trend7.slice(-7) : compute7DayTrendFromRows([]));
  const maxBar = Math.max(1, ...barsData.map(x => Number(x.n || 0)));
  const todayIso = istDate();
  const todayCount = Number(barsData.find(x => x.d === todayIso)?.n || 0);

  const barsHtml = barsData.map((x, idx) => {
    const n = Number(x.n || 0);
    const h = n > 0 ? Math.max(12, Math.round((n / maxBar) * 38)) : 6;
    const isToday = x.d === todayIso;
    const dayLbl = x.d ? new Date(x.d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'narrow' }) : '';
    return `<div class="ov-bar-col" title="${esc(fd(x.d))}: ${n} request${n === 1 ? '' : 's'}">
      <div class="ov-bar ${n > 0 ? 'has' : ''} ${isToday ? 'today' : ''}" style="--h:${h}px;--d:${idx * 45}ms;height:${h}px"></div>
      <span class="ov-bar-lbl ${isToday ? 'today' : ''}">${dayLbl}</span>
    </div>`;
  }).join('');

  const safeTotal = Math.max(1, total);
  const pctApp = Math.round((approved / safeTotal) * 100);
  const pctPen = Math.round((pending / safeTotal) * 100);
  const pctRej = Math.max(0, 100 - pctApp - pctPen);
  const splitBarHtml = total > 0
    ? `<div class="ov-split" title="Approved ${approved} · Pending ${pending} · Rejected ${rejected}">
        ${approved ? `<i class="ok" style="width:${pctApp}%"></i>` : ''}
        ${pending ? `<i class="wn" style="width:${pctPen}%"></i>` : ''}
        ${rejected ? `<i class="er" style="width:${pctRej}%"></i>` : ''}
      </div>`
    : '';

  const buildStrip = (item, kind, layerCls) => {
    const isAmber = kind === 'pending';
    const iconHtml = isAmber ? ico('clock', 13) : ico('check', 13);
    const icoCls = isAmber ? 'amber' : 'green';
    if (role === 'sde') {
      const sub = isAmber
        ? `${item.count} Pending Call${item.count === 1 ? '' : 's'}`
        : `${item.count} Approved Call${item.count === 1 ? '' : 's'}`;
      if (isAmber) {
        return `<button type="button" class="ov-stack-item ${layerCls}" data-act="sde_co_drilldown" data-id="${esc(item.name)}">
          <span class="ov-mini-ico ${icoCls}">${iconHtml}</span>
          <span class="ov-mini-body">
            <div class="ov-mini-title">${esc(item.name)}</div>
            <div class="ov-mini-sub">${esc(sub)}</div>
          </span>
        </button>`;
      }
      return `<div class="ov-stack-item ${layerCls} static">
        <span class="ov-mini-ico ${icoCls}">${iconHtml}</span>
        <span class="ov-mini-body">
          <div class="ov-mini-title">${esc(item.name)}</div>
          <div class="ov-mini-sub">${esc(sub)}</div>
        </span>
      </div>`;
    }
    return `<button type="button" class="ov-stack-item ${layerCls}" data-act="detail" data-id="${esc(item.id)}">
      <span class="ov-mini-ico ${icoCls}">${iconHtml}</span>
      <span class="ov-mini-body">
        <div class="ov-mini-title">${esc(item.customer_name || item.company || 'Customer')}</div>
        <div class="ov-mini-sub">${esc(item.ticket_no)}</div>
      </span>
    </button>`;
  };

  const miniEmptySvg = kind => kind === 'pending'
    ? `<svg class="ov-mini-svg" viewBox="0 0 44 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="20" cy="18" r="15" fill="#EFF6FF"/>
        <rect x="9" y="7" width="20" height="22" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
        <path d="M14 14H24" stroke="#CBD5E1" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M14 19H21" stroke="#E2E8F0" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="30" cy="23" r="7" fill="#10B981" stroke="#FFFFFF" stroke-width="1.8"/>
        <path d="M27.2 23.1L29.1 25L33 21.1" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`
    : `<svg class="ov-mini-svg" viewBox="0 0 44 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="20" cy="18" r="15" fill="#F1F5F9"/>
        <rect x="9" y="8" width="22" height="20" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
        <path d="M14 16H26" stroke="#E2E8F0" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M14 21H22" stroke="#E2E8F0" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;

  const renderPendingSection = items => {
    if (!items || !items.length) return `<div class="ov-mini-empty">${miniEmptySvg('pending')}<span>No pending requests</span></div>`;
    const visible = items.slice(0, 3);
    return `<div class="ov-stack cnt-${visible.length}">${visible.map((it, i) => buildStrip(it, 'pending', `layer-${i}`)).join('')}</div>`;
  };

  const renderCompletedSection = items => {
    if (!items || !items.length) return `<div class="ov-mini-empty">${miniEmptySvg('approved')}<span>No approved calls yet</span></div>`;
    const visible = items.slice(0, 3);
    return `<div class="ov-stack ltr cnt-${visible.length}">${visible.map((it, i) => buildStrip(it, 'approved', `layer-${i}`)).join('')}</div>`;
  };

  const isBmOrAdmin = role === 'bm' || role === 'admin';
  const ovTitles = isBmOrAdmin
    ? ['Total Cancel Requests', 'Pending Approval', 'Approved Calls', 'Rejected Calls']
    : ['Total Requests', 'Pending Approval', 'Approved', 'Rejected'];

  return `
    <div class="ov-card ov-total">
      <div class="ov-head">
        <span class="ov-kicker"><span class="ov-dot"></span>Total Calls</span>
        <span class="ov-7d-pill">Today · <b>${todayCount}</b></span>
      </div>
      <div class="ov-bars">${barsHtml}</div>
      ${splitBarHtml}
      <div class="ov-foot">
        <div class="ov-title">${ovTitles[0]}</div>
        <div class="ov-val">${total}</div>
        <div class="ov-sub">Logged requests, last 7 days shown above</div>
      </div>
    </div>

    <div class="ov-card ${pendingItems?.length ? 'clickable-card' : ''}" id="ov_pending_card" ${pendingItems?.length ? 'data-act="ov_list" data-id="pending" title="Click to view all pending requests"' : ''}>
      <div class="ov-head">
        <span class="ov-kicker">${role === 'sde' ? 'Pending ESA' : 'Pending Cancels'}</span>
      </div>
      ${renderPendingSection(pendingItems)}
      <div class="ov-foot">
        <div class="ov-title">${ovTitles[1]}</div>
        <div class="ov-val">${pending}</div>
        <div class="ov-sub">Requests waiting on an SDE decision</div>
      </div>
    </div>

    <div class="ov-card ${approvedItems?.length ? 'clickable-card' : ''}" id="ov_approved_card" ${approvedItems?.length ? 'data-act="ov_list" data-id="approved" title="Click to view all approved calls"' : ''}>
      <div class="ov-head">
        <span class="ov-kicker">Approved Calls</span>
      </div>
      ${renderCompletedSection(approvedItems)}
      <div class="ov-foot">
        <div class="ov-title">${ovTitles[2]}</div>
        <div class="ov-val">${approved}</div>
        <div class="ov-sub">Successfully cancelled requests</div>
      </div>
    </div>

    <div class="ov-card danger ${rejected > 0 ? 'clickable' : ''} ${rejCrackLvl ? 'crack-' + rejCrackLvl : ''}" id="ov_rejected_card" ${rejected > 0 ? 'data-act="ov_rejected_filter"' : ''}>
      ${rejCrackSvg}
      <div class="ov-head">
        <span class="ov-kicker"><span class="ov-dot red"></span>Rejected Calls</span>
      </div>
      <div class="ov-danger-strip">
        <span class="ov-mini-ico red">${ico('x', 13)}</span>
        <span class="ov-danger-txt">Too Many Cancels? Protect Your Service Rank!</span>
      </div>
      <div class="ov-foot">
        <div class="ov-title">${ovTitles[3]}</div>
        <div class="ov-val">${rejected}</div>
        <div class="ov-sub">${rejected > 0 ? 'Click to review rejected calls' : 'No rejected calls'}</div>
      </div>
    </div>
  `;
}

async function updateOverviewStats(el, counts, { role, preloadedRows = null, clickableRejected = false } = {}) {
  if (!el) return;
  el.classList.add('ov-grid');
  const v = view;

  const needReport = role !== 'bm' || hasPerm('reports.view');
  const [rep, pendingRes, approvedRes] = await Promise.all([
    needReport ? call('api_report', { f: {} }, true) : Promise.resolve(null),
    preloadedRows
      ? Promise.resolve({ rows: preloadedRows.filter(x => x.status === 'Pending') })
      : call('api_calls', { f: { status: 'Pending' }, p_limit: 200, p_offset: 0 }, true),
    call('api_calls', { f: { status: 'Approved' }, p_limit: 200, p_offset: 0 }, true)
  ]);
  if (v !== view || !document.body.contains(el)) return;

  const pRows = pendingRes?.rows || [];
  const aRows = approvedRes?.rows || [];
  overviewRows = [...pRows, ...aRows];

  const groupByCompany = list => {
    const m = new Map();
    list.forEach(x => {
      const name = x.company || '—';
      if (!m.has(name)) m.set(name, { name, count: 0 });
      m.get(name).count++;
    });
    return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };

  const pendingItems = role === 'sde' ? groupByCompany(pRows) : pRows;
  const approvedItems = role === 'sde' ? groupByCompany(aRows) : aRows;
  ovListCache = { pending: pendingItems, approved: approvedItems };
  const trend7 = rep?.trend?.length ? rep.trend.slice(-7) : compute7DayTrendFromRows([...pRows, ...aRows]);

  const prevEsaApproved = (role === 'esa' && ovLastData?.role === 'esa' && $('#ov_pending_card') && $('#ov_approved_card'))
    ? ovLastData
    : null;
  if (prevEsaApproved) {
    const prevAppIds = new Set((prevEsaApproved.approvedItems || []).map(x => x.id));
    const newlyApproved = aRows.filter(x => !prevAppIds.has(x.id));
    const delta = Math.max(
      newlyApproved.length,
      (Number(counts?.Approved || 0) - Number(prevEsaApproved.counts?.Approved || 0))
    );
    const rejDelta = Number(counts?.Rejected || 0) - Number(prevEsaApproved.counts?.Rejected || 0);
    if (delta > 0) {
      await flyPendingToApproved(delta, newlyApproved.map(x => x.ticket_no));
      if (v !== view || !document.body.contains(el)) return;
    }
    if (rejDelta > 0 && $('#ov_rejected_card')) {
      await flyPendingToRejected(rejDelta, []);
      if (v !== view || !document.body.contains(el)) return;
    }
  }

  ovLastData = { counts, trend7, pendingItems, approvedItems, role };
  el.innerHTML = renderOverviewCards(ovLastData);
  startPendingStackLoop();
}

/* Reload the current list (after paging, filtering or new data) */
async function load() {
  if (!['mycalls', 'calls', 'records'].includes(tab)) return;
  const v = view, size = tab === 'calls' ? 20 : 25;
  const dayFilter = tab === 'mycalls' ? (F._dayFilter || '') : '';
  let r;
  if (dayFilter) {
    const res = await call('api_calls', { f: { q: F.q || '' }, p_limit: 1000, p_offset: 0 });
    if (!res || v !== view || !$('#list')) return;
    const todayIso = istDate();
    const yesterdayIso = addDaysIso(todayIso, -1);
    const monthStart = todayIso.slice(0, 8) + '01';
    const inPeriod = (res.rows || []).filter(x => {
      if (!x.submitted_at) return false;
      const d = istDate(x.submitted_at);
      if (dayFilter === 'today') return d === todayIso;
      if (dayFilter === 'yesterday') return d === yesterdayIso;
      if (dayFilter === 'thismonth') return d >= monthStart && d <= todayIso;
      return true;
    });
    const counts = {
      all: inPeriod.length,
      Pending: inPeriod.filter(x => x.status === 'Pending').length,
      Approved: inPeriod.filter(x => x.status === 'Approved').length,
      Rejected: inPeriod.filter(x => x.status === 'Rejected').length
    };
    const filtered = F.status ? inPeriod.filter(x => x.status === F.status) : inPeriod;
    const maxPage = Math.max(0, Math.ceil(filtered.length / size) - 1);
    if (page > maxPage) page = maxPage;
    r = { total: filtered.length, counts, rows: filtered.slice(page * size, (page + 1) * size) };
  } else {
    r = await call('api_calls', { f: F, p_limit: size, p_offset: page * size });
    if (!r || v !== view || !$('#list')) return;
    if (!r.rows.length && page) { page--; return load(); }
  }
  rows = r.rows;
  picked = new Set([...picked].filter(id => rows.some(x => x.id === id && x.status === 'Pending')));
  if ($('#stats')) {
    updateOverviewStats($('#stats'), r.counts, {
      role: me?.role,
      clickableRejected: tab !== 'records'
    });
  }
  if (tab === 'mycalls') document.querySelectorAll('[data-act="esa_status"]').forEach(b => b.classList.toggle('on', b.dataset.id === (F.status || '')));
  if ($('#list')) $('#list').innerHTML = (rows.length ? (LISTS[tab] ? LISTS[tab]() : LISTS.home()) : empty(tab === 'calls' && !O.mine.length ? 'Select ESA first. Their Cancel Calls will appear here.' : 'No calls found.')) + pager(r.total, size);
  drawBulk();
}

const LISTS = {
  home: () => table(['Ticket', 'Customer', 'Mobile', 'Created', 'Remarks', 'SDE Response', 'Status'], rows.map(x => `<tr><td>${esc(x.ticket_no)}</td><td>${esc(x.customer_name || '—')}</td><td>${esc(x.mobile_no || '—')}</td><td>${fd(x.created_date)}<div class="mu small">sent ${age(x)}</div></td><td class="col-remarks">${esc(x.remarks)}</td><td class="col-response">${x.status === 'Pending' ? btn('withdraw', 'Remove', x.id, 'no') : `${esc(x.response_remark || '—')}<div class="mu small">${ft(x.responded_at)}</div>${x.status === 'Rejected' ? `<div style="margin-top:4px">${btn('resubmit', 'Resubmit', x.id)}</div>` : ''}`}</td><td>${badge(x)}</td></tr>`).join('')),
  mycalls: () => LISTS.home(),
  calls: () => rows.map(x => `<div class="cc"><div class="row">
    <label class="acts">${x.status === 'Pending' ? `<input type="checkbox" data-pick="${x.id}" ${picked.has(x.id) ? 'checked' : ''} aria-label="Select ${esc(x.ticket_no)}">` : ''}<b>${esc(x.ticket_no)}</b></label><span>${badge(x)}</span></div>
    <div class="kv"><span>ESA</span><span>${esc(x.company)}${x.account_deleted ? ' <b style="color:var(--er)">(Deleted Account)</b>' : ''} (${esc(x.lcode)})</span><span>Customer</span><span>${esc(x.customer_name || '—')}</span><span>Mobile</span><span>${esc(x.mobile_no || '—')}</span><span>Created Date</span><span>${fd(x.created_date)}</span><span>Submitted</span><span>${ft(x.submitted_at)} · ${age(x)}</span><span>ESA Remarks</span><span>${esc(x.remarks)}</span>${x.response_remark ? `<span>Response</span><span>${esc(x.response_remark)} — ${x.sde_deleted ? '<b style="color:var(--er)">SDE Gone</b>' : esc(x.sde || '—')}</span>` : ''}</div>
    ${x.status === 'Pending' ? btn('approve', 'Approve', x.id, 'ok') + ' ' + btn('reject', 'Reject', x.id, 'no') : ''}</div>`).join(''),
  records: () => {
    const canCrud = me?.role === 'admin' || me?.role === 'bm';
    const heads = ['Ticket', 'Customer', 'Mobile', 'Created', 'ESA', 'L-Code', 'SDE', 'Status', 'Remarks', ...(canCrud ? ['Actions'] : [])];
    return table(heads, rows.map(x => `<tr class="cl" tabindex="0" data-act="detail" data-id="${x.id}"><td>${esc(x.ticket_no)}</td><td>${esc(x.customer_name || '—')}</td><td>${esc(x.mobile_no || '—')}</td><td>${fd(x.created_date)}</td><td>${esc(x.company)}${x.account_deleted ? ' <span class="chip" style="font-size:0.68rem;color:var(--er)">Deleted Account</span>' : ''}</td><td>${esc(x.lcode)}</td><td title="${esc(x.sde_deleted ? 'SDE Gone' : (x.sde || ''))}">${x.sde_deleted ? '<span class="chip" style="font-size:0.68rem;color:var(--er)">SDE Gone</span>' : esc(x.sde || '—')}</td><td>${badge(x)}</td><td class="col-remarks" data-tip="${esc(x.remarks)}">${esc(x.remarks)}</td>${canCrud ? `<td class="acts">${btn('call_edit', 'Edit', x.id)} ${btn('call_delete', 'Delete', x.id, 'no')}</td>` : ''}</tr>`).join(''));
  }
};
function detail(id) {
  const x = rows.find(r => r.id === id) || overviewRows.find(r => r.id === id) || bmAllRows.find(r => r.id === id);
  if (!x) return;
  const kv = [['Customer', x.customer_name || '—'], ['Mobile Number', x.mobile_no || '—'], ['ESA', x.company + (x.account_deleted ? ' (Deleted Account)' : '')], ['L-Code', x.lcode], ['Account Status', x.account_deleted ? 'Deleted Account' : 'Active'], ['Created Date', fd(x.created_date)], ['Submitted At', ft(x.submitted_at)], ['ESA Remarks', x.remarks], ['SDE', x.sde_deleted ? 'SDE Gone' : (x.sde || '—')], ['SDE Response', x.response_remark || '—'], ['Responded At', ft(x.responded_at) || '—']];
  const isBmReadOnlyView = me?.role === 'bm' && (tab === 'bm_dashboard' || tab === 'bm_tree');
  const crudBar = !isBmReadOnlyView && (me?.role === 'admin' || me?.role === 'bm')
    ? `<div class="acts" style="justify-content:flex-end;margin-top:14px">${btn('call_edit', `${ico('edit', 13)} Edit Call`, x.id)} ${btn('call_delete', `${ico('trash', 13)} Delete Call`, x.id, 'no')}</div>`
    : '';
  modal(`<h2>Ticket ${esc(x.ticket_no)}</h2><div class="kv"><span>Status</span><span>${badge(x)}</span>${kv.map(([k, v]) => `<span>${k}</span><span>${esc(v)}</span>`).join('')}</div>${crudBar}`);
}

/* ---------- export & import helpers ---------- */
async function ensureXLSX() {
  if (window.XLSX) return true;
  await new Promise(res => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = s.onerror = res;
    document.head.append(s);
  });
  return !!window.XLSX;
}

const debounce = (fn, ms) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

/* ---------- sample template download ---------- */
async function downloadSampleTemplate() {
  if (!await ensureXLSX()) return toast('Could not load Excel library', true);
  const data = [
    ['Ticket Number', 'Customer Name', 'Mobile Number', 'Created Date', 'Remarks'],
    ['B26112638193397', 'Ahmad Khan', '9876543210', '26/11/2026', 'Customer No Need Service'],
    ['I25081512345678', 'Priya Sharma', '9123456780', '', 'Wrongly Booking'],
    ['S24030512345678', 'Ravi Kumar', '9988776655', '05/03/2024', 'Customer rescheduled service']
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 20 }, { wch: 20 }, { wch: 16 }, { wch: 15 }, { wch: 40 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sample Template');
  XLSX.writeFile(wb, 'sample_cancel_calls_template.xlsx');
  toast('Sample template downloaded');
}

/* ---------- bulk import ---------- */
let importRows = [], importErrors = [];

function openBulkImport() {
  importRows = [];
  importErrors = [];
  const html = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <h2>Bulk Import Cancel Calls</h2>
      <button type="button" class="btn sm" data-act="sample_template">${ico('file', 14)} Download Sample Template</button>
    </div>
    <p class="mu small">Upload Excel (.xlsx, .xls) or CSV. Ticket Number and Remarks are mandatory. Created Date is optional (automatically extracted from Ticket Number if empty).</p>
    <div class="dropzone" id="dz">
      <input type="file" id="import_file" accept=".xlsx,.xls,.csv" style="display:none">
      <p style="margin:0;pointer-events:none">${ico('folder', 16)} <b>Click to select</b> or drag & drop Excel / CSV file here</p>
    </div>
    <div id="import_view"></div>
  `;
  modal(html, 'lg');

  const dz = $('#dz');
  const fileInput = $('#import_file');
  if (dz && fileInput) {
    dz.onclick = () => fileInput.click();
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('dragover'); };
    dz.ondragleave = () => dz.classList.remove('dragover');
    dz.ondrop = e => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer.files?.length) handleImportFile(e.dataTransfer.files[0]);
    };
    fileInput.onchange = e => {
      if (e.target.files?.length) handleImportFile(e.target.files[0]);
    };
  }
}

async function handleImportFile(file) {
  if (!await ensureXLSX()) return toast('Could not load Excel library', true);
  toast('Reading ' + file.name + '…');

  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '', raw: false });
      if (!rawRows.length) return toast('Uploaded file has no data rows', true);

      const tickets = rawRows.map(r => String(Object.entries(r).find(([k]) => k.toLowerCase().includes('ticket'))?.[1] || '').trim().toUpperCase()).filter(Boolean);
      const found = await call('api_check_tickets', { p_tickets: tickets });
      if (!found) return;
      const existingTickets = new Set(Array.isArray(found) ? found : []);

      importRows = [];
      importErrors = [];
      const seenInFile = new Map();

      rawRows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const findVal = (keys) => {
          for (const k of Object.keys(r)) {
            const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (keys.some(key => clean.includes(key))) return String(r[k] || '').trim();
          }
          return '';
        };

        const ticket = findVal(['ticket']).toUpperCase();
        const customer = findVal(['customer', 'client']);
        const mobile = findVal(['mobile', 'phone', 'contact', 'cell', 'tel']);
        const rawDate = findVal(['createddate', 'calldate', 'date']);
        const remarks = findVal(['remark', 'reason', 'note', 'desc']);

        if (!ticket && !remarks && !customer && !mobile && !rawDate) return;

        let error = '';
        if (!ticket || ticket.length < 7) {
          error = 'Ticket Number is required (min 7 characters)';
        } else if (!remarks) {
          error = 'Remarks are required';
        } else if (seenInFile.has(ticket)) {
          error = `Duplicate in file (same as Row ${seenInFile.get(ticket)})`;
        } else if (existingTickets.has(ticket)) {
          error = 'Duplicate: Ticket already submitted in database';
        } else {
          const dateStr = extractDate(ticket, rawDate);
          if (!dateStr) {
            error = 'Could not extract valid date from Ticket Number or Created Date';
          } else {
            const iso = toIsoDate(dateStr);
            if (!iso) error = 'Invalid date format (must be DD/MM/YYYY or YYYY-MM-DD)';
            else {
              seenInFile.set(ticket, rowNum);
              importRows.push({ rowNum, ticket, customer, mobile, dateStr, isoDate: iso, remarks });
              return;
            }
          }
        }

        importErrors.push({ rowNum, ticket: ticket || '—', customer: customer || '—', mobile: mobile || '—', rawDate: rawDate || '—', remarks: remarks || '—', error });
      });

      renderImportPreview();
    } catch (err) {
      console.error(err);
      toast('Failed to parse file: ' + err.message, true);
    }
  };
  reader.readAsArrayBuffer(file);
}

function renderImportPreview() {
  const total = importRows.length + importErrors.length;
  const valid = importRows.length;
  const failed = importErrors.length;

  const summary = `
    <div class="summary-bar">
      <div>Total Records: <span>${total}</span></div>
      <div style="color:var(--ok)">✓ Valid / Ready: <span>${valid}</span></div>
      <div style="color:var(--er)">✗ Errors / Duplicates: <span>${failed}</span></div>
    </div>
  `;

  const allRows = [
    ...importErrors.map(e => ({ ...e, isValid: false })),
    ...importRows.map(r => ({ ...r, isValid: true, error: '' }))
  ].sort((a, b) => a.rowNum - b.rowNum);

  const previewTable = `
    <div class="tw" style="max-height:280px;overflow-y:auto;margin:10px 0">
      <table>
        <thead><tr><th>Row</th><th>Ticket</th><th>Customer</th><th>Mobile</th><th>Created Date</th><th>Remarks</th><th>Status</th></tr></thead>
        <tbody>
          ${allRows.slice(0, 100).map(r => `
            <tr style="${r.isValid ? '' : 'background:#ffebee'}">
              <td>${r.rowNum}</td>
              <td><b>${esc(r.ticket)}</b></td>
              <td>${esc(r.customer || '—')}</td>
              <td>${esc(r.mobile || '—')}</td>
              <td>${esc(r.isValid ? r.dateStr : r.rawDate)}</td>
              <td>${esc(r.remarks)}</td>
              <td>${r.isValid ? '<span class="pill ok">✓ Valid</span>' : `<span class="pill er" title="${esc(r.error)}">✗ ${esc(r.error)}</span>`}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ${allRows.length > 100 ? `<p class="mu small">Showing first 100 of ${allRows.length} records.</p>` : ''}
  `;

  const actions = `
    <div class="row" style="margin-top:14px;justify-content:space-between">
      <div>
        ${failed > 0 ? `<button type="button" class="btn sm" id="dl_errors">${ico('download', 14)} Download ${failed} Error Rows</button>` : ''}
      </div>
      <div>
        <button type="button" class="btn" data-act="close">Cancel</button>
        <button type="button" class="btn pri" id="submit_import" ${valid === 0 ? 'disabled' : ''}>
          Submit ${valid} Valid Calls
        </button>
      </div>
    </div>
  `;

  $('#import_view').innerHTML = summary + previewTable + actions;
  if ($('#dl_errors')) $('#dl_errors').onclick = downloadErrorRows;
  if ($('#submit_import')) $('#submit_import').onclick = submitBulkImport;
}

function downloadErrorRows() {
  if (!importErrors.length) return toast('No error rows to download');
  const data = [
    ['Excel Row', 'Ticket Number', 'Customer Name', 'Mobile Number', 'Created Date', 'Remarks', 'Error Reason'],
    ...importErrors.map(e => [e.rowNum, e.ticket, e.customer, e.mobile, e.rawDate, e.remarks, e.error])
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 10 }, { wch: 20 }, { wch: 20 }, { wch: 16 }, { wch: 15 }, { wch: 30 }, { wch: 45 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rejected Rows');
  XLSX.writeFile(wb, 'import_rejected_rows_' + new Date().toISOString().slice(0, 10) + '.xlsx');
  toast('Downloaded ' + importErrors.length + ' rejected rows');
}

async function submitBulkImport() {
  if (!importRows.length) return;
  const btn = $('#submit_import');
  if (btn) btn.disabled = true;
  toast('Importing ' + importRows.length + ' calls…');

  const payload = importRows.map(r => ({
    ticket: r.ticket,
    date: r.isoDate,
    customer: r.customer,
    mobile: r.mobile,
    remarks: r.remarks
  }));

  const btnRect = btn?.getBoundingClientRect();
  const result = { total: payload.length, inserted: 0, duplicates: 0, failed: 0, dup_tickets: [] };
  for (let n = 0; n < payload.length; n += 500) {
    const r = await call('api_bulk_submit', { p_calls: payload.slice(n, n + 500) });
    if (!r) { result.failed += payload.length - n; break; } // safe to import the same file again
    ['inserted', 'duplicates', 'failed'].forEach(k => result[k] += r[k]);
    result.dup_tickets.push(...r.dup_tickets);
  }

  $('.ov')?.remove();
  if (result.inserted > 0 && tab === 'home' && $('#ov_pending_card')) {
    const dupSet = new Set((result.dup_tickets || []).map(t => String(t).toUpperCase()));
    const insertedLabels = payload
      .filter(p => !dupSet.has(String(p.ticket).toUpperCase()))
      .slice(0, result.inserted)
      .map(p => p.ticket);
    await flyCallsToPending(btnRect || $('[data-act="bulk_import"]'), result.inserted, insertedLabels);
    const res = await call('api_calls', { f: {}, p_limit: 1, p_offset: 0 }, true);
    if (res && $('#stats')) await updateOverviewStats($('#stats'), res.counts, { role: 'esa', clickableRejected: true });
  }

  modal(`
    <h2>Import Summary</h2>
    <div class="summary-bar" style="flex-direction:column;gap:8px">
      <div>Total Records: <b>${result.total}</b></div>
      <div style="color:var(--ok)">✓ Successfully Imported: <b>${result.inserted}</b></div>
      <div style="color:var(--wn)">${ico('alert', 14)} Duplicate Records Skipped: <b>${result.duplicates}</b></div>
      <div style="color:var(--er)">✗ Failed Records: <b>${result.failed}</b></div>
      ${result.dup_tickets?.length ? `<div class="mu small">Duplicate tickets: ${esc(result.dup_tickets.slice(0, 5).join(', '))}${result.dup_tickets.length > 5 ? '…' : ''}</div>` : ''}
    </div>
  `);

  if (tab !== 'home' && tab !== 'mycalls') await go('mycalls');
  else if (tab === 'mycalls') await load();
}

/* ---------- ESA export modal with filters ---------- */
function openEsaExport() {
  const expF = {
    from: F.from || '',
    to: F.to || '',
    ticket: '',
    customer: '',
    status: F.status || '',
    q: F.q || ''
  };

  const html = `
    <h2>Export Cancel Calls</h2>
    <p class="mu small">Select filters to export your cancel calls. Data is exported directly matching your selected criteria.</p>
    <div class="frm">
      <div><label class="l" for="ef_from">From Date</label><input type="date" id="ef_from" value="${esc(expF.from)}"></div>
      <div><label class="l" for="ef_to">To Date</label><input type="date" id="ef_to" value="${esc(expF.to)}"></div>
      <div><label class="l" for="ef_status">Status</label><select id="ef_status">
        <option value="">All Statuses</option>
        <option value="Pending" ${expF.status === 'Pending' ? 'selected' : ''}>Pending</option>
        <option value="Approved" ${expF.status === 'Approved' ? 'selected' : ''}>Approved</option>
        <option value="Rejected" ${expF.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
      </select></div>
      <div><label class="l" for="ef_tk">Ticket Number</label><input id="ef_tk" placeholder="Filter by Ticket #"></div>
      <div><label class="l" for="ef_cn">Customer Name</label><input id="ef_cn" placeholder="Filter by Customer"></div>
      <div><label class="l" for="ef_q">Search Remarks / Mobile / Any</label><input id="ef_q" value="${esc(expF.q)}" placeholder="Search keywords…"></div>
    </div>
    <div class="summary-bar" style="align-items:center;justify-content:space-between">
      <div>Total Matching Records: <b id="exp_count">Loading…</b></div>
      <div class="acts">
        <button type="button" class="btn sm pri" id="btn_exp_xlsx">${ico('spreadsheet', 14)} Export to Excel (.xlsx)</button>
        <button type="button" class="btn sm" id="btn_exp_csv">${ico('file', 14)} Export to CSV</button>
      </div>
    </div>
  `;
  modal(html, 'lg');

  const updateCount = async () => {
    if (!$('#exp_count')) return;
    $('#exp_count').textContent = 'Calculating…';
    expF.from = $('#ef_from').value;
    expF.to = $('#ef_to').value;
    expF.status = $('#ef_status').value;
    expF.ticket = $('#ef_tk').value.trim();
    expF.customer = $('#ef_cn').value.trim();
    expF.q = $('#ef_q').value.trim();

    const r = await call('api_calls', { f: expF, p_limit: 1, p_offset: 0 }, true);
    if ($('#exp_count')) $('#exp_count').textContent = (r?.total ?? 0) + ' records';
  };

  ['ef_from', 'ef_to', 'ef_status', 'ef_tk', 'ef_cn', 'ef_q'].forEach(id => {
    const el = $('#' + id);
    if (el) {
      el.oninput = debounce(updateCount, 300);
      el.onchange = updateCount;
    }
  });

  updateCount();

  $('#btn_exp_xlsx').onclick = () => doEsaExport('xlsx', expF);
  $('#btn_exp_csv').onclick = () => doEsaExport('csv', expF);
}

function formatExportRow(x) {
  const autoExtracted = extractDate(x.ticket_no, '') ? 'Yes' : 'No';
  const approverName = x.status === 'Pending' ? 'Pending' : (x.sde_deleted ? 'SDE Gone' : (x.sde_name || x.sde || 'SDE Gone'));
  const approverEmail = x.status === 'Pending' ? '—' : (x.sde_deleted ? 'SDE Gone' : (x.sde || 'SDE Gone'));
  return {
    'Created Date': fd(x.created_date) || x.created_date,
    'Ticket Number': x.ticket_no,
    'ESA Name': x.account_deleted ? `${x.company || 'Deleted'} (Deleted Account)` : x.company,
    'L-Code': x.lcode,
    'Customer Name': x.customer_name || '—',
    'Mobile Number': x.mobile_no || '—',
    'Remarks': x.remarks || '',
    'Status': x.status,
    'Approved / Rejected By': approverName,
    'SDE Response': x.response_remark || '—',
    'Submitted At': ft(x.submitted_at) || '—',
    'Approval/Rejected Date': ft(x.responded_at) || '—',
    'Approver Email ID': approverEmail,
    '(date auto-extracted)': autoExtracted
  };
}

async function doEsaExport(type, filter) {
  toast('Preparing export…');
  let all = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await call('api_calls', { f: filter, p_limit: 1000, p_offset: offset });
    if (!r) return;
    all = all.concat(r.rows);
    if (r.rows.length < 1000) break;
  }
  if (!all.length) return toast('No records match the selected filters', true);

  const out = all.map(formatExportRow);

  const name = 'cancel_calls_' + me.lcode + '_' + new Date().toISOString().slice(0, 10);

  if (type === 'xlsx') {
    if (!await ensureXLSX()) return toast('Could not load Excel library', true);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(out);
    XLSX.utils.book_append_sheet(wb, ws, 'Cancel Calls');
    XLSX.writeFile(wb, name + '.xlsx');
  } else {
    const keys = Object.keys(out[0]);
    const cell = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
    const csv = [keys.map(cell).join(','), ...out.map(r => keys.map(k => cell(r[k])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = name + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  toast(`Export complete: ${all.length} records downloaded`);
}

/* ---------- admin/staff general export ---------- */
async function exportData(type) {
  if (me?.role === 'bm' && !hasPerm('calls.export')) return showPermissionDeniedModal('calls.export');
  toast('Preparing export…');
  let all = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await call('api_calls', { f: F, p_limit: 1000, p_offset: offset });
    if (!r) return;
    all = all.concat(r.rows);
    if (r.rows.length < 1000) break;
  }
  if (!all.length) return toast('No records to export', true);
  const out = all.map(formatExportRow);
  const name = 'cancel_calls_' + new Date().toLocaleDateString('en-CA');
  if (type === 'xlsx') {
    if (!await ensureXLSX()) return toast('Could not load Excel export. Use CSV.', true);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(out), 'Cancel Calls');
    XLSX.writeFile(wb, name + '.xlsx');
  } else {
    const keys = Object.keys(out[0]);
    const cell = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
    const csv = [keys.map(cell).join(','), ...out.map(r => keys.map(k => cell(r[k])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = name + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  toast('Export complete: ' + all.length + ' records');
}

/* ---------- SDE profile export ---------- */
async function doSdeExport(type) {
  toast('Preparing SDE export…');
  const filter = {
    from: $('#sx_from')?.value || '',
    to: $('#sx_to')?.value || '',
    status: $('#sx_status')?.value || '',
    company: $('#sx_co')?.value || '',
    q: $('#sx_q')?.value.trim() || ''
  };
  let all = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await call('api_calls', { f: filter, p_limit: 1000, p_offset: offset });
    if (!r) return;
    all = all.concat(r.rows);
    if (r.rows.length < 1000) break;
  }
  if (!all.length) return toast('No records match the selected export filters', true);

  const out = all.map(formatExportRow);

  const name = 'cancel_calls_sde_' + (me.user_id || 'export') + '_' + new Date().toISOString().slice(0, 10);

  if (type === 'xlsx') {
    if (!await ensureXLSX()) return toast('Could not load Excel library. Try CSV.', true);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(out);
    XLSX.utils.book_append_sheet(wb, ws, 'Cancel Calls');
    XLSX.writeFile(wb, name + '.xlsx');
  } else {
    const keys = Object.keys(out[0]);
    const cell = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
    const csv = [keys.map(cell).join(','), ...out.map(r => keys.map(k => cell(r[k])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = name + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  toast(`Export complete: ${all.length} records downloaded`);
}

/* ---------- ticket date ---------- */
function extractDate(ticketNumber, createdDate) {
  // User already entered Created Date
  if (createdDate && createdDate.trim() !== "") {
    return createdDate;
  }

  // If Created Date is empty, extract from Ticket Number
  if (!ticketNumber || ticketNumber.length < 7) {
    return "";
  }

  const year = "20" + ticketNumber.substring(1, 3);
  const month = ticketNumber.substring(3, 5);
  const day = ticketNumber.substring(5, 7);

  // Validate date
  const date = new Date(`${year}-${month}-${day}T00:00:00`);

  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() + 1 !== Number(month) ||
    date.getDate() !== Number(day)
  ) {
    return "";
  }

  return `${day}/${month}/${year}`;
}

function toIsoDate(d) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(d || '') || /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(d || '');
  if (!m) return null;
  const [y, mo, day] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const x = new Date(Date.UTC(+y, mo - 1, +day));
  if (x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== +day) return null;
  return `${y}-${mo.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/* ---------- admin dir helpers ---------- */
function renderCompaniesLcodes() {
  const q = (adminCoQ || '').toLowerCase();
  const list = (O.companies || []).filter(c => {
    if (!q) return true;
    if (c.name.toLowerCase().includes(q)) return true;
    return (O.lcodes || []).some(l => l.company_id === c.id && l.lcode.toLowerCase().includes(q));
  });
  const body = list.map(c => {
    const lcs = (O.lcodes || []).filter(x => x.company_id === c.id);
    const lcHtml = lcs.length
      ? lcs.map(l => `<span class="chip" style="margin:2px 4px 2px 0;display:inline-flex;align-items:center;gap:6px">
          <b>${esc(l.lcode)}</b>
          <span class="bd ${l.active ? 'Approved' : 'Rejected'}" style="font-size:0.7rem">${l.active ? 'Active' : 'Inactive'}</span>
          <button type="button" class="btn sm" style="padding:1px 6px;font-size:0.7rem" data-act="lcode_active" data-id="${l.id}">${l.active ? 'Disable' : 'Enable'}</button>
        </span>`).join(' ')
      : '<span class="mu">No L-Codes</span>';
    return `<tr>
      <td><b>${esc(c.name)}</b></td>
      <td class="col-chips">${lcHtml}</td>
      <td>${lcs.length}</td>
      <td class="acts">
        ${btn('open_edit_company', 'Edit', c.id)}
        ${btn('company_delete', 'Delete', c.id, 'no')}
      </td>
    </tr>`;
  }).join('');

  return `<div class="nu card">
    <div class="row">
      <h2>ESA &amp; L-Codes</h2>
      <div class="acts">
        <input id="adm_co_q" value="${esc(adminCoQ)}" placeholder="Search ESA or L-Code…" style="max-width:240px">
        <button type="button" class="btn sm pri" data-act="open_add_company">+ Add ESA</button>
      </div>
    </div>
    ${list.length ? table(['ESA Name', 'L-Codes', 'Count', 'Actions'], body) : empty('No ESA found.')}
  </div>`;
}

function renderMapping() {
  const q = (adminMapQ || '').toLowerCase();
  const sdes = (O.staff || []).filter(s => s.role === 'sde' && (!q || (s.name || '').toLowerCase().includes(q) || (s.user_id || '').toLowerCase().includes(q)));
  const body = sdes.map(s => {
    const compIds = s.companies || [];
    const compNames = compIds.map(cid => (O.companies || []).find(c => c.id === cid)?.name).filter(Boolean);
    return `<tr>
      <td><b>${esc(s.name || s.user_id)}</b><div class="mu small">${esc(s.user_id)}</div></td>
      <td class="col-chips">${compNames.length ? compNames.map(n => `<span class="chip" style="margin:2px 4px 2px 0;display:inline-block">${esc(n)}</span>`).join(' ') : '<span class="mu">None assigned</span>'}</td>
      <td><b>${compIds.length}</b></td>
      <td>${btn('open_map_sde', 'Assign ESA', s.id, 'pri')}</td>
    </tr>`;
  }).join('');

  return `<div class="nu card">
    <div class="row">
      <h2>L-Code / ESA Mapping (SDE)</h2>
      <div class="acts">
        <input id="adm_map_q" value="${esc(adminMapQ)}" placeholder="Search SDE…" style="max-width:240px">
      </div>
    </div>
    ${sdes.length ? table(['SDE', 'Assigned ESA', 'Count', 'Actions'], body) : empty('No SDE accounts found.')}
  </div>`;
}

function renderDirBulkImport() {
  return `
    ${driveState?._unreachable ? `
      <div class="nu card" style="border-left:4px solid var(--wn);padding:12px 16px">
        <b>Edge Function Not Deployed (<code>cc-backup</code>)</b>
        <p class="mu small" style="margin:4px 0 0">Google Drive OAuth, Cloud History, and Server Auto-Backup require deploying <code>supabase/functions/cc-backup</code>. <b>Download Backup (.zip)</b> and <b>Local .zip Restore</b> work directly via the database in the meantime.</p>
      </div>` : ''}
    <div class="nu card">
      <div class="row">
        <div>
          <h2>Bulk Import: SDE Email → ESA → L-Code</h2>
          <p class="mu small" style="margin:4px 0 0">Super Admin only. Upload an Excel (.xlsx, .xls) or CSV file to assign Companies and L-Codes to existing SDE accounts.</p>
        </div>
        <button type="button" class="btn sm" id="btn_lcode_tpl">${ico('file', 14)} Download Sample Template</button>
      </div>
      <div class="dropzone" id="lc_dz" style="margin-top:16px">
        <input type="file" id="lc_import_file" accept=".xlsx,.xls,.csv" style="display:none">
        <p style="margin:0;pointer-events:none">${ico('folder', 16)} <b>Click to select</b> or drag &amp; drop Excel / CSV file here</p>
        <p class="mu small" style="margin:6px 0 0;pointer-events:none">Required columns: <b>SDE Email ID</b>, <b>Company Name</b>, <b>L-Code</b></p>
      </div>
      <div id="lc_import_status" style="margin-top:14px"></div>
    </div>`;
}

function bindDirBulkImportEvents() {
  const tplBtn = $('#btn_lcode_tpl');
  if (tplBtn) {
    tplBtn.onclick = async () => {
      if (!await ensureXLSX()) return toast('Could not load Excel library', true);
      const sample = [
        { 'SDE Email ID': 'selvamurugan@bluestar.com', 'Company Name': '3S AC Services', 'L-Code': 'L300353-02' },
        { 'SDE Email ID': 'nirdev@bluestar.com', 'Company Name': 'Air Cool Service Center', 'L-Code': 'LA05309-00' },
        { 'SDE Email ID': 'tharrun@bluestar.com', 'Company Name': 'Basha Refrigeration', 'L-Code': 'LB01642-00' }
      ];
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(sample);
      XLSX.utils.book_append_sheet(wb, ws, 'SDE L-Code Mapping');
      XLSX.writeFile(wb, 'sde_lcode_bulk_import_template.xlsx');
    };
  }

  const dz = $('#lc_dz'), inp = $('#lc_import_file');
  if (!dz || !inp) return;
  dz.onclick = () => inp.click();
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => {
    e.preventDefault();
    dz.classList.remove('over');
    if (e.dataTransfer?.files?.[0]) handleLcodeImportFile(e.dataTransfer.files[0]);
  };
  inp.onchange = () => {
    if (inp.files?.[0]) handleLcodeImportFile(inp.files[0]);
    inp.value = '';
  };
}

async function handleLcodeImportFile(file) {
  if (me?.role !== 'admin') return;
  if (!await ensureXLSX()) return toast('Could not load Excel/CSV parser', true);
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
    if (!raw.length) return toast('The uploaded file is empty', true);

    const normKey = k => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const getVal = (row, keys) => {
      for (const k of Object.keys(row)) {
        if (keys.includes(normKey(k))) return String(row[k] ?? '').trim();
      }
      return '';
    };

    const sdeByEmail = new Map();
    (O.staff || []).forEach(s => sdeByEmail.set(String(s.user_id || '').toLowerCase().trim(), s));
    const compByName = new Map();
    (O.companies || []).forEach(c => compByName.set(String(c.name || '').toLowerCase().trim(), c));
    const lcodeByCode = new Map();
    (O.lcodes || []).forEach(l => lcodeByCode.set(String(l.lcode || '').toUpperCase().trim(), l));
    const sdeByCompany = new Map();
    (O.staff || []).filter(s => s.role === 'sde').forEach(s => {
      (s.companies || []).forEach(cid => sdeByCompany.set(String(cid), s));
    });

    const seenLcodes = new Set();
    const previewRows = raw.map((row, idx) => {
      const email = getVal(row, ['sdeemailid', 'sdeemail', 'email', 'emailid', 'userid', 'sde']).toLowerCase().trim();
      const company = getVal(row, ['companyname', 'company', 'cpname', 'esaname', 'servicecentre', 'servicecenter']).replace(/\s+/g, ' ').trim();
      const lcode = getVal(row, ['lcode', 'code']).toUpperCase().replace(/\s+/g, '').trim();

      const sde = sdeByEmail.get(email);
      const existingLc = lcodeByCode.get(lcode);
      const existingComp = compByName.get(company.toLowerCase());
      const curCompObj = existingLc ? compByName.get(String(existingLc.company || '').toLowerCase()) || (O.companies || []).find(c => c.id === existingLc.company_id) : existingComp;
      const curSde = curCompObj ? sdeByCompany.get(String(curCompObj.id)) : null;

      let status = 'READY TO IMPORT';
      let pillCls = 'ok';
      let valid = true;
      let needsUpdate = false;
      let allowReassign = false;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !sde || sde.role !== 'sde' || !sde.active) {
        status = 'INVALID SDE EMAIL';
        pillCls = 'er';
        valid = false;
      } else if (!lcode || lcode.length < 3) {
        status = 'INVALID L-CODE';
        pillCls = 'er';
        valid = false;
      } else if (!company || company.length < 2) {
        status = 'NEEDS REVIEW';
        pillCls = 'er';
        valid = false;
      } else if (seenLcodes.has(lcode)) {
        status = 'DUPLICATE L-CODE';
        pillCls = 'er';
        valid = false;
      } else if (existingLc && existingLc.company && existingLc.company.toLowerCase().trim() !== company.toLowerCase()) {
        status = 'COMPANY CONFLICT';
        pillCls = 'er';
        valid = false;
      } else if (curSde && curSde.id !== sde.id) {
        status = 'ASSIGNMENT UPDATE REQUIRED';
        pillCls = 'pending-req';
        needsUpdate = true;
      } else if (existingLc && curSde && curSde.id === sde.id) {
        status = 'EXISTING MAPPING';
        pillCls = 'locked';
      } else if (!existingComp) {
        status = 'NEW COMPANY';
        pillCls = 'ok';
      }

      if (lcode) seenLcodes.add(lcode);

      return {
        idx: idx + 1,
        email,
        sdeName: sde ? (sde.name || sde.user_id) : '—',
        company,
        lcode,
        currentInfo: curCompObj ? `${curCompObj.name}${curSde ? ' · ' + (curSde.name || curSde.user_id) : ''}` : '—',
        status,
        pillCls,
        valid,
        needsUpdate,
        allowReassign
      };
    });

    openLcodeImportPreview(previewRows, file.name);
  } catch (e) {
    toast('Failed to read file: ' + (e.message || 'Invalid format'), true);
  }
}

function openLcodeImportPreview(previewRows, fileName) {
  const drawPreview = () => {
    const counts = {
      total: previewRows.length,
      ready: previewRows.filter(r => r.valid && !r.needsUpdate).length,
      updates: previewRows.filter(r => r.needsUpdate).length,
      approvedUpdates: previewRows.filter(r => r.needsUpdate && r.allowReassign).length,
      invalid: previewRows.filter(r => !r.valid).length
    };
    const importableCount = counts.ready + counts.approvedUpdates;

    const tbody = previewRows.map((r, i) => `
      <tr>
        <td>${r.idx}</td>
        <td>${esc(r.email)}</td>
        <td>${esc(r.sdeName)}</td>
        <td><b>${esc(r.company)}</b></td>
        <td><code>${esc(r.lcode)}</code></td>
        <td class="mu small">${esc(r.currentInfo)}</td>
        <td><span class="pill ${r.pillCls}">${esc(r.status)}</span></td>
        <td>${r.needsUpdate
        ? `<label class="ck plain" style="margin:0"><input type="checkbox" data-lc-upd="${i}" ${r.allowReassign ? 'checked' : ''}><span>Update</span></label>`
        : (r.valid ? '<span class="mu small">Include</span>' : '<span class="mu small">Skip</span>')}</td>
      </tr>`).join('');

    modal(`
      <div class="row" style="margin-bottom:8px">
        <div>
          <h2>Preview Import: ${esc(fileName)}</h2>
          <p class="mu small" style="margin:2px 0 0">Review validated mappings before saving to the database.</p>
        </div>
        <button type="button" class="modal-x" data-act="close" aria-label="Close">×</button>
      </div>
      <div class="acts" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">
        <span class="chip">Total: <b>${counts.total}</b></span>
        <span class="pill ok">Ready / New / Existing: <b>${counts.ready}</b></span>
        ${counts.updates ? `<span class="pill pending-req">Update Required: <b>${counts.updates}</b></span>` : ''}
        ${counts.invalid ? `<span class="pill er">Invalid / Conflict: <b>${counts.invalid}</b></span>` : ''}
        ${counts.updates ? `<label class="ck plain" style="margin-left:auto"><input type="checkbox" id="lc_upd_all" ${counts.approvedUpdates === counts.updates ? 'checked' : ''}><span>Approve all ${counts.updates} assignment updates</span></label>` : ''}
      </div>
      <div class="tw" style="max-height:380px;overflow:auto">
        <table>
          <thead><tr><th>#</th><th>SDE Email</th><th>SDE Name</th><th>ESA Name</th><th>L-Code</th><th>Current Mapping</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>
      <div id="lc_preview_prog" class="mu small" style="margin-top:10px"></div>
      <div class="row" style="justify-content:flex-end;gap:10px;margin-top:14px">
        <button type="button" class="btn" data-act="close">Cancel</button>
        <button type="button" class="btn pri" id="btn_confirm_lc_import" ${importableCount ? '' : 'disabled'}>Confirm Import (${importableCount} rows)</button>
      </div>
    `, 'lg');

    document.querySelectorAll('input[data-lc-upd]').forEach(cb => {
      cb.onchange = () => {
        previewRows[+cb.dataset.lcUpd].allowReassign = cb.checked;
        drawPreview();
      };
    });
    if ($('#lc_upd_all')) {
      $('#lc_upd_all').onchange = e => {
        previewRows.forEach(r => { if (r.needsUpdate) r.allowReassign = e.target.checked; });
        drawPreview();
      };
    }

    const confirmBtn = $('#btn_confirm_lc_import');
    if (confirmBtn) {
      confirmBtn.onclick = async () => {
        confirmBtn.disabled = true;
        if ($('#lc_preview_prog')) $('#lc_preview_prog').textContent = 'Importing validated mappings… Please wait.';
        const payload = previewRows.map(r => ({
          email: r.email,
          company: r.company,
          lcode: r.lcode,
          allow_reassign: !!r.allowReassign
        }));
        const res = await call('api_admin_bulk_lcode_import', { p_rows: payload });
        if (!res || res.error) {
          confirmBtn.disabled = false;
          if ($('#lc_preview_prog')) $('#lc_preview_prog').textContent = '';
          return;
        }
        document.querySelectorAll('.ov').forEach(el => el.remove());
        O = await call('api_options') || O;
        VIEWS.dir();
        showLcodeImportSummary(res);
      };
    }
  };
  drawPreview();
}

function showLcodeImportSummary(res) {
  const sdeRows = (res.sde_summary || []).map(s => `
    <tr>
      <td><b>${esc(s.name)}</b></td>
      <td>${esc(s.email)}</td>
      <td><b>${s.count}</b> (Total assigned: ${s.total_lcodes})</td>
    </tr>`).join('');

  const errs = res.error_rows || [];
  modal(`
    <div class="row" style="margin-bottom:10px">
      <h2>Bulk Import Summary</h2>
      <button type="button" class="modal-x" data-act="close" aria-label="Close">×</button>
    </div>
    <div class="summary-bar" style="flex-direction:column;gap:6px;margin-bottom:14px">
      <div>Total Uploaded Rows: <b>${res.total}</b></div>
      <div style="color:var(--ok)">${ico('check', 14)} Successfully Imported: <b>${res.imported}</b> (New Companies: <b>${res.new_companies}</b>, Assigned L-Codes: <b>${res.assigned_lcodes}</b>, Updated Assignments: <b>${res.updated_assignments}</b>)</div>
      <div style="color:var(--wn)">${ico('alert', 14)} Skipped Rows: <b>${res.skipped}</b></div>
      <div style="color:var(--er)">Failed Rows: <b>${res.failed}</b> (Invalid SDE Emails: <b>${res.invalid_sde}</b>)</div>
    </div>
    ${sdeRows ? `<h3 style="font-size:0.95rem;margin:12px 0 8px">SDE-wise Assignment Summary</h3>${table(['SDE Name', 'Email', 'Assigned L-Code Count'], sdeRows)}` : ''}
    <div class="row" style="justify-content:flex-end;gap:10px;margin-top:14px">
      ${errs.length ? `<button type="button" class="btn sm" id="btn_dl_lc_err_xlsx">${ico('spreadsheet', 14)} Error Report (.xlsx)</button>
                       <button type="button" class="btn sm" id="btn_dl_lc_err_csv">${ico('file', 14)} Error Report (.csv)</button>` : ''}
      <button type="button" class="btn pri" data-act="close">Done</button>
    </div>
  `, 'lg');

  const dlErr = async type => {
    if (!await ensureXLSX()) return toast('Could not load Excel library', true);
    const out = errs.map(e => ({ 'SDE Email ID': e.email, 'Company Name': e.company, 'L-Code': e.lcode, 'Reason': e.reason }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(out);
    XLSX.utils.book_append_sheet(wb, ws, 'Import Errors');
    XLSX.writeFile(wb, `lcode_import_errors_${new Date().toISOString().slice(0, 10)}.${type}`);
  };
  if ($('#btn_dl_lc_err_xlsx')) $('#btn_dl_lc_err_xlsx').onclick = () => dlErr('xlsx');
  if ($('#btn_dl_lc_err_csv')) $('#btn_dl_lc_err_csv').onclick = () => dlErr('csv');
}

/* ---------- BM Dynamic Dashboard & Mapping Tree helpers ---------- */
function bmDateRange(period, customFrom, customTo) {
  const today = istDate();
  if (period === 'today') return { from: today, to: today, label: `Today (${fd(today)})` };
  if (period === 'yesterday') {
    const y = addDaysIso(today, -1);
    return { from: y, to: y, label: `Yesterday (${fd(y)})` };
  }
  if (period === '7d') {
    const f = addDaysIso(today, -6);
    return { from: f, to: today, label: `Last 7 Days (${fd(f)} – ${fd(today)})` };
  }
  if (period === '30d') {
    const f = addDaysIso(today, -29);
    return { from: f, to: today, label: `Last 30 Days (${fd(f)} – ${fd(today)})` };
  }
  if (period === 'thismonth') {
    const f = today.slice(0, 8) + '01';
    return { from: f, to: today, label: `This Month (${fd(f)} – ${fd(today)})` };
  }
  if (period === 'all') return { from: '', to: '', label: 'All Time' };
  const f = customFrom || addDaysIso(today, -6);
  const t = customTo || today;
  return { from: f, to: t, label: `Custom (${fd(f)} – ${fd(t)})` };
}

function bmLoadMeta(count, maxCount) {
  if (!count || !maxCount) return { cls: 'load-low', label: 'Low', color: '#059669' };
  const ratio = count / maxCount;
  if (ratio <= 0.25) return { cls: 'load-low', label: 'Low', color: '#059669' };
  if (ratio <= 0.55) return { cls: 'load-med', label: 'Medium', color: '#ca8a04' };
  if (ratio <= 0.80) return { cls: 'load-high', label: 'High', color: '#ea580c' };
  return { cls: 'load-vhigh', label: 'Very High', color: '#e11d48' };
}

function bmPendingAgeMeta(calls) {
  const fmtDur = ms => {
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return '< 1m';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (hrs < 24) return remM ? `${hrs}h ${remM}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return remH ? `${days}d ${remH}h` : `${days}d`;
  };

  const pend = (calls || []).filter(c => c.status === 'Pending' && c.submitted_at);
  if (!pend.length) {
    const resolved = (calls || [])
      .filter(c => (c.status === 'Approved' || c.status === 'Rejected') && c.submitted_at && c.responded_at)
      .sort((a, b) => new Date(b.responded_at).getTime() - new Date(a.responded_at).getTime())
      .slice(0, 10);
    const resAvgMs = resolved.length
      ? resolved.reduce((s, c) => s + Math.max(0, new Date(c.responded_at).getTime() - new Date(c.submitted_at).getTime()), 0) / resolved.length
      : null;
    return {
      hasPending: false,
      cls: 'age-clear',
      maxMs: 0,
      text: 'All Clear',
      avgText: resAvgMs !== null ? `Avg ${fmtDur(resAvgMs)}` : 'Avg —'
    };
  }
  const now = Date.now();
  const ages = pend.map(c => Math.max(0, now - new Date(c.submitted_at).getTime()));
  const maxMs = Math.max(...ages);
  const avgMs = ages.reduce((s, a) => s + a, 0) / ages.length;

  const hrs = maxMs / 3600000;
  const cls = hrs >= 24 ? 'age-crit' : (hrs >= 4 ? 'age-warn' : 'age-fresh');
  const label = hrs >= 24 ? 'Overdue' : 'Waiting';
  return {
    hasPending: true,
    cls,
    maxMs,
    short: fmtDur(maxMs),
    text: `${label} ${fmtDur(maxMs)}`,
    avgText: `Avg ${fmtDur(avgMs)}`
  };
}

async function fetchBmCallsForRange(from, to) {
  const f = {};
  if (from) f.sub_from = from;
  if (to) f.sub_to = to;
  let all = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await call('api_calls', { f, p_limit: 1000, p_offset: offset }, offset > 0);
    if (!r) return null;
    const chunk = r.rows || [];
    all = all.concat(chunk);
    if (chunk.length < 1000 || offset >= 9000) break;
  }
  bmAllRows = all;
  return all;
}

function buildBmHierarchy(allCalls) {
  const companies = O.companies || [];
  const lcodes = O.lcodes || [];
  const sdes = (O.staff || []).filter(s => s.role === 'sde');

  const compById = new Map(companies.map(c => [String(c.id), c]));
  const compByName = new Map(companies.map(c => [String(c.name || '').toLowerCase().trim(), c]));
  const lcById = new Map(lcodes.map(l => [String(l.id), l]));
  const lcsByCo = new Map();
  lcodes.forEach(l => {
    const cid = String(l.company_id || '');
    if (!lcsByCo.has(cid)) lcsByCo.set(cid, []);
    lcsByCo.get(cid).push(l);
  });

  const callsByCo = new Map();
  const callsByLc = new Map();
  (allCalls || []).forEach(c => {
    const lc = lcById.get(String(c.lcode_id || ''));
    const cid = String(c.company_id || lc?.company_id || compByName.get(String(c.company || '').toLowerCase().trim())?.id || '');
    if (!callsByCo.has(cid)) callsByCo.set(cid, []);
    callsByCo.get(cid).push(c);
    const lid = String(c.lcode_id || c.lcode || 'unknown');
    if (!callsByLc.has(lid)) callsByLc.set(lid, []);
    callsByLc.get(lid).push(c);
  });

  const summarize = list => {
    let Pending = 0, Approved = 0, Rejected = 0;
    list.forEach(x => {
      if (x.status === 'Pending') Pending++;
      else if (x.status === 'Approved') Approved++;
      else if (x.status === 'Rejected') Rejected++;
    });
    return { total: list.length, Pending, Approved, Rejected };
  };

  const mappedCoIds = new Set();
  const sdeNodes = sdes.map(s => {
    const assignedCoIds = [...new Set((s.companies || []).map(String))];
    const esaList = [];
    const sdeCalls = [];
    let lcCount = 0;

    assignedCoIds.forEach(cid => {
      mappedCoIds.add(cid);
      const co = compById.get(cid);
      const coCalls = callsByCo.get(cid) || [];
      const coLcs = lcsByCo.get(cid) || [];
      lcCount += coLcs.length;
      sdeCalls.push(...coCalls);
      const coStats = summarize(coCalls);
      esaList.push({
        id: cid,
        name: co?.name || coCalls[0]?.company || 'Unknown ESA',
        lcodes: coLcs.map(l => l.lcode),
        lcodeObjs: coLcs,
        calls: coCalls,
        ...coStats
      });
    });

    const stats = summarize(sdeCalls);
    return {
      id: String(s.id),
      name: s.name || s.user_id,
      user_id: s.user_id,
      active: s.active !== false,
      esaCount: esaList.length,
      lcCount,
      esas: esaList.sort((a, b) => b.total - a.total || b.Pending - a.Pending || a.name.localeCompare(b.name)),
      calls: sdeCalls,
      ...stats
    };
  }).sort((a, b) => b.total - a.total || b.Pending - a.Pending || a.name.localeCompare(b.name));

  const unmappedEsas = [];
  const unmappedCalls = [];
  let unmappedLcCount = 0;
  callsByCo.forEach((coCalls, cid) => {
    if (mappedCoIds.has(cid)) return;
    const co = compById.get(cid);
    const coLcs = lcsByCo.get(cid) || [];
    unmappedLcCount += coLcs.length;
    unmappedCalls.push(...coCalls);
    unmappedEsas.push({
      id: cid || 'unknown',
      name: co?.name || coCalls[0]?.company || 'Unassigned ESA',
      lcodes: coLcs.length ? coLcs.map(l => l.lcode) : [...new Set(coCalls.map(c => c.lcode).filter(Boolean))],
      lcodeObjs: coLcs,
      calls: coCalls,
      ...summarize(coCalls)
    });
  });
  if (unmappedCalls.length) {
    sdeNodes.push({
      id: '__unassigned__',
      name: 'Unassigned ESA',
      user_id: 'Not mapped to an SDE',
      active: true,
      isUnassigned: true,
      esaCount: unmappedEsas.length,
      lcCount: unmappedLcCount,
      esas: unmappedEsas.sort((a, b) => b.total - a.total || b.Pending - a.Pending || a.name.localeCompare(b.name)),
      calls: unmappedCalls,
      ...summarize(unmappedCalls)
    });
  }

  return { sdeNodes, compById, lcById, lcsByCo, callsByCo, callsByLc, summarize };
}

function renderBmPerfBar(s) {
  if (!s.total) return '<div class="bm-perf-bar"><div class="bm-perf-app" style="width:0%"></div></div>';
  const a = (s.Approved / s.total) * 100;
  const p = (s.Pending / s.total) * 100;
  const r = (s.Rejected / s.total) * 100;
  return `<div class="bm-perf-bar" title="Approved: ${s.Approved} · Pending: ${s.Pending} · Rejected: ${s.Rejected}">
    <div class="bm-perf-app" style="width:${a.toFixed(1)}%"></div>
    <div class="bm-perf-pend" style="width:${p.toFixed(1)}%"></div>
    <div class="bm-perf-rej" style="width:${r.toFixed(1)}%"></div>
  </div>`;
}

function renderBmDayDistribution(allCalls, from, to, selectedDay = '') {
  const daysMap = new Map();
  if (from && to && istDayMs(to) >= istDayMs(from)) {
    const diff = Math.min(30, Math.round((istDayMs(to) - istDayMs(from)) / 864e5));
    for (let i = 0; i <= diff; i++) {
      const d = addDaysIso(from, i);
      daysMap.set(d, 0);
    }
  } else {
    const today = istDate();
    for (let i = -13; i <= 0; i++) {
      daysMap.set(addDaysIso(today, i), 0);
    }
  }
  (allCalls || []).forEach(c => {
    const d = c.submitted_at ? istDate(c.submitted_at) : (c.created_date || '').slice(0, 10);
    if (!d) return;
    if (from && to) daysMap.set(d, (daysMap.get(d) || 0) + 1);
    else if (daysMap.has(d)) daysMap.set(d, daysMap.get(d) + 1);
  });
  const entries = [...daysMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
  if (!entries.length) return empty('No call activity in this period.');
  const max = Math.max(1, ...entries.map(e => e[1]));
  return `<div class="chart ${selectedDay ? 'has-active' : ''}" id="bm_day_chart">${entries.map(([d, n]) => `<div data-date="${esc(d)}" role="button" tabindex="0" aria-pressed="${selectedDay === d ? 'true' : 'false'}" class="${selectedDay === d ? 'on' : ''}" title="${fd(d)}: ${n} calls (click to filter)">${n || ''}<i style="height:${Math.round((n / max) * 70)}%"></i><small>${d.slice(8)}/${d.slice(5, 7)}</small></div>`).join('')}</div>`;
}

/* ---------- views ---------- */
const VIEWS = {
  async home() {
    $('#main').innerHTML = `
      <div id="stats" class="grid ov-grid">${renderOverviewSkeleton()}</div>
      <form class="nu card" id="newcall">
        <div class="row">
          <h2>Cancel Request</h2>
          <button type="button" class="btn sm" data-act="bulk_import">${ico('upload', 14)} Bulk Import</button>
        </div>
        <div class="frm">
          <div><label class="l">ESA Name</label><input value="${esc(me.company)}" readonly></div>
          <div><label class="l" for="tk">Ticket Number *</label><input id="tk" required maxlength="40" autocomplete="off" placeholder="e.g. B26112638193397"></div>
          <div><label class="l" for="cd">Created Date</label><input id="cd" placeholder="DD/MM/YYYY" maxlength="10"></div>
          <div><label class="l" for="cn">Customer Name</label><input id="cn" maxlength="100" autocomplete="off" placeholder="Customer Name"></div>
          <div><label class="l" for="mn">Mobile Number</label><input id="mn" type="tel" maxlength="20" autocomplete="off" placeholder="e.g. 9876543210"></div>
          <div class="full"><label class="l" for="rm">Remarks *</label><textarea id="rm" rows="3" required maxlength="500" placeholder="Enter reason for cancellation…"></textarea></div>
        </div>
        <div class="row" style="justify-content:flex-start;gap:12px;margin:16px 0 0">
          <button class="btn pri">Submit Cancel Call</button>
          <button type="button" class="btn sm" data-act="tab" data-id="mycalls">View My Calls →</button>
        </div>
      </form>`;
    const r = await call('api_calls', { f: {}, p_limit: 1, p_offset: 0 }, true);
    if (r && $('#stats')) await updateOverviewStats($('#stats'), r.counts, { role: 'esa', clickableRejected: true });
  },
  async mycalls() {
    const df = F._dayFilter || '';
    const sf = F.status || '';

    const dayBtns = [
      ['', 'All Time'],
      ['today', 'Today'],
      ['yesterday', 'Yesterday'],
      ['thismonth', 'This Month'],
    ].map(([k, label]) =>
      `<button type="button" class="seg-btn${df === k ? ' on' : ''}" data-act="esa_day" data-id="${k}">${label}</button>`
    ).join('');

    const statusBtns = ['', 'Pending', 'Approved', 'Rejected'].map(s =>
      `<button type="button" class="seg-btn${sf === s ? ' on' : ''}" data-act="esa_status" data-id="${s}">${s || 'All'}</button>`
    ).join('');

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row">
          <h2>My Cancel Calls</h2>
          <div class="acts mycalls-tools">
            <input id="search" value="${esc(F.q || '')}" placeholder="Search calls…" aria-label="Search">
            <button type="button" class="btn sm" data-act="tab" data-id="esa_export">${ico('download', 14)} Export</button>
          </div>
        </div>
        <div class="seg-bar">
          <div class="seg-group"><span class="seg-lbl">Status</span>${statusBtns}</div>
          <div class="seg-group"><span class="seg-lbl">Period</span>${dayBtns}</div>
        </div>
        <div id="list"></div>
      </div>`;
    await load();
  },
  async esa_analytics() {
    if (me.role !== 'esa') return;
    const [rep, callsRes] = await Promise.all([
      call('api_report', {}) || { trend: [] },
      call('api_calls', { f: {}, p_limit: 500, p_offset: 0 }) || { counts: { all: 0, Pending: 0, Approved: 0, Rejected: 0 }, rows: [] }
    ]);
    const c = callsRes?.counts || { all: 0, Pending: 0, Approved: 0, Rejected: 0 };
    const total = Number(c.all || 0);

    const trend = rep?.trend?.length ? rep.trend : compute7DayTrendFromRows(callsRes?.rows || []);
    const max = Math.max(1, ...trend.map(x => Number(x.n || 0)));
    const allRows = callsRes?.rows || [];
    const rejectedRows = allRows.filter(x => x.status === 'Rejected').slice(0, 8);

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row">
          <h2>Analytics</h2>
          <span class="chip">${esc(me.company)} · ${esc(me.lcode)}</span>
        </div>
        <div class="grid" style="margin-bottom:18px">
          ${statCards(c, false)}
        </div>

        <h3 style="font-size:0.92rem;margin:16px 0 10px;color:var(--mu)">Last 14 Days Submission Trend</h3>
        <div class="chart" style="margin-bottom:20px">${trend.map(x => `<div title="${fd(x.d)}: ${x.n}">${x.n || ''}<i style="height:${(x.n / max) * 70}%"></i><small>${x.d.slice(8)}/${x.d.slice(5, 7)}</small></div>`).join('')}</div>

        <h3 style="font-size:0.92rem;margin:16px 0 10px;color:var(--mu)">Status Breakdown</h3>
        <div class="perm-group" style="margin-bottom:18px">
          <div class="perm-row"><div class="perm-info"><b>Approved Calls</b><div class="perm-desc">${c.Approved} of ${total} total requests</div></div><span class="pill ok">${c.Approved}</span></div>
          <div class="perm-row"><div class="perm-info"><b>Pending Approval</b><div class="perm-desc">${c.Pending} waiting on SDE decision</div></div><span class="pill pending-req">${c.Pending}</span></div>
          <div class="perm-row"><div class="perm-info"><b>Rejected Calls</b><div class="perm-desc">${c.Rejected} rejected requests</div></div><span class="pill er">${c.Rejected}</span></div>
        </div>

        <h3 style="font-size:0.92rem;margin:16px 0 10px;color:var(--mu)">Recent Rejections to Review</h3>
        ${rejectedRows.length
        ? table(['Ticket', 'Customer', 'Mobile', 'Created Date', 'Rejection Remark'], rejectedRows.map(x => `<tr><td><b>${esc(x.ticket_no)}</b></td><td>${esc(x.customer_name || '—')}</td><td>${esc(x.mobile_no || '—')}</td><td>${fd(x.created_date)}</td><td>${esc(x.response_remark || '—')}</td></tr>`).join(''))
        : empty('No rejected calls recorded.')}
      </div>`;
  },
  async esa_export() {
    if (me.role !== 'esa') return;
    let expPage = 0, expSize = 25, expTotal = 0, expRows = [];

    $('#main').innerHTML = `
      <div class="nu card exp-preview-card">
        <div class="row">
          <div>
            <h2>Export Cancel Calls</h2>
            <p class="mu small" style="margin:4px 0 0">Filter your cancel calls below. Matching records are previewed live before downloading.</p>
          </div>
          <div class="acts">
            <span class="chip">Matching: <b id="ex_count">…</b></span>
            <button type="button" class="btn sm pri" id="ex_do_xlsx">${ico('spreadsheet', 14)} Export Excel (.xlsx)</button>
            <button type="button" class="btn sm" id="ex_do_csv">${ico('file', 14)} Export CSV</button>
          </div>
        </div>
        <div class="frm" style="margin:14px 0 12px">
          <div><label class="l" for="ex_from">From Date</label><input type="date" id="ex_from"></div>
          <div><label class="l" for="ex_to">To Date</label><input type="date" id="ex_to"></div>
          <div><label class="l" for="ex_status">Status</label><select id="ex_status">
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select></div>
          <div><label class="l" for="ex_tk">Ticket Number</label><input id="ex_tk" placeholder="Filter by Ticket #"></div>
          <div><label class="l" for="ex_cn">Customer Name</label><input id="ex_cn" placeholder="Filter by Customer"></div>
          <div><label class="l" for="ex_q">Search Remarks / Mobile / Any</label><input id="ex_q" placeholder="Search keywords…"></div>
        </div>
        <div class="acts" style="margin-bottom:14px">
          <button type="button" class="btn sm" id="ex_clear_btn">✕ Clear Filters</button>
        </div>
        <div id="ex_preview_list"></div>
      </div>`;

    const getExFilter = () => {
      const f = {};
      if ($('#ex_from')?.value) f.from = $('#ex_from').value;
      if ($('#ex_to')?.value) f.to = $('#ex_to').value;
      if ($('#ex_status')?.value) f.status = $('#ex_status').value;
      if ($('#ex_tk')?.value.trim()) f.ticket = $('#ex_tk').value.trim();
      if ($('#ex_cn')?.value.trim()) f.customer = $('#ex_cn').value.trim();
      if ($('#ex_q')?.value.trim()) f.q = $('#ex_q').value.trim();
      return f;
    };

    const loadExPage = async () => {
      const v = view;
      const r = await call('api_calls', { f: getExFilter(), p_limit: expSize, p_offset: expPage * expSize });
      if (!r || v !== view || !$('#ex_preview_list')) return;
      expTotal = r.total || 0;
      expRows = r.rows || [];
      if ($('#ex_count')) $('#ex_count').textContent = expTotal;
      if (!expRows.length) {
        $('#ex_preview_list').innerHTML = empty('No cancel calls match the selected filters.');
        return;
      }
      const nPages = Math.max(1, Math.ceil(expTotal / expSize));
      const tbl = table(
        ['S.No', 'Ticket Number', 'Customer Name', 'Mobile Number', 'Created Date', 'Remarks', 'SDE Response', 'Status'],
        expRows.map((x, i) => `<tr>
          <td class="col-nowrap">${expPage * expSize + i + 1}</td>
          <td class="col-ticket">${esc(x.ticket_no)}</td>
          <td class="col-nowrap">${esc(x.customer_name || '—')}</td>
          <td class="col-nowrap">${esc(x.mobile_no || '—')}</td>
          <td class="col-nowrap">${fd(x.created_date)}</td>
          <td class="col-remarks">${esc(x.remarks)}</td>
          <td class="col-response">${esc(x.response_remark || '—')}</td>
          <td class="col-nowrap">${badge(x)}</td>
        </tr>`).join('')
      );
      const pg = `<div class="row" style="margin:14px 0 0">
        <button type="button" class="btn sm" id="ex_prev" ${expPage ? '' : 'disabled'}>Previous</button>
        <span class="mu">Page ${expPage + 1} of ${nPages} · ${expTotal} records</span>
        <button type="button" class="btn sm" id="ex_next" ${expPage + 1 < nPages ? '' : 'disabled'}>Next</button>
      </div>`;
      $('#ex_preview_list').innerHTML = tbl + pg;
      if ($('#ex_prev')) $('#ex_prev').onclick = () => { if (expPage > 0) { expPage--; loadExPage(); } };
      if ($('#ex_next')) $('#ex_next').onclick = () => { if (expPage + 1 < nPages) { expPage++; loadExPage(); } };
    };

    const onFilter = debounce(() => { expPage = 0; loadExPage(); }, 250);
    ['ex_from', 'ex_to', 'ex_status'].forEach(id => { if ($('#' + id)) $('#' + id).onchange = () => { expPage = 0; loadExPage(); }; });
    ['ex_tk', 'ex_cn', 'ex_q'].forEach(id => { if ($('#' + id)) $('#' + id).oninput = onFilter; });
    if ($('#ex_clear_btn')) $('#ex_clear_btn').onclick = () => {
      ['ex_from', 'ex_to', 'ex_status', 'ex_tk', 'ex_cn', 'ex_q'].forEach(id => { if ($('#' + id)) $('#' + id).value = ''; });
      expPage = 0;
      loadExPage();
    };

    const runDownload = async type => {
      if (!expTotal) return toast('No records match the selected export filters', true);
      toast('Preparing export…');
      let all = [];
      const f = getExFilter();
      for (let offset = 0; ; offset += 1000) {
        const r = await call('api_calls', { f, p_limit: 1000, p_offset: offset });
        if (!r) return;
        all = all.concat(r.rows || []);
        if ((r.rows || []).length < 1000) break;
      }
      if (!all.length) return toast('No records to export', true);
      const out = all.map(formatExportRow);
      const name = 'cancel_calls_' + (me.lcode || 'export') + '_' + new Date().toISOString().slice(0, 10);
      if (type === 'xlsx') {
        if (!await ensureXLSX()) return toast('Could not load Excel library. Try CSV.', true);
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(out);
        XLSX.utils.book_append_sheet(wb, ws, 'Cancel Calls');
        XLSX.writeFile(wb, name + '.xlsx');
      } else {
        const keys = Object.keys(out[0]);
        const cell = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
        const csv = [keys.map(cell).join(','), ...out.map(r => keys.map(k => cell(r[k])).join(','))].join('\r\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
        a.download = name + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
      toast(`Export complete: ${all.length} records downloaded`);
    };
    if ($('#ex_do_xlsx')) $('#ex_do_xlsx').onclick = () => runDownload('xlsx');
    if ($('#ex_do_csv')) $('#ex_do_csv').onclick = () => runDownload('csv');

    loadExPage();
  },
  async profile() {
    const f = (id, label, value, attrs = '') => `<div><label class="l" for="${id}">${label}</label><input id="${id}" value="${esc(value)}" ${attrs}></div>`;
    $('#main').innerHTML = `<form class="nu card" id="profile"><h2>My Profile</h2><p class="mu">Your primary L-Code is locked to your account and cannot be modified here.</p><div class="frm">
      ${f('p_lcode', 'Primary L-Code', me.lcode, 'readonly disabled')}${f('p_company', 'ESA Name', me.company, 'required maxlength="100"')}
      </div><button class="btn pri">Save Changes</button></form>`;
  },
  async calls() {
    // Company-grouped card view for SDE — only companies with pending calls are shown
    if (me.role === 'sde') {
      sdeActiveCompany = '';
      sdePrevPendingByCo = new Map();
      sdeStatsReady = false;
      await VIEWS._sdeCallsGrouped();
      return;
    }
    // BM / Admin fall-through: original list view
    $('#main').innerHTML = `<div id="stats" class="grid"></div><div class="nu card"><div class="row"><h2>Cancel Calls</h2><input id="search" placeholder="Search…" aria-label="Search" style="max-width:260px"></div>
      <div class="row" id="bulk"></div><div id="list"></div></div>`;
    await load();
  },

  /* ── SDE: ensure top #sde_stats + central #sde_calls_panel shell ──────── */
  _ensureSdeCallsShell() {
    if (!$('#sde_stats') || !$('#sde_calls_panel')) {
      $('#main').innerHTML = `
        <div id="sde_stats" class="grid ov-grid" style="margin-bottom:16px">
          ${renderOverviewSkeleton()}
        </div>
        <div class="nu card sde-esa-panel" id="sde_calls_panel" style="margin-bottom:16px"></div>`;
    }
  },

  /* ── SDE: company card overview (pending-only) ─────────────────────────── */
  async _sdeCallsGrouped({ skipFly = false } = {}) {
    const v = view;
    const r = await call('api_calls', { f: { status: 'Pending' }, p_limit: 500, p_offset: 0 });
    if (!r || v !== view) return;

    const groups = new Map(); // company -> { name, count, latest, tickets }
    (r.rows || []).forEach(x => {
      const key = x.company || '—';
      if (!groups.has(key)) groups.set(key, { name: key, count: 0, latest: null, tickets: [] });
      const g = groups.get(key);
      g.count++;
      g.tickets.push(x.ticket_no);
      const ts = new Date(x.submitted_at);
      if (!g.latest || ts > g.latest) g.latest = ts;
    });

    const relTime = d => {
      if (!d) return 'Unknown';
      const diff = Math.floor((Date.now() - d) / 1000);
      if (diff < 60) return 'Just now';
      if (diff < 3600) return Math.floor(diff / 60) + ' min ago';
      if (diff < 86400) return Math.floor(diff / 3600) + ' hr ago';
      return Math.floor(diff / 86400) + ' day(s) ago';
    };

    const totalPending = r.counts?.Pending || [...groups.values()].reduce((s, g) => s + g.count, 0);
    const countsObj = { all: r.counts?.all || 0, Pending: totalPending, Approved: r.counts?.Approved || 0, Rejected: r.counts?.Rejected || 0 };

    this._ensureSdeCallsShell();
    const panel = $('#sde_calls_panel');

    // Animate out any ESA cards that dropped to 0 pending calls
    const leavingCards = [...panel.querySelectorAll('.sde-co-card[data-sde-co]')].filter(el => !groups.has(el.dataset.sdeCo));
    if (leavingCards.length) {
      leavingCards.forEach(el => el.classList.add('sde-card-leaving'));
      await new Promise(res => setTimeout(res, 340));
      if (v !== view) return;
    }

    if (!groups.size) {
      panel.innerHTML = `
        <div class="sde-esa-head sde-panel-in">
          <div><h2>Cancel Calls</h2></div>
        </div>
        ${empty('No pending calls at the moment. All calls have been processed.', 'All Caught Up!', 'done')}`;
      sdePrevPendingByCo = new Map();
      await updateOverviewStats($('#sde_stats'), countsObj, { role: 'sde', preloadedRows: [] });
      sdeStatsReady = true;
      return;
    }

    const sorted = [...groups.values()].sort((a, b) => b.latest - a.latest);
    const cards = sorted.map((g, idx) => `
      <div class="sde-co-card c-${idx % 4}" data-sde-co="${esc(g.name)}" data-act="sde_co_drilldown" data-id="${esc(g.name)}" role="button" tabindex="0">
        <div class="sde-co-body">
          <div class="sde-co-lead">
            <span class="sde-co-icon">${ico('building', 18)}</span>
            <div class="sde-co-info">
              <div class="sde-co-name">${esc(g.name)}</div>
              <div class="sde-co-meta">${ico('clock', 13)} Latest: <b>${relTime(g.latest)}</b></div>
            </div>
          </div>
          <div class="sde-pending-badge" title="${g.count} Pending">
            <span class="sde-pending-count">${g.count}</span>
            <span class="sde-pending-lbl">Pending</span>
          </div>
        </div>
        <div class="sde-co-foot">
          <span class="sde-co-tk" title="${esc(g.tickets.join(', '))}">${esc(g.tickets[0] || '')}${g.count > 1 ? ` <em>+${g.count - 1}</em>` : ''}</span>
          <span class="sde-review-btn">Review Calls <i class="arrow">→</i></span>
        </div>
      </div>`).join('');

    panel.innerHTML = `
      <div class="sde-esa-head sde-panel-in">
        <div>
          <h2>Cancel Calls</h2>
          <p class="sde-esa-sub">Review and manage cancellation requests submitted by ESA.</p>
        </div>
        <span class="sde-summary-pill">${groups.size} ESA${groups.size === 1 ? '' : 's'} · <b>${totalPending}</b> Pending</span>
      </div>
      <div class="sde-co-grid sde-panel-in">${cards}</div>`;

    // Determine newly arrived / initial pending counts per ESA to fly into Pending ESA card
    const flyTasks = [];
    if (!skipFly) {
      sorted.forEach(g => {
        const prev = sdePrevPendingByCo.get(g.name) || 0;
        const delta = g.count - prev;
        if (delta > 0) {
          flyTasks.push({ name: g.name, count: delta, labels: g.tickets.slice(0, delta) });
        }
      });
    }

    if (!sdeStatsReady) {
      const initCounts = flyTasks.length ? { ...countsObj, Pending: 0 } : countsObj;
      await updateOverviewStats($('#sde_stats'), initCounts, { role: 'sde', preloadedRows: flyTasks.length ? [] : (r.rows || []) });
      sdeStatsReady = true;
    }

    if (flyTasks.length && $('#ov_pending_card')) {
      await Promise.all(flyTasks.map(ft => {
        const cardEl = panel.querySelector(`.sde-co-card[data-sde-co="${CSS.escape(ft.name)}"]`);
        return cardEl ? flyCallsToPending(cardEl, ft.count, ft.labels) : Promise.resolve();
      }));
      if (v !== view) return;
    }

    sdePrevPendingByCo = new Map(sorted.map(g => [g.name, g.count]));
    await updateOverviewStats($('#sde_stats'), countsObj, { role: 'sde', preloadedRows: r.rows || [] });
  },

  /* ── SDE: drilldown – one company's pending calls inside #sde_calls_panel ─ */
  async _sdeCallsDrilldown(companyName, { refreshStats = false } = {}) {
    sdeActiveCompany = companyName;
    const v = view;
    this._ensureSdeCallsShell();
    const r = await call('api_calls', { f: { status: 'Pending', q: companyName }, p_limit: 100, p_offset: 0 });
    if (!r || v !== view) return;

    const compRows = (r.rows || []).filter(x => x.company === companyName);
    rows = compRows; // keep global rows for approve/reject
    const pendingRows = compRows.filter(x => x.status === 'Pending');
    picked = new Set([...picked].filter(id => pendingRows.some(x => x.id === id)));
    const allPicked = pendingRows.length > 0 && pendingRows.every(x => picked.has(x.id));

    const panel = $('#sde_calls_panel');
    if (!panel) return;

    const callCards = compRows.length
      ? compRows.map(x => `
          <div class="sde-drill-card ${picked.has(x.id) ? 'selected' : ''}" data-call-id="${x.id}">
            <div class="sde-drill-top">
              <label class="sde-pick-lbl">
                ${x.status === 'Pending' ? `<input type="checkbox" data-pick="${x.id}" ${picked.has(x.id) ? 'checked' : ''} aria-label="Select ${esc(x.ticket_no)}">` : ''}
                <span class="sde-tk">${esc(x.ticket_no)}</span>
              </label>
              <span>${badge(x)}</span>
            </div>
            <div class="sde-drill-meta">
              <div class="sde-kv-item"><span>Customer</span><b>${esc(x.customer_name || '—')}</b></div>
              <div class="sde-kv-item"><span>Mobile</span><b>${esc(x.mobile_no || '—')}</b></div>
              <div class="sde-kv-item"><span>Created Date</span><b>${fd(x.created_date)}</b></div>
              <div class="sde-kv-item"><span>Submitted</span><b>${ft(x.submitted_at)} · ${age(x)}</b></div>
              <div class="sde-kv-item full remark"><span>ESA Remarks</span><b>${esc(x.remarks)}</b></div>
              ${x.response_remark ? `<div class="sde-kv-item full"><span>Response</span><b>${esc(x.response_remark)}</b></div>` : ''}
            </div>
            ${x.status === 'Pending' ? `<div class="sde-drill-actions">${btn('approve', `${ico('check', 13)} Approve`, x.id, 'ok')} ${btn('reject', `${ico('x', 13)} Reject`, x.id, 'no')}</div>` : ''}
          </div>`)
        .join('')
      : empty('No pending calls for this ESA.', 'All Caught Up!', 'done');

    panel.innerHTML = `
      <div class="sde-drill-head sde-panel-in" style="margin-bottom:14px">
        <div class="sde-drill-head-row">
          <div class="sde-drill-title">
            <button type="button" class="btn sm" data-act="sde_co_back">← Back</button>
            <span class="sde-co-icon sm">${ico('building', 16)}</span>
            <span class="sde-drill-esa">${esc(companyName)}</span>
          </div>
          <div class="sde-drill-tools">
            ${pendingRows.length ? `<label class="sde-sel-all"><input type="checkbox" id="sde_select_all" ${allPicked ? 'checked' : ''}><span>Select All</span></label>` : ''}
            <span class="chip Pending">${compRows.length} Pending</span>
          </div>
        </div>
        <div class="row" id="bulk" style="margin-top:10px;gap:8px;flex-wrap:wrap"></div>
      </div>
      <div id="sde_drill_list" class="sde-drill-grid sde-panel-in">${callCards}</div>`;
    drawBulk();

    if (refreshStats && $('#sde_stats')) {
      const allPending = await call('api_calls', { f: { status: 'Pending' }, p_limit: 500, p_offset: 0 }, true);
      if (allPending && v === view && $('#sde_stats')) {
        const pRows = allPending.rows || [];
        const totalPending = allPending.counts?.Pending ?? pRows.length;
        const m = new Map();
        pRows.forEach(x => { const k = x.company || '—'; m.set(k, (m.get(k) || 0) + 1); });
        sdePrevPendingByCo = m;
        await updateOverviewStats($('#sde_stats'), { all: allPending.counts?.all || 0, Pending: totalPending, Approved: allPending.counts?.Approved || 0, Rejected: allPending.counts?.Rejected || 0 }, { role: 'sde', preloadedRows: pRows });
      }
    }
  },
  async records() {
    if (me.role === 'bm' && !hasPerm('calls.view')) {
      $('#main').innerHTML = permissionDeniedCard('calls.view');
      return;
    }
    const canReport = me.role !== 'bm' || hasPerm('reports.view');
    const canExport = me.role !== 'bm' || hasPerm('calls.export');
    $('#main').innerHTML = (canReport ? `<div id="stats" class="grid ov-grid">${renderOverviewSkeleton()}</div><div class="nu card"><h2>Last 14 days (submitted)</h2><div id="trend" class="chart"></div></div>` : '')
      + filterCard()
      + `<div class="nu card records-card"><div class="row"><h2>Cancel Call Records</h2><div class="acts">${btn('export', canExport ? `${ico('file', 14)} Export CSV` : `${ico('lock', 13)} Export CSV`, 'csv', canExport ? 'csv-btn' : '')} ${btn('export', canExport ? `${ico('spreadsheet', 14)} Export Excel` : `${ico('lock', 13)} Export Excel`, 'xlsx', canExport ? 'pri' : '')}</div></div><div id="list"></div></div>`;
    await Promise.all(canReport ? [load(), drawTrend()] : [load()]);
  },
  async dir() {
    if (me.role !== 'admin' && me.role !== 'bm') {
      $('#main').innerHTML = `<div class="nu card"><h2>ESA Names and L-Codes</h2>${table(['ESA Name', 'L-Codes', 'Count'], O.companies.map(c => {
        const l = O.lcodes.filter(x => x.company_id === c.id);
        return `<tr><td>${esc(c.name)}</td><td>${l.map(x => esc(x.lcode + (x.active ? '' : ' (inactive)'))).join('<br>') || '—'}</td><td>${l.length}</td></tr>`;
      }).join(''))}</div>`;
      return;
    }

    const allowedDirTabs = me.role === 'admin' ? ['companies_lcodes', 'mapping', 'bulk_import'] : ['companies_lcodes', 'mapping'];
    if (!allowedDirTabs.includes(dirTab)) dirTab = 'companies_lcodes';

    const subTabs = [
      ['companies_lcodes', `${ico('building', 15)} ESA & L-Codes (${O.companies.length})`],
      ['mapping', `${ico('link', 15)} L-Code Mapping`],
      ...(me.role === 'admin' ? [['bulk_import', `${ico('upload', 15)} Bulk Import`]] : [])
    ];

    let contentHtml = '';
    if (dirTab === 'companies_lcodes') {
      contentHtml = (me.role === 'bm' && !hasPerm('companies.view'))
        ? permissionDeniedCard('companies.view')
        : renderCompaniesLcodes();
    } else if (dirTab === 'mapping') {
      contentHtml = (me.role === 'bm' && !hasPerm('companies.assign'))
        ? permissionDeniedCard('companies.assign')
        : renderMapping();
    } else if (dirTab === 'bulk_import' && me.role === 'admin') {
      contentHtml = renderDirBulkImport();
    }

    $('#main').innerHTML = `
      <div class="tabs" style="margin-bottom:18px">
        ${subTabs.map(([k, label]) => `<button type="button" class="btn ${dirTab === k ? 'on' : ''}" data-act="dir_tab" data-id="${k}">${label}</button>`).join('')}
      </div>
      <div id="dir_view">${contentHtml}</div>
    `;

    if (dirTab === 'companies_lcodes') {
      if ($('#adm_co_q')) $('#adm_co_q').oninput = e => { adminCoQ = e.target.value.trim(); VIEWS.dir(); };
    } else if (dirTab === 'mapping') {
      if ($('#adm_map_q')) $('#adm_map_q').oninput = e => { adminMapQ = e.target.value.trim(); VIEWS.dir(); };
    } else if (dirTab === 'bulk_import' && me.role === 'admin') {
      bindDirBulkImportEvents();
    }
  },
  async ranking() {
    if (me.role === 'esa') return;
    if (me.role === 'bm' && !hasPerm('reports.view')) {
      $('#main').innerHTML = permissionDeniedCard('reports.view');
      return;
    }

    const today = istDate();
    let from = '', to = '', dateLabel = 'All Time', prevFrom = '', prevTo = '';
    if (rankPeriod === 'all') {
      from = '';
      to = '';
      dateLabel = 'All Time';
    } else if (rankPeriod === 'today') {
      from = to = today;
      prevFrom = prevTo = addDaysIso(today, -1);
      dateLabel = `Today (${fd(today)})`;
    } else if (rankPeriod === '7d') {
      from = addDaysIso(today, -6);
      to = today;
      prevTo = addDaysIso(from, -1);
      prevFrom = addDaysIso(from, -7);
      dateLabel = `Last 7 Days (${fd(from)} – ${fd(today)})`;
    } else if (rankPeriod === '30d') {
      from = addDaysIso(today, -29);
      to = today;
      prevTo = addDaysIso(from, -1);
      prevFrom = addDaysIso(from, -30);
      dateLabel = `Last 30 Days (${fd(from)} – ${fd(today)})`;
    } else if (rankPeriod === 'thismonth') {
      from = today.slice(0, 8) + '01';
      to = today;
      const [yr, mo, dy] = today.split('-').map(Number);
      const pYr = mo === 1 ? yr - 1 : yr;
      const pMo = mo === 1 ? 12 : mo - 1;
      const pLastDay = new Date(Date.UTC(pYr, pMo, 0)).getUTCDate();
      const pad = n => String(n).padStart(2, '0');
      prevFrom = `${pYr}-${pad(pMo)}-01`;
      prevTo = `${pYr}-${pad(pMo)}-${pad(Math.min(dy, pLastDay))}`;
      dateLabel = `This Month (${fd(from)} – ${fd(today)})`;
    } else {
      from = rankFrom || today.slice(0, 8) + '01';
      to = rankTo || today;
      if (istDayMs(to) >= istDayMs(from)) {
        const span = Math.round((istDayMs(to) - istDayMs(from)) / 864e5);
        prevTo = addDaysIso(from, -1);
        prevFrom = addDaysIso(prevTo, -span);
      }
      dateLabel = `Custom (${fd(from)} – ${fd(to)})`;
    }

    const repFilter = from && to ? { sub_from: from, sub_to: to } : {};
    const [repRes, prevRes] = await Promise.all([
      call('api_report', { f: repFilter }),
      prevFrom && prevTo ? call('api_report', { f: { sub_from: prevFrom, sub_to: prevTo } }, true) : Promise.resolve(null)
    ]);
    const rep = repRes || { groups: [] };
    const prevMap = new Map();
    (prevRes?.groups || []).forEach(g => {
      const name = String(g.company || '—').trim();
      const key = String(g.company_id || name.toLowerCase());
      prevMap.set(key, (prevMap.get(key) || 0) + Number(g.total || 0));
    });

    const map = new Map();
    (rep.groups || []).forEach(g => {
      const name = String(g.company || '—').trim();
      const key = String(g.company_id || name.toLowerCase());
      if (!map.has(key)) map.set(key, { key, name, total: 0, Pending: 0, Approved: 0, Rejected: 0 });
      const m = map.get(key);
      m.total += Number(g.total || 0);
      m.Pending += Number(g.Pending || 0);
      m.Approved += Number(g.Approved || 0);
      m.Rejected += Number(g.Rejected || 0);
    });

    const ranked = [...map.values()]
      .filter(x => x.total > 0)
      .sort((a, b) => b.total - a.total || b.Approved - a.Approved || a.name.localeCompare(b.name));

    const grandTotal = ranked.reduce((s, x) => s + x.total, 0);
    const maxCalls = ranked[0]?.total || 1;
    ranked.forEach((x, idx) => {
      x.rank = idx + 1;
      x.prevTotal = prevMap.get(x.key) || 0;
      if (rankPeriod === 'all') {
        x.trendDir = 'flat';
        x.trendLabel = '';
      } else if (x.prevTotal === 0) {
        x.trendDir = 'up';
        x.trendLabel = 'New';
      } else {
        const diff = x.total - x.prevTotal;
        if (diff > 0) {
          x.trendDir = 'up';
          x.trendLabel = `↑ +${diff}`;
        } else if (diff < 0) {
          x.trendDir = 'down';
          x.trendLabel = `↓ ${diff}`;
        } else {
          x.trendDir = 'flat';
          x.trendLabel = '0';
        }
      }
    });

    const periodBtns = [
      ['all', 'All Time'],
      ['today', 'Today'],
      ['7d', 'Last 7 Days'],
      ['30d', 'Last 30 Days'],
      ['thismonth', 'This Month'],
      ['custom', 'Custom']
    ].map(([k, lbl]) => `<button type="button" class="seg-btn${rankPeriod === k ? ' on' : ''}" data-rank-period="${k}">${lbl}</button>`).join('');

    const top3Html = ranked.slice(0, 3).map(x => `
      <div class="rank-podium r${x.rank}">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <span class="rank-num r${x.rank}">${x.rank}</span>
          <div style="min-width:0">
            <div style="font-weight:700;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.name)}</div>
            <div class="mu small">${x.Approved} Approved · ${x.Pending} Pending · ${x.Rejected} Rejected</div>
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-weight:800;font-size:1.15rem">${x.total}</div>
        </div>
      </div>`).join('');

    const barColor = rank => rank === 1 ? '#f59e0b' : rank === 2 ? '#3b82f6' : rank === 3 ? '#f97316' : '#64748b';
    const rowsHtml = ranked.map(x => {
      const barW = Math.max(8, Math.round((x.total / maxCalls) * 100));
      const badgeCls = x.rank <= 3 ? `r${x.rank}` : '';
      return `<tr>
        <td><span class="rank-num ${badgeCls}">${x.rank}</span></td>
        <td><b>${esc(x.name)}</b></td>
        <td><b>${x.total}</b></td>
        <td>${x.Approved}</td>
        <td>
          <div class="rank-bar-wrap" title="${rankPeriod === 'all' ? `${x.total} of ${grandTotal} total requests` : `Current: ${x.total} · Previous period: ${x.prevTotal}`}">
            <div class="rank-bar-bg"><div class="rank-bar-fill" style="width:${barW}%;background:${barColor(x.rank)}"></div></div>
            ${x.trendLabel ? `<span class="rank-trend ${x.trendDir}">${esc(x.trendLabel)}</span>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row">
          <div>
            <h2>${ico('trophy', 18)} ESA-wise Cancellation Ranking</h2>
            <p class="mu small" style="margin:4px 0 0">${esc(dateLabel)} · <b>${grandTotal}</b> total cancellation requests across <b>${ranked.length}</b> companies</p>
          </div>
          <button type="button" class="btn pri" id="btn_open_share_rank" ${ranked.length ? '' : 'disabled'}>${ico('megaphone', 14)} Share Report</button>
        </div>

        <div class="seg-bar" style="margin-top:14px">
          <div class="seg-group"><span class="seg-lbl">Period</span>${periodBtns}</div>
          ${rankPeriod === 'custom' ? `
            <div class="acts">
              <input type="date" id="rk_from" value="${esc(from)}" style="max-width:155px">
              <input type="date" id="rk_to" value="${esc(to)}" style="max-width:155px">
              <button type="button" class="btn sm pri" id="rk_apply">Apply</button>
            </div>` : ''}
        </div>

        ${ranked.length ? `<div class="rank-top3">${top3Html}</div>` : ''}
        ${ranked.length
        ? table(['Rank', 'ESA / Service Centre', 'Submitted Cancel Calls', 'Approved Cancellations', 'Trend'], rowsHtml)
        : empty('No cancellation calls found for the selected period.')}
      </div>`;

    document.querySelectorAll('[data-rank-period]').forEach(b => {
      b.onclick = () => { rankPeriod = b.dataset.rankPeriod; VIEWS.ranking(); };
    });
    if ($('#rk_apply')) {
      $('#rk_apply').onclick = () => {
        rankFrom = $('#rk_from')?.value || '';
        rankTo = $('#rk_to')?.value || '';
        VIEWS.ranking();
      };
    }
    if ($('#btn_open_share_rank')) {
      $('#btn_open_share_rank').onclick = () => openRankingShareModal(ranked, dateLabel, grandTotal);
    }
  },
  async sde_analytics() {
    if (me.role !== 'sde') return;
    const v = view;
    const report = await call('api_report', {}) || { groups: [], trend: [] };
    const myCallsRep = await call('api_calls', { p_limit: 1, p_offset: 0 }) || { counts: { all: 0, Pending: 0, Approved: 0, Rejected: 0 }, total: 0 };
    if (v !== view) return;
    const c = myCallsRep.counts || { all: 0, Pending: 0, Approved: 0, Rejected: 0 };
    let selectedDay = null;
    let reqSeq = 0;

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row">
          <h2>Analytics</h2>
          <span class="mu small">Aggregated for all your selected ESA</span>
        </div>
        <div class="grid" id="sde_stats" style="margin-bottom:18px">
          ${statCards(c, false)}
        </div>

        <div class="row" style="margin:18px 0 10px">
          <h3 style="font-size:0.95rem;margin:0;color:var(--mu)">Last 14 Days Activity Trend</h3>
          <button type="button" id="sde_trend_filter" class="chip" style="display:none;cursor:pointer;border:1px solid var(--bd)" title="Click to clear date filter"></button>
        </div>
        <div id="sde_trend" class="chart" style="margin-bottom:20px"></div>

        <h3 style="font-size:0.95rem;margin:18px 0 10px;color:var(--mu)">Breakdown by ESA & L-Code</h3>
        <div id="sde_breakdown" class="tw"></div>
      </div>
    `;

    const drawStats = countsObj => {
      if ($('#sde_stats')) $('#sde_stats').innerHTML = statCards(countsObj || { all: 0, Pending: 0, Approved: 0, Rejected: 0 }, false);
    };

    const drawBreakdown = groupsList => {
      if (!$('#sde_breakdown')) return;
      if (!groupsList?.length) {
        $('#sde_breakdown').innerHTML = empty(selectedDay ? `No calls found for ${fd(selectedDay)}.` : 'No calls found for selected ESA.');
        return;
      }
      const mergedMap = new Map();
      groupsList.forEach(g => {
        const company = String(g.company || '—').trim();
        const lcode = String(g.lcode || '—').trim();
        const key = `${company.toLowerCase()}||${lcode.toLowerCase()}`;
        if (!mergedMap.has(key)) {
          mergedMap.set(key, { company, lcode, total: 0, Pending: 0, Approved: 0, Rejected: 0 });
        }
        const m = mergedMap.get(key);
        m.total += Number(g.total) || 0;
        m.Pending += Number(g.Pending) || 0;
        m.Approved += Number(g.Approved) || 0;
        m.Rejected += Number(g.Rejected) || 0;
      });
      const mergedGroups = [...mergedMap.values()];
      $('#sde_breakdown').innerHTML = table(
        ['ESA Name', 'L-Code', 'Total Calls', 'Pending', 'Approved', 'Rejected'],
        mergedGroups.map(g => `<tr>
            <td><b>${esc(g.company)}</b></td>
            <td>${esc(g.lcode)}</td>
            <td><b>${g.total}</b></td>
            <td><span class="bd Pending">${g.Pending}</span></td>
            <td><span class="bd Approved">${g.Approved}</span></td>
            <td><span class="bd Rejected">${g.Rejected}</span></td>
          </tr>`).join('')
      );
    };

    const updateTrendUI = () => {
      const chart = $('#sde_trend');
      if (chart) {
        chart.classList.toggle('has-active', !!selectedDay);
        chart.querySelectorAll('[data-date]').forEach(el => {
          const on = el.dataset.date === selectedDay;
          el.classList.toggle('on', on);
          el.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      const chip = $('#sde_trend_filter');
      if (chip) {
        if (selectedDay) {
          chip.style.display = 'inline-flex';
          chip.textContent = `${fd(selectedDay)} ✕`;
        } else {
          chip.style.display = 'none';
          chip.textContent = '';
        }
      }
    };

    const applyTrendFilter = async dateStr => {
      selectedDay = selectedDay === dateStr ? null : dateStr;
      updateTrendUI();
      if (!selectedDay) {
        reqSeq++;
        drawStats(c);
        drawBreakdown(report.groups || []);
        return;
      }
      const mySeq = ++reqSeq;
      if ($('#sde_breakdown')) $('#sde_breakdown').innerHTML = `<p class="mu" style="padding:12px 0">Loading ${fd(selectedDay)}…</p>`;
      const f = { sub_from: selectedDay, sub_to: selectedDay };
      const [dayRep, dayCalls] = await Promise.all([
        call('api_report', { f }, true),
        call('api_calls', { f, p_limit: 1, p_offset: 0 }, true)
      ]);
      if (mySeq !== reqSeq || v !== view || !$('#sde_breakdown')) return;
      drawStats(dayCalls?.counts || { all: 0, Pending: 0, Approved: 0, Rejected: 0 });
      drawBreakdown(dayRep?.groups || []);
    };

    if ($('#sde_trend') && report.trend?.length) {
      const max = Math.max(1, ...report.trend.map(x => x.n));
      $('#sde_trend').innerHTML = report.trend.map(x => `<div data-date="${esc(x.d)}" role="button" tabindex="0" aria-pressed="false" title="${fd(x.d)}: ${x.n} (click to filter)">${x.n || ''}<i style="height:${x.n / max * 70}%"></i><small>${x.d.slice(8)}/${x.d.slice(5, 7)}</small></div>`).join('');
      $('#sde_trend').onclick = e => {
        const bar = e.target.closest('[data-date]');
        if (bar) applyTrendFilter(bar.dataset.date);
      };
      $('#sde_trend').onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          const bar = e.target.closest('[data-date]');
          if (bar) { e.preventDefault(); applyTrendFilter(bar.dataset.date); }
        }
      };
    } else if ($('#sde_trend')) {
      $('#sde_trend').innerHTML = empty('No activity recorded in the last 14 days.');
    }

    $('#sde_trend_filter')?.addEventListener('click', () => {
      if (selectedDay) applyTrendFilter(selectedDay);
    });

    drawBreakdown(report.groups || []);
  },
  async sde_export() {
    if (me.role !== 'sde') return;
    const mineIds = new Set(O.mine || []);
    const myCompanies = (O.companies || []).filter(c => mineIds.has(c.id));

    let sdeExpPage = 0, sdeExpSize = 25, sdeExpTotal = 0, sdeExpRows = [];

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row" style="margin-bottom:14px">
          <h2>Export Cancel Calls</h2>
          <span class="mu small sde-exp-count">Matching Records: <b id="sde_exp_count">Loading…</b></span>
        </div>
        <div class="frm" style="margin-bottom:0">
          <div><label class="l" for="sx_from">From Date</label><input type="date" id="sx_from"></div>
          <div><label class="l" for="sx_to">To Date</label><input type="date" id="sx_to"></div>
          <div><label class="l" for="sx_status">Status</label><select id="sx_status">
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select></div>
          <div><label class="l" for="sx_co">ESA</label><select id="sx_co">
            <option value="">All My ESA</option>
            ${myCompanies.map(co => `<option value="${co.id}">${esc(co.name)}</option>`).join('')}
          </select></div>
          <div><label class="l" for="sx_q">Search Ticket / Mobile / Remarks / Customer</label><input id="sx_q" placeholder="Keywords or Ticket #"></div>
          <div><label class="l" for="sx_pgsize">Records Per Page</label><select id="sx_pgsize">
            <option value="25">25</option><option value="50">50</option><option value="100">100</option>
          </select></div>
          <div class="sde-exp-inline-acts">
            <button type="button" class="btn sm pri" id="sx_export_btn">${ico('download', 14)} Export</button>
            <button type="button" class="btn sm" id="sx_clear_btn">✕ Clear Filters</button>
          </div>
        </div>
      </div>
      <div class="nu card exp-preview-card" id="sde_exp_preview_card">
        <div class="row exp-preview-head">
          <h3 style="margin:0;font-size:0.98rem">Preview</h3>
          <span class="chip" id="sde_exp_pager_label"></span>
        </div>
        <div id="sde_exp_preview"></div>
        <div class="exp-pager" id="sde_exp_pager"></div>
      </div>`;

    const getSxFilter = () => ({
      from: $('#sx_from')?.value || '',
      to: $('#sx_to')?.value || '',
      status: $('#sx_status')?.value || '',
      company: $('#sx_co')?.value || '',
      q: $('#sx_q')?.value.trim() || ''
    });

    const renderPreview = () => {
      const preview = $('#sde_exp_preview');
      if (!preview) return;
      if (!sdeExpRows.length) {
        preview.innerHTML = `<p class="mu" style="padding:16px 0">No records found matching the selected filters.</p>`;
        if ($('#sde_exp_pager')) $('#sde_exp_pager').innerHTML = '';
        if ($('#sde_exp_pager_label')) $('#sde_exp_pager_label').textContent = '';
        return;
      }
      const heads = ['S.No', 'Ticket Number', 'ESA Name', 'Customer Name', 'Mobile Number', 'Created Date', 'Submitted Date', 'Remarks', 'SDE Response', 'Status'];
      const offset = sdeExpPage * sdeExpSize;
      const bodyHtml = sdeExpRows.map((x, i) => `<tr>
        <td class="col-nowrap">${offset + i + 1}</td>
        <td class="col-ticket">${esc(x.ticket_no)}</td>
        <td class="col-wrap">${esc(x.company)}${x.account_deleted ? ' <em class="mu">(Deleted)</em>' : ''}</td>
        <td class="col-wrap">${esc(x.customer_name || '—')}</td>
        <td class="col-nowrap">${esc(x.mobile_no || '—')}</td>
        <td class="col-nowrap">${fd(x.created_date)}</td>
        <td class="col-nowrap">${ft(x.submitted_at)}</td>
        <td class="col-remarks" data-tip="${esc(x.remarks)}">${esc(x.remarks)}</td>
        <td class="col-response" title="${esc(x.response_remark || '')}">${esc(x.response_remark || '—')}</td>
        <td class="col-nowrap">${badge(x)}</td>
      </tr>`).join('');
      preview.innerHTML = table(heads, bodyHtml);
      const totalPages = Math.max(1, Math.ceil(sdeExpTotal / sdeExpSize));
      if ($('#sde_exp_pager_label')) $('#sde_exp_pager_label').textContent =
        `Page ${sdeExpPage + 1} of ${totalPages} · ${sdeExpTotal} records`;
      if ($('#sde_exp_pager')) $('#sde_exp_pager').innerHTML = `
        <button class="btn sm" id="sx_prev" ${sdeExpPage > 0 ? '' : 'disabled'}>Previous</button>
        <button class="btn sm" id="sx_next" ${sdeExpPage + 1 < totalPages ? '' : 'disabled'}>Next</button>`;
      $('#sx_prev')?.addEventListener('click', () => { if (sdeExpPage > 0) { sdeExpPage--; loadSxPage(); } });
      $('#sx_next')?.addEventListener('click', () => { if (sdeExpPage + 1 < totalPages) { sdeExpPage++; loadSxPage(); } });
    };

    const loadSxPage = async () => {
      const preview = $('#sde_exp_preview');
      if (preview) preview.innerHTML = `<p class="mu" style="padding:12px 0">Loading…</p>`;
      const f = getSxFilter();
      const r = await call('api_calls', { f, p_limit: sdeExpSize, p_offset: sdeExpPage * sdeExpSize }, true);
      if (!$('#sde_exp_count')) return;
      sdeExpTotal = r?.total ?? 0;
      sdeExpRows = r?.rows ?? [];
      if ($('#sde_exp_count')) $('#sde_exp_count').textContent = sdeExpTotal + ' records';
      renderPreview();
    };

    const resetAndLoad = () => { sdeExpPage = 0; loadSxPage(); };

    ['sx_from', 'sx_to', 'sx_status', 'sx_co', 'sx_q'].forEach(id => {
      const el = $('#' + id);
      if (el) {
        el.oninput = debounce(resetAndLoad, 350);
        el.onchange = resetAndLoad;
      }
    });

    $('#sx_pgsize')?.addEventListener('change', e => {
      sdeExpSize = +e.target.value; sdeExpPage = 0; loadSxPage();
    });

    $('#sx_clear_btn')?.addEventListener('click', () => {
      ['sx_from', 'sx_to', 'sx_q'].forEach(id => { if ($('#' + id)) $('#' + id).value = ''; });
      ['sx_status', 'sx_co'].forEach(id => { if ($('#' + id)) $('#' + id).value = ''; });
      resetAndLoad();
    });

    $('#sx_export_btn')?.addEventListener('click', () => {
      const overlay = document.createElement('div');
      overlay.className = 'ov';
      overlay.innerHTML = `<div class="nu card md" role="dialog" aria-modal="true" style="max-width:320px;text-align:center">
        <h2 style="margin-bottom:8px">Export Format</h2>
        <p class="mu small" style="margin-bottom:20px">Download <b>${sdeExpTotal}</b> matching records.</p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
          <button class="btn pri" id="sx_do_xlsx">${ico('spreadsheet', 15)} Excel (.xlsx)</button>
          <button class="btn" id="sx_do_csv">${ico('file', 15)} CSV (.csv)</button>
          <button class="btn" id="sx_do_cancel">Cancel</button>
        </div>
      </div>`;
      document.body.append(overlay);
      overlay.querySelector('#sx_do_xlsx').onclick = () => { overlay.remove(); doSdeExport('xlsx'); };
      overlay.querySelector('#sx_do_csv').onclick = () => { overlay.remove(); doSdeExport('csv'); };
      overlay.querySelector('#sx_do_cancel').onclick = () => overlay.remove();
      overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    });

    loadSxPage();
  },
  async sde_companies() {
    if (me.role !== 'sde') return;
    const mineIds = new Set(O.mine || []);
    const myCompanies = (O.companies || []).filter(c => mineIds.has(c.id));
    const allLcodes = O.lcodes || [];

    const lcodesByCompany = new Map();
    allLcodes.forEach(l => {
      if (!lcodesByCompany.has(l.company_id)) lcodesByCompany.set(l.company_id, []);
      lcodesByCompany.get(l.company_id).push(l);
    });

    const sdesByCompany = new Map();
    (O.staff || []).filter(s => s.role === 'sde').forEach(s => {
      const label = s.name || s.user_id;
      (s.companies || []).forEach(cid => {
        if (!sdesByCompany.has(cid)) sdesByCompany.set(cid, []);
        if (label && !sdesByCompany.get(cid).includes(label)) sdesByCompany.get(cid).push(label);
      });
    });

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="row">
          <h2>My Selected ESA & Assigned L-Codes</h2>
          <div class="acts">
            <span class="chip">${myCompanies.length} of ${O.companies.length} ESA Selected</span>
            <button type="button" class="btn sm pri" data-act="open_select_companies">${ico('settings', 14)} Select / Modify ESA</button>
          </div>
        </div>
        <p class="mu small" style="margin-top:-6px">ESA you monitor and handle cancel calls for. Click "Select / Modify ESA" to change your selection.</p>
        <div class="row" style="margin:16px 0 14px 0">
          <input id="sde_co_q" placeholder="Filter selected ESA or L-Codes…" style="max-width:320px">
        </div>
        <div id="sde_companies_list"></div>
      </div>
    `;

    const drawCompanyCards = () => {
      const q = ($('#sde_co_q')?.value || '').toLowerCase().trim();
      const filtered = myCompanies.filter(co => {
        if (!q) return true;
        if (co.name.toLowerCase().includes(q)) return true;
        const lcs = lcodesByCompany.get(co.id) || [];
        return lcs.some(l => l.lcode.toLowerCase().includes(q));
      });

      if (!filtered.length) {
        $('#sde_companies_list').innerHTML = myCompanies.length
          ? empty('No matching ESA or L-Codes found.')
          : empty('You have not selected any ESA yet. Click "Select / Modify ESA" to choose ESA.');
        return;
      }

      const rowsHtml = filtered.map(co => {
        const lcs = lcodesByCompany.get(co.id) || [];
        const lcsList = lcs.length
          ? lcs.map(l => `<span class="chip" style="margin:2px 4px 2px 0;display:inline-block"><b>${esc(l.lcode)}</b>${l.active ? '' : ' <em class="mu">(inactive)</em>'}</span>`).join(' ')
          : '<span class="mu">No L-Codes registered yet</span>';

        const sdeNames = [...(sdesByCompany.get(co.id) || [])];
        const myLabel = me.name || me.user_id;
        if (!sdeNames.length && myLabel) sdeNames.push(myLabel);
        const sdeCount = sdeNames.length;

        return `<tr>
          <td style="vertical-align:top"><b>${esc(co.name)}</b></td>
          <td style="vertical-align:top">${lcsList}</td>
          <td style="vertical-align:top"><span class="chip" title="${esc(sdeNames.join(', '))}">${ico('users', 13)} <b>${sdeCount}</b> ${sdeCount === 1 ? 'SDE' : 'SDEs'}</span></td>
        </tr>`;
      }).join('');

      $('#sde_companies_list').innerHTML = table(['ESA Name', 'Associated L-Codes', 'SDEs Selected'], rowsHtml);
    };
    drawCompanyCards();

    if ($('#sde_co_q')) $('#sde_co_q').oninput = drawCompanyCards;
  },
  async sde_profile() {
    if (me.role !== 'sde') return;
    const mineIds = new Set(O.mine || []);
    const myCompanies = (O.companies || []).filter(c => mineIds.has(c.id));

    $('#main').innerHTML = `
      <div class="nu card" style="max-width:600px;margin-bottom:20px">
        <div class="row">
          <h2>SDE Profile</h2>
          <span class="chip">Role: Service Delivery Executive</span>
        </div>
        <form id="sde_profile_form" class="frm" style="align-items:flex-end">
          <div><label class="l" for="sde_uid">SDE ID</label><input id="sde_uid" value="${esc(me.user_id || me.name)}" readonly></div>
          <div><label class="l" for="sde_name">Full Name</label><input id="sde_name" value="${esc(me.full_name || (me.name !== me.user_id ? me.name : ''))}" placeholder="Enter your full name" maxlength="60"></div>
          <div><label class="l">Selected ESA</label><input value="${myCompanies.length} ESA selected" readonly></div>
          <div><button class="btn pri" style="margin-bottom:0">Save Name</button></div>
        </form>
      </div>

      <form class="nu card" id="pwform" style="max-width:600px">
        <div class="row">
          <h2>Change Password</h2>
          <span class="chip">Security</span>
        </div>
        <p class="mu small" style="margin-bottom:14px">Enter your current password OR the Registration Secret Key to set a new password.</p>
        <div style="margin-bottom:14px">
          <label class="l" for="old">Current password or Secret Key</label>
          <input id="old" type="password" required autocomplete="current-password" placeholder="Enter current password or Secret Key">
        </div>
        <div style="margin-bottom:14px">
          <label class="l" for="new">New password (6+ characters)</label>
          <input id="new" type="password" required autocomplete="new-password" placeholder="At least 6 characters">
        </div>
        <div style="margin-bottom:18px">
          <label class="l" for="new2">Confirm new password</label>
          <input id="new2" type="password" required autocomplete="new-password" placeholder="Re-enter new password">
        </div>
        <button class="btn pri">Update Password</button>
      </form>
    `;
  },
  async companies() {
    $('#main').innerHTML = `<div class="nu card"><div class="row"><h2>Select ESA</h2><span class="chip" id="cnt"></span></div><input id="cq" placeholder="Search ESA…" aria-label="Search ESA"><div id="list"></div></div>`;
    drawCompanies();
    if ($('#cq')) $('#cq').oninput = drawCompanies;
  },
  async password() {
    if (me.role === 'sde') {
      await VIEWS.sde_profile();
      return;
    }
    $('#main').innerHTML = `<form class="nu card" id="pwform" style="max-width:480px"><h2>Change Password</h2>
      <p class="mu small" style="margin-bottom:14px">Enter your current password OR the Secret Key.</p>
      ${[['old', 'Current password or Secret Key', 'current-password'], ['new', 'New password (6+ characters)', 'new-password'], ['new2', 'Confirm new password', 'new-password']].map(([i, l, a]) => `<label class="l" for="${i}">${l}</label><input id="${i}" type="password" required autocomplete="${a}" style="margin-bottom:14px">`).join('')}
      <button class="btn pri">Update Password</button></form>`;
  },
  async manage() {
    if (me.role !== 'admin' && me.role !== 'bm') return;
    const allowedTabs = me.role === 'admin'
      ? ['staff', 'announce', 'bm_access', 'bm_requests', 'system']
      : ['staff', 'announce'];
    if (!allowedTabs.includes(adminTab)) adminTab = 'staff';

    if (me.role === 'admin' && (adminTab === 'bm_access' || adminTab === 'bm_requests')) {
      bmPermsData = await call('api_bm_permissions_get') || bmPermsData;
      if (bmPermsData?.permissions) O.bm_perms = bmPermsData.permissions;
      if (bmPermsData?.requests) {
        O.pending_perm_requests = bmPermsData.requests.filter(r => r.status === 'Pending').length;
      }
    }

    const pendingReqCount = Number(O.pending_perm_requests || 0);
    const subTabs = [
      ['staff', `${ico('users', 15)} Staff Accounts (${O.staff.length})`],
      ['announce', `${ico('megaphone', 15)} Broadcast`],
      ...(me.role === 'admin' ? [
        ['bm_access', `${ico('shield', 15)} BM Access Management`],
        ['bm_requests', `${ico('key', 15)} BM Permission Requests${pendingReqCount ? `<span class="tab-badge">${pendingReqCount}</span>` : ''}`],
        ['system', `${ico('settings', 15)} Storage & System`]
      ] : [])
    ];

    let contentHtml = '';

    if (adminTab === 'staff') {
      if (me.role === 'bm' && !hasPerm('users.view')) {
        contentHtml = permissionDeniedCard('users.view');
      } else {
        const q = adminStaffQ.toLowerCase();
        const filteredStaff = (O.staff || []).filter(s => {
          if (adminStaffRole && s.role !== adminStaffRole) return false;
          if (adminStaffStatus === 'active' && !s.active) return false;
          if (adminStaffStatus === 'inactive' && s.active) return false;
          if (q && !((s.name || '').toLowerCase().includes(q) || s.user_id.toLowerCase().includes(q))) return false;
          return true;
        });
        const canSeeSecret = me.role === 'admin' || hasPerm('settings.secret_key');

        contentHtml = `
        <div class="nu card">
          <div class="row">
            <h2>Staff Accounts (SDE, BM, Super Admin)</h2>
            <div class="acts">
              <span class="chip">${filteredStaff.length} of ${O.staff.length} Accounts</span>
              <button type="button" class="btn sm pri" data-act="open_add_staff">+ Create Staff Account</button>
            </div>
          </div>
          ${canSeeSecret ? `<div class="row" style="margin:12px 0 14px 0;background:var(--card-bg,#f4f7fb);padding:10px 14px;border-radius:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div>
              <b>${ico('key', 14)} Registration Secret Key:</b> <code style="font-size:0.95rem;background:rgba(0,0,0,0.06);padding:2px 8px;border-radius:6px;font-weight:700">${esc(O.staff_secret || 'BLUESTAR2026')}</code>
              <span class="mu small" style="margin-left:8px">(Share this with new SDE/BM users to register)</span>
            </div>
            <button type="button" class="btn sm" data-act="edit_staff_secret">${ico('edit', 14)} Change Secret Key</button>
          </div>` : ''}
          <div class="row" style="margin-bottom:14px;gap:10px">
            <input id="adm_st_q" value="${esc(adminStaffQ)}" placeholder="Search by name or ID…" style="max-width:260px">
            <select id="adm_st_role" style="max-width:180px">
              <option value="">All Roles</option>
              <option value="sde" ${adminStaffRole === 'sde' ? 'selected' : ''}>SDE Only</option>
              <option value="bm" ${adminStaffRole === 'bm' ? 'selected' : ''}>BM Only</option>
              <option value="admin" ${adminStaffRole === 'admin' ? 'selected' : ''}>Super Admin Only</option>
            </select>
            <select id="adm_st_status" style="max-width:200px">
              <option value="">All Statuses</option>
              <option value="active" ${adminStaffStatus === 'active' ? 'selected' : ''}>Active Only</option>
              <option value="inactive" ${adminStaffStatus === 'inactive' ? 'selected' : ''}>Inactive Only</option>
            </select>
          </div>
          <div class="tw">
            <table>
              <thead>
                <tr>
                  <th>Full Name</th>
                  <th>Login ID</th>
                  <th>Role</th>
                  <th>Assigned ESA</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filteredStaff.length ? filteredStaff.map(s => {
          const statusBadge = s.active ? '<span class="bd Approved">Active</span>' : '<span class="bd Rejected">Inactive</span>';
          const roleBadge = `<span class="chip">${RN[s.role] || s.role}</span>`;
          const assigned = s.role === 'sde' ? `${s.companies_count || 0} ESA` : '<span class="mu">—</span>';
          const actions = `
                    <div class="acts">
                      <button class="btn sm ${s.active ? 'ok' : 'no'}" data-act="staff_active" data-id="${s.id}" ${s.id === me.id ? 'disabled title="Cannot disable yourself"' : ''}>${s.active ? 'Active' : 'Inactive'}</button>
                      ${btn('open_edit_staff', 'Edit', s.id)}
                      ${btn('staff_reset', 'Reset Password', s.id)}
                      ${s.id !== me.id ? btn('staff_delete', 'Delete', s.id, 'no') : ''}
                    </div>`;
          return `<tr>
                    <td><b>${esc(s.name || '—')}</b></td>
                    <td>${esc(s.user_id)}</td>
                    <td>${roleBadge}</td>
                    <td>${assigned}</td>
                    <td>${statusBadge}</td>
                    <td>${actions}</td>
                  </tr>`;
        }).join('') : `<tr><td colspan="6" class="mu" style="text-align:center;padding:24px">No staff accounts match your filters.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>`;
      }
    } else if (adminTab === 'announce') {
      if (me.role === 'bm' && !hasPerm('settings.broadcast')) {
        contentHtml = permissionDeniedCard('settings.broadcast');
      } else {
        contentHtml = `
        <div class="nu card" style="max-width:700px">
          <h2>Send Announcement Broadcast</h2>
          <p class="mu small">Broadcast an instant alert to users. Notifications appear immediately in the notification bell and on devices with desktop alerts enabled.</p>
          <form data-form="announce" style="margin-top:16px">
            <div style="margin-bottom:14px">
              <label class="l">Target Audience</label>
              <div class="acts" style="gap:16px">
                <label class="ck plain" style="margin:0"><input type="radio" name="target" value="all" checked> Everyone (All ESA and Staff)</label>
                <label class="ck plain" style="margin:0"><input type="radio" name="target" value="staff"> Staff Only (SDEs, BMs, Admins)</label>
                <label class="ck plain" style="margin:0"><input type="radio" name="target" value="admin"> Super Admins Only</label>
              </div>
            </div>
            <div style="margin-bottom:14px">
              <label class="l" for="ann_msg">Announcement Message (max 300 characters)</label>
              <textarea id="ann_msg" name="value" rows="3" required maxlength="300" placeholder="Type your broadcast message here…"></textarea>
              <div style="display:flex;justify-content:flex-end;margin-top:4px"><span id="ann_chars" class="mu small">300 characters remaining</span></div>
            </div>
            <button class="btn pri">${ico('megaphone', 15)} Send Broadcast Announcement</button>
          </form>
        </div>`;
      }
    } else if (adminTab === 'bm_access' && me.role === 'admin') {
      contentHtml = renderBmAccess();
    } else if (adminTab === 'bm_requests' && me.role === 'admin') {
      contentHtml = renderBmRequests();
    } else if (adminTab === 'system' && me.role === 'admin') {
      const sysNav = `
        <div class="tabs" style="margin-bottom:16px">
          <button type="button" class="btn sm ${systemSubTab === 'storage' ? 'on' : ''}" data-act="adm_sys_tab" data-id="storage">${ico('settings', 14)} Storage &amp; Cleanup</button>
          <button type="button" class="btn sm ${systemSubTab === 'backup' ? 'on' : ''}" data-act="adm_sys_tab" data-id="backup">${ico('download', 14)} Backup &amp; Restore</button>
        </div>`;
      if (systemSubTab === 'backup') {
        contentHtml = sysNav + renderBackupDashboard();
      } else {
        contentHtml = sysNav + `
        <div class="nu card">
          <div class="row">
            <h2>System Health & Database Metrics</h2>
            <button type="button" class="btn sm" data-act="adm_refresh_storage">${ico('refresh', 14)} Refresh Stats</button>
          </div>
          <div class="grid" id="adm_storage_grid" style="margin-bottom:20px">
            ${statCard('db', 'Database Size', '…')}
            ${statCard('', 'Total Calls', '…')}
            ${statCard('notes', 'Notifications', '…')}
            ${statCard('sessions', 'Active Sessions', '…')}
          </div>
        </div>
        <div class="nu card" style="max-width:680px">
          <h2>Database Retention & Cleanup</h2>
          <p class="mu small">Cleanup permanently deletes resolved (Approved or Rejected) Cancel Calls older than your chosen period to save database storage. Active Pending calls are always preserved.</p>
          <div class="row" style="margin-top:16px;gap:12px">
            <select id="months" aria-label="Retention Period" style="max-width:240px">
              <option value="12">Older than 12 months</option>
              <option value="6">Older than 6 months</option>
              <option value="3">Older than 3 months</option>
            </select>
            ${btn('cleanup', `${ico('trash', 14)} Delete Old Resolved Records`, '', 'no')}
          </div>
        </div>`;
      }
    }

    $('#main').innerHTML = `
      <div class="nu card" style="padding:16px 22px;margin-bottom:18px">
        <div class="row" style="margin:0">
          <h2>${me.role === 'admin' ? 'Super Admin Center' : 'Branch Manager (BM) Center'}</h2>
          <span class="chip">${me.role === 'admin' ? 'System Administration' : 'BM Administration'}</span>
        </div>
      </div>
      <div class="tabs" style="margin-bottom:18px">
        ${subTabs.map(([k, label]) => `<button type="button" class="btn ${adminTab === k ? 'on' : ''}" data-act="adm_tab" data-id="${k}">${label}</button>`).join('')}
      </div>
      <div id="adm_view">${contentHtml}</div>
    `;

    if (adminTab === 'staff') {
      if ($('#adm_st_q')) $('#adm_st_q').oninput = e => { adminStaffQ = e.target.value.trim(); VIEWS.manage(); };
      if ($('#adm_st_role')) $('#adm_st_role').onchange = e => { adminStaffRole = e.target.value; VIEWS.manage(); };
      if ($('#adm_st_status')) $('#adm_st_status').onchange = e => { adminStaffStatus = e.target.value; VIEWS.manage(); };
    } else if (adminTab === 'announce') {
      if ($('#ann_msg')) $('#ann_msg').oninput = e => {
        const rem = 300 - e.target.value.length;
        if ($('#ann_chars')) $('#ann_chars').textContent = rem + ' characters remaining';
      };
    } else if (adminTab === 'bm_access') {
      if ($('#adm_perm_q')) $('#adm_perm_q').oninput = e => { adminPermQ = e.target.value; $('#adm_view').innerHTML = renderBmAccess(); bindBmAccessEvents(); };
      if ($('#adm_perm_cat')) $('#adm_perm_cat').onchange = e => { adminPermCat = e.target.value; $('#adm_view').innerHTML = renderBmAccess(); bindBmAccessEvents(); };
      bindBmAccessEvents();
    } else if (adminTab === 'system' && me.role === 'admin') {
      if (systemSubTab === 'backup') loadBackupDashboard();
      else loadStorageStats();
    }
  },
  async bm_dashboard(opts = {}) {
    if (me?.role !== 'bm') return;
    if (!hasPerm('calls.view')) {
      $('#main').innerHTML = permissionDeniedCard('calls.view');
      return;
    }
    const silent = !!opts.silent;
    if (silent && document.activeElement?.id === 'bm_call_q') return;
    const v = view;
    const range = bmDateRange(bmDashPeriod, bmDashFrom, bmDashTo);
    if (!silent) {
      $('#main').innerHTML = `<div class="nu card"><p class="mu">Loading dynamic branch analytics…</p></div>`;
    }
    const allCalls = await fetchBmCallsForRange(range.from, range.to);
    if (!allCalls || v !== view) return;
    const sig = `${range.from}|${range.to}|${bmDashDay}|${allCalls.length}|${allCalls.map(c => c.id + ':' + c.status).join(',')}`;
    if (silent && sig === bmLastDashSig) return;
    bmLastDashSig = sig;

    const dayFilteredCalls = bmDashDay
      ? allCalls.filter(c => (c.submitted_at ? istDate(c.submitted_at) : (c.created_date || '').slice(0, 10)) === bmDashDay)
      : allCalls;
    const { sdeNodes, summarize } = buildBmHierarchy(dayFilteredCalls);

    const periodBtns = [
      ['all', 'All Time'],
      ['today', 'Today'],
      ['yesterday', 'Yesterday'],
      ['7d', 'Last 7 Days'],
      ['30d', 'Last 30 Days'],
      ['thismonth', 'This Month'],
      ['custom', 'Custom']
    ].map(([k, lbl]) => `<button type="button" class="seg-btn${bmDashPeriod === k ? ' on' : ''}" data-bm-period="${k}">${lbl}</button>`).join('');

    const dateControlsHtml = `
      <div class="seg-bar" style="margin-bottom:16px">
        <div class="seg-group"><span class="seg-lbl">Date Range</span>${periodBtns}</div>
        ${bmDashPeriod === 'custom' ? `
          <div class="acts">
            <input type="date" id="bm_d_from" value="${esc(range.from)}" style="max-width:155px">
            <input type="date" id="bm_d_to" value="${esc(range.to)}" style="max-width:155px">
            <button type="button" class="btn sm pri" id="bm_d_apply">Apply</button>
          </div>` : `<span class="chip">${esc(range.label)}</span>`}
      </div>`;

    const bindDateEvents = () => {
      document.querySelectorAll('[data-bm-period]').forEach(b => {
        b.onclick = () => { bmDashPeriod = b.dataset.bmPeriod; bmDashDay = ''; bmDashCallPage = 0; VIEWS.bm_dashboard(); };
      });
      if ($('#bm_d_apply')) {
        $('#bm_d_apply').onclick = () => {
          bmDashFrom = $('#bm_d_from')?.value || '';
          bmDashTo = $('#bm_d_to')?.value || '';
          bmDashDay = '';
          bmDashCallPage = 0;
          VIEWS.bm_dashboard();
        };
      }
    };

    // Level 3: Individual Call Details for Selected SDE -> ESA
    if (bmDashSdeId && bmDashCoId) {
      const sde = sdeNodes.find(s => s.id === bmDashSdeId);
      const esa = sde?.esas.find(e => e.id === bmDashCoId);
      if (!sde || !esa) {
        bmDashCoId = '';
        return VIEWS.bm_dashboard();
      }
      const q = bmDashCallQ.toLowerCase().trim();
      const filtered = esa.calls.filter(c => {
        if (bmDashCallStatus && c.status !== bmDashCallStatus) return false;
        if (q && !(
          (c.ticket_no || '').toLowerCase().includes(q) ||
          (c.customer_name || '').toLowerCase().includes(q) ||
          (c.mobile_no || '').toLowerCase().includes(q) ||
          (c.remarks || '').toLowerCase().includes(q) ||
          (c.lcode || '').toLowerCase().includes(q)
        )) return false;
        return true;
      });
      const size = 25;
      const maxP = Math.max(0, Math.ceil(filtered.length / size) - 1);
      if (bmDashCallPage > maxP) bmDashCallPage = maxP;
      const pageRows = filtered.slice(bmDashCallPage * size, (bmDashCallPage + 1) * size);

      const statusPills = ['', 'Pending', 'Approved', 'Rejected'].map(st =>
        `<button type="button" class="seg-btn${bmDashCallStatus === st ? ' on' : ''}" data-bm-cstatus="${st}">${st || 'All'} (${st ? esa[st] : esa.total})</button>`
      ).join('');

      $('#main').innerHTML = `
        <div class="nu card">
          <div class="bm-toolbar">
            <div class="bm-breadcrumb">
              <button type="button" class="btn sm" id="bm_back_esas">← Back to ${esc(sde.name)}'s ESA</button>
              <span>All SDEs › ${esc(sde.name)} › <b>${esc(esa.name)}</b></span>
            </div>
            <span class="chip">Read-Only View · ${esc(esa.lcodes.join(', ') || 'No L-Code')}</span>
          </div>
          ${dateControlsHtml}
          <div class="grid" style="margin-bottom:16px">
            ${statCard('', 'Total Cancel Requests', esa.total)}
            ${statCard('Pending', 'Pending Approval', esa.Pending)}
            ${statCard('Approved', 'Approved Calls', esa.Approved)}
            ${statCard('Rejected', 'Rejected Calls', esa.Rejected)}
          </div>
          <div class="row" style="margin-bottom:12px">
            <div class="seg-group">${statusPills}</div>
            <input id="bm_call_q" value="${esc(bmDashCallQ)}" placeholder="Search ticket, customer, mobile, remarks…" style="max-width:280px">
          </div>
          ${pageRows.length ? table(
            ['Ticket Number', 'Customer', 'Mobile', 'Created Date', 'L-Code', 'ESA / Service Center', 'SDE', 'Status', 'Remarks', 'SDE Response'],
            pageRows.map(c => `<tr class="cl" tabindex="0" data-act="detail" data-id="${esc(c.id)}">
              <td><b>${esc(c.ticket_no)}</b></td>
              <td>${esc(c.customer_name || '—')}</td>
              <td>${esc(c.mobile_no || '—')}</td>
              <td>${fd(c.created_date)}</td>
              <td><code>${esc(c.lcode || '—')}</code></td>
              <td>${esc(c.company || esa.name)}</td>
              <td>${esc(sde.name)}</td>
              <td>${badge(c)}</td>
              <td class="col-remarks">${esc(c.remarks || '—')}</td>
              <td>${esc(c.response_remark || '—')}</td>
            </tr>`).join('')
          ) : empty('No cancel calls match the selected filters.')}
          <div class="row" style="margin:14px 0 0">
            <button type="button" class="btn sm" id="bm_c_prev" ${bmDashCallPage ? '' : 'disabled'}>Previous</button>
            <span class="mu">Page ${bmDashCallPage + 1} of ${Math.max(1, Math.ceil(filtered.length / size))} · ${filtered.length} calls</span>
            <button type="button" class="btn sm" id="bm_c_next" ${(bmDashCallPage + 1) * size < filtered.length ? '' : 'disabled'}>Next</button>
          </div>
        </div>`;

      bindDateEvents();
      if ($('#bm_back_esas')) $('#bm_back_esas').onclick = () => { bmDashCoId = ''; bmDashCallPage = 0; bmDashCallStatus = ''; bmDashCallQ = ''; VIEWS.bm_dashboard(); };
      document.querySelectorAll('[data-bm-cstatus]').forEach(b => { b.onclick = () => { bmDashCallStatus = b.dataset.bmCstatus; bmDashCallPage = 0; VIEWS.bm_dashboard(); }; });
      if ($('#bm_call_q')) $('#bm_call_q').oninput = debounce(e => { bmDashCallQ = e.target.value; bmDashCallPage = 0; VIEWS.bm_dashboard(); }, 250);
      if ($('#bm_c_prev')) $('#bm_c_prev').onclick = () => { if (bmDashCallPage > 0) { bmDashCallPage--; VIEWS.bm_dashboard(); } };
      if ($('#bm_c_next')) $('#bm_c_next').onclick = () => { if ((bmDashCallPage + 1) * size < filtered.length) { bmDashCallPage++; VIEWS.bm_dashboard(); } };
      return;
    }

    // Level 2: SDE -> ESA Drill-Down
    if (bmDashSdeId) {
      const sde = sdeNodes.find(s => s.id === bmDashSdeId);
      if (!sde) {
        bmDashSdeId = '';
        return VIEWS.bm_dashboard();
      }
      const maxEsaCalls = Math.max(0, ...sde.esas.map(e => e.total));
      const peakEsa = sde.esas[0]?.total > 0 ? sde.esas[0] : null;
      const esaCards = sde.esas.length
        ? sde.esas.map(esa => {
          const load = bmLoadMeta(esa.total, maxEsaCalls);
          const isPeak = peakEsa && peakEsa.id === esa.id;
          return `<button type="button" class="bm-entity-card ${load.cls} ${isPeak ? 'is-peak' : ''}" data-bm-esa="${esc(esa.id)}">
            <div class="bm-entity-top">
              <div>
                <div class="bm-entity-name">${esc(esa.name)}</div>
                <div class="bm-entity-sub">L-Code: <b>${esc(esa.lcodes.join(', ') || 'None')}</b></div>
                ${isPeak ? `<span class="bm-peak-tag">${ico('alert', 11)} Busiest ESA</span>` : ''}
              </div>
              <span class="bm-load-pill ${load.cls}"><i class="bm-load-dot"></i>${load.label}</span>
            </div>
            <div class="bm-counts-row">
              <div class="bm-cnt-cell"><b>${esa.total}</b><span>Total</span></div>
              <div class="bm-cnt-cell pend"><b>${esa.Pending}</b><span>Pending</span></div>
              <div class="bm-cnt-cell app"><b>${esa.Approved}</b><span>Approved</span></div>
              <div class="bm-cnt-cell rej"><b>${esa.Rejected}</b><span>Rejected</span></div>
            </div>
            ${renderBmPerfBar(esa)}
            <div class="bm-entity-foot">
              <span>${esa.Approved} approved · ${esa.Pending} pending</span>
              <strong>View Calls →</strong>
            </div>
          </button>`;
        }).join('')
        : empty('No ESA mapped to this SDE.');

      $('#main').innerHTML = `
        <div class="nu card">
          <div class="bm-toolbar">
            <div class="bm-breadcrumb">
              <button type="button" class="btn sm" id="bm_back_sdes">← Back to All SDEs</button>
              <span>All SDEs › <b>${esc(sde.name)}</b></span>
            </div>
            <span class="chip">${sde.esaCount} ESA · ${sde.lcCount} L-Codes</span>
          </div>
          ${dateControlsHtml}
          <div class="grid" style="margin-bottom:18px">
            ${statCard('', 'Total Cancel Requests', sde.total)}
            ${statCard('Pending', 'Pending Approval', sde.Pending)}
            ${statCard('Approved', 'Approved Calls', sde.Approved)}
            ${statCard('Rejected', 'Rejected Calls', sde.Rejected)}
          </div>
          <h3 style="font-size:0.95rem;margin:0 0 12px">Mapped ESA (${sde.esas.length})</h3>
          <div class="bm-sde-grid">${esaCards}</div>
        </div>`;

      bindDateEvents();
      if ($('#bm_back_sdes')) $('#bm_back_sdes').onclick = () => { bmDashSdeId = ''; bmDashCoId = ''; VIEWS.bm_dashboard(); };
      document.querySelectorAll('[data-bm-esa]').forEach(el => {
        el.onclick = () => { bmDashCoId = el.dataset.bmEsa; bmDashCallPage = 0; bmDashCallStatus = ''; bmDashCallQ = ''; VIEWS.bm_dashboard(); };
      });
      return;
    }

    // Level 1: Branch-Wide Dynamic SDE Dashboard
    const overall = summarize(dayFilteredCalls);

    const realSdes = sdeNodes.filter(s => !s.isUnassigned);
    const maxSdeCalls = Math.max(0, ...sdeNodes.map(s => s.total));
    const highestSde = realSdes.find(s => s.total > 0) || null;
    const lowestSde = realSdes.length ? [...realSdes].sort((a, b) => a.total - b.total || a.name.localeCompare(b.name))[0] : null;
    const highestPendSde = [...realSdes].sort((a, b) => b.Pending - a.Pending)[0];

    const allEsasMap = new Map();
    sdeNodes.forEach(s => s.esas.forEach(e => {
      if (!allEsasMap.has(e.id)) allEsasMap.set(e.id, e);
    }));
    const allEsas = [...allEsasMap.values()].sort((a, b) => b.total - a.total);
    const highestEsa = allEsas.find(e => e.total > 0) || null;
    const lowestEsa = allEsas.length ? [...allEsas].sort((a, b) => a.total - b.total || a.name.localeCompare(b.name))[0] : null;
    const highestPendEsa = [...allEsas].sort((a, b) => b.Pending - a.Pending)[0];

    const workloadBars = sdeNodes.slice(0, 8).map(s => {
      const load = bmLoadMeta(s.total, maxSdeCalls);
      const wait = bmPendingAgeMeta(s.calls);
      const w = maxSdeCalls ? Math.max(s.total ? 8 : 0, Math.round((s.total / maxSdeCalls) * 100)) : 0;
      return `<div class="bm-wl-row ${load.cls}">
        <div class="bm-wl-head">
          <span class="bm-wl-name"><b>${esc(s.name)}</b> <span class="mu small">(${s.Pending} pending)</span>${wait.hasPending ? ` <span class="bm-wait-pill ${wait.cls}">${ico('clock', 10)} ${esc(wait.short)}</span>` : ''}</span>
          <span class="bm-wl-cnt"><b>${s.total}</b> calls</span>
        </div>
        <div class="bm-wl-track"><div class="bm-wl-fill" style="width:${w}%"></div></div>
      </div>`;
    }).join('');

    const sdeCardsHtml = sdeNodes.length
      ? sdeNodes.map(s => {
        const load = bmLoadMeta(s.total, maxSdeCalls);
        const isPeak = highestSde && highestSde.id === s.id;
        const wait = bmPendingAgeMeta(s.calls);
        return `<button type="button" class="bm-entity-card ${load.cls} ${isPeak ? 'is-peak' : ''}" data-bm-sde="${esc(s.id)}">
          <div class="bm-entity-top">
            <div>
              <div class="bm-entity-name">${esc(s.name)}${!s.active ? ' <span class="chip" style="font-size:0.68rem">Inactive</span>' : ''}</div>
              <div class="bm-entity-sub">${esc(s.user_id)}</div>
              ${isPeak ? `<span class="bm-peak-tag">${ico('alert', 11)} Highest Call Load</span>` : ''}
            </div>
            <span class="bm-load-pill ${load.cls}"><i class="bm-load-dot"></i>${load.label}</span>
          </div>
          <div class="bm-meta-pills">
            <span class="bm-mini-chip">${s.esaCount} ESA</span>
            <span class="bm-mini-chip">${s.lcCount} L-Codes</span>
          </div>
          <div class="bm-counts-row">
            <div class="bm-cnt-cell"><b>${s.total}</b><span>Total</span></div>
            <div class="bm-cnt-cell pend"><b>${s.Pending}</b><span>Pending</span></div>
            <div class="bm-cnt-cell app"><b>${s.Approved}</b><span>Approved</span></div>
            <div class="bm-cnt-cell rej"><b>${s.Rejected}</b><span>Rejected</span></div>
          </div>
          ${renderBmPerfBar(s)}
          <div class="bm-wait-box ${wait.cls}" title="${wait.hasPending ? `Pending Unapproved: ${esc(wait.short)}` : '0 Pending'}">
            <span class="bm-wait-left">${wait.hasPending ? `${ico('clock', 12)} <span>Pending Unapproved: <b>${esc(wait.short)}</b></span>` : `${ico('check_circle', 13)}`}</span>
            ${wait.avgText ? `<span class="bm-wait-avg">${esc(wait.avgText)}</span>` : ''}
          </div>
          <div class="bm-entity-foot">
            <span>${s.Approved + s.Rejected} resolved · ${s.Pending} pending</span>
            <strong>Drill Down →</strong>
          </div>
        </button>`;
      }).join('')
      : empty('No SDE accounts found in the branch.');

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="bm-toolbar">
          <div>
            <h2>Branch Manager Dynamic Dashboard</h2>
            <p class="mu small" style="margin:2px 0 0">Live call-load distribution across <b>${sdeNodes.length}</b> SDEs · Read-only analytics</p>
          </div>
        </div>
        ${dateControlsHtml}
        <div class="grid" style="margin-bottom:18px">
          ${statCard('', 'Total Cancel Requests', overall.total)}
          ${statCard('Pending', 'Pending Approval', overall.Pending)}
          ${statCard('Approved', 'Approved Calls', overall.Approved)}
          ${statCard('Rejected', 'Rejected Calls', overall.Rejected)}
        </div>
        <div class="bm-insight-grid">
          <div class="bm-insight-card">
            <span class="bm-insight-lbl">Highest Load SDE</span>
            <div class="bm-insight-val">${highestSde ? esc(highestSde.name) : '—'}</div>
            <div class="bm-insight-sub">${highestSde ? `${highestSde.total} calls · ${highestSde.Pending} pending` : 'No calls in period'}</div>
          </div>
          <div class="bm-insight-card">
            <span class="bm-insight-lbl">Lowest Load SDE</span>
            <div class="bm-insight-val">${lowestSde ? esc(lowestSde.name) : '—'}</div>
            <div class="bm-insight-sub">${lowestSde ? `${lowestSde.total} calls` : 'No SDEs'}</div>
          </div>
          <div class="bm-insight-card">
            <span class="bm-insight-lbl">Highest Load ESA</span>
            <div class="bm-insight-val">${highestEsa ? esc(highestEsa.name) : '—'}</div>
            <div class="bm-insight-sub">${highestEsa ? `${highestEsa.total} calls · Low: ${esc(lowestEsa?.name || '—')} (${lowestEsa?.total ?? 0})` : 'No calls in period'}</div>
          </div>
          <div class="bm-insight-card">
            <span class="bm-insight-lbl">Highest Pending Workload</span>
            <div class="bm-insight-val">${highestPendSde?.Pending ? esc(highestPendSde.name) : 'None'}</div>
            <div class="bm-insight-sub">${highestPendEsa?.Pending ? `Top ESA: ${esc(highestPendEsa.name)} (${highestPendEsa.Pending} pending)` : '0 pending calls'}</div>
          </div>
        </div>
        <div class="bm-split-grid">
          <div class="nu card" style="margin:0;padding:18px">
            <div class="row" style="margin:0 0 12px">
              <h3 style="font-size:0.92rem;margin:0">Daily Call Distribution</h3>
              ${bmDashDay ? `<button type="button" id="bm_day_clear" class="chip" style="cursor:pointer;border:1px solid var(--bd)" title="Click to clear date filter">${fd(bmDashDay)} ✕</button>` : ''}
            </div>
            ${renderBmDayDistribution(allCalls, range.from, range.to, bmDashDay)}
          </div>
          <div class="nu card bm-wl-card" style="margin:0;padding:18px">
            <h3 style="font-size:0.95rem;margin:0 0 12px">SDE Workload Comparison</h3>
            <div class="bm-wl-list">${workloadBars || empty('No SDEs mapped.')}</div>
          </div>
        </div>
      </div>
      <div class="nu card">
        <div class="row" style="margin-bottom:14px">
          <h2>SDE Call-Load Cards (${sdeNodes.length})</h2>
        </div>
        <div class="bm-sde-grid">${sdeCardsHtml}</div>
      </div>`;

    bindDateEvents();
    if ($('#bm_day_chart')) {
      $('#bm_day_chart').onclick = e => {
        const bar = e.target.closest('[data-date]');
        if (!bar) return;
        bmDashDay = bmDashDay === bar.dataset.date ? '' : bar.dataset.date;
        VIEWS.bm_dashboard({ silent: true });
      };
      $('#bm_day_chart').onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          const bar = e.target.closest('[data-date]');
          if (bar) {
            e.preventDefault();
            bmDashDay = bmDashDay === bar.dataset.date ? '' : bar.dataset.date;
            VIEWS.bm_dashboard({ silent: true });
          }
        }
      };
    }
    $('#bm_day_clear')?.addEventListener('click', () => {
      bmDashDay = '';
      VIEWS.bm_dashboard({ silent: true });
    });
    document.querySelectorAll('[data-bm-sde]').forEach(el => {
      el.onclick = () => { bmDashSdeId = el.dataset.bmSde; bmDashCoId = ''; VIEWS.bm_dashboard(); };
    });
  },
  async bm_tree(opts = {}) {
    if (me?.role !== 'bm') return;
    if (!hasPerm('calls.view')) {
      $('#main').innerHTML = permissionDeniedCard('calls.view');
      return;
    }
    const silent = !!opts.silent;
    if (silent && document.activeElement?.id === 'bt_q') return;
    const v = view;
    const range = bmDateRange(bmTreePeriod, bmTreeFrom, bmTreeTo);
    if (!silent) {
      $('#main').innerHTML = `<div class="nu card"><p class="mu">Loading Mapping Tree…</p></div>`;
    }
    const allCalls = await fetchBmCallsForRange(range.from, range.to);
    if (!allCalls || v !== view) return;
    const sig = `${range.from}|${range.to}|${allCalls.length}|${allCalls.map(c => c.id + ':' + c.status).join(',')}`;
    if (silent && sig === bmLastTreeSig) return;
    bmLastTreeSig = sig;

    const statusFilteredCalls = bmTreeStatus ? allCalls.filter(c => c.status === bmTreeStatus) : allCalls;
    const { sdeNodes } = buildBmHierarchy(statusFilteredCalls);

    const sdeOpts = (O.staff || []).filter(s => s.role === 'sde');
    const lcOpts = O.lcodes || [];
    const coOpts = O.companies || [];

    const q = bmTreeQ.toLowerCase().trim();
    const isSearching = !!q;

    const treeData = sdeNodes
      .filter(s => !bmTreeSde || s.id === bmTreeSde)
      .map(s => {
        const lcGroups = [];
        s.esas.forEach(esa => {
          if (bmTreeCo && esa.id !== bmTreeCo) return;
          const esaLcs = esa.lcodeObjs.length ? esa.lcodeObjs : [{ id: 'none_' + esa.id, lcode: 'No L-Code', company_id: esa.id }];
          esaLcs.forEach(lc => {
            if (bmTreeLc && String(lc.id) !== bmTreeLc) return;
            const lcCalls = esa.calls.filter(c => !lc.id || String(lc.id).startsWith('none_') || String(c.lcode_id) === String(lc.id) || (c.lcode || '').toUpperCase() === (lc.lcode || '').toUpperCase());
            const matchingCalls = q
              ? lcCalls.filter(c =>
                (c.ticket_no || '').toLowerCase().includes(q) ||
                (c.customer_name || '').toLowerCase().includes(q) ||
                (c.mobile_no || '').toLowerCase().includes(q) ||
                s.name.toLowerCase().includes(q) ||
                (lc.lcode || '').toLowerCase().includes(q) ||
                esa.name.toLowerCase().includes(q)
              )
              : lcCalls;

            const selfMatch = !q ||
              s.name.toLowerCase().includes(q) ||
              (lc.lcode || '').toLowerCase().includes(q) ||
              esa.name.toLowerCase().includes(q) ||
              matchingCalls.length > 0;
            if (!selfMatch) return;

            lcGroups.push({
              lcId: String(lc.id),
              lcode: lc.lcode || '—',
              esaId: esa.id,
              esaName: esa.name,
              calls: q && !s.name.toLowerCase().includes(q) && !(lc.lcode || '').toLowerCase().includes(q) && !esa.name.toLowerCase().includes(q) ? matchingCalls : lcCalls
            });
          });
        });

        const totalCalls = lcGroups.reduce((sum, g) => sum + g.calls.length, 0);
        return { ...s, lcGroups, filteredTotal: totalCalls };
      })
      .filter(s => !q || s.lcGroups.length > 0 || s.name.toLowerCase().includes(q));

    const treeHtml = treeData.length
      ? treeData.map(s => {
        const sdeOpen = isSearching || bmTreeOpenSdes.has(s.id);
        const lcsHtml = sdeOpen ? s.lcGroups.map(g => {
          const lcKey = `${s.id}::${g.lcId}`;
          const esaKey = `${lcKey}::${g.esaId}`;
          const lcOpen = isSearching || bmTreeOpenLcs.has(lcKey);
          const esaOpen = isSearching || bmTreeOpenEsas.has(esaKey);
          const limit = bmTreeCallLimits.get(esaKey) || 25;
          const visibleCalls = g.calls.slice(0, limit);

          return `
            <div class="bm-tree-row lvl-lc ${lcOpen ? 'open' : ''}" data-tree-lc="${esc(lcKey)}">
              <div class="bm-tree-left">
                <span class="bm-tree-caret">${lcOpen ? '−' : '+'}</span>
                <span>L-Code: <code>${esc(g.lcode)}</code></span>
              </div>
              <div class="bm-tree-counts"><span class="chip">${g.calls.length} Calls</span></div>
            </div>
            ${lcOpen ? `
              <div class="bm-tree-row lvl-esa ${esaOpen ? 'open' : ''}" data-tree-esa="${esc(esaKey)}">
                <div class="bm-tree-left">
                  <span class="bm-tree-caret">${esaOpen ? '−' : '+'}</span>
                  <span>ESA: <b>${esc(g.esaName)}</b></span>
                </div>
                <div class="bm-tree-counts">
                  <span class="chip">${g.calls.length} Calls</span>
                </div>
              </div>
              ${esaOpen ? `<div class="bm-tree-calls">
                ${visibleCalls.length
                  ? visibleCalls.map(c => `
                    <div class="bm-tree-call" data-act="detail" data-id="${esc(c.id)}">
                      <div>
                        <b>${esc(c.ticket_no)}</b>
                        <span class="mu small"> · ${esc(c.customer_name || '—')}${c.mobile_no ? ' · ' + esc(c.mobile_no) : ''} · ${fd(c.created_date)}</span>
                      </div>
                      ${badge(c)}
                    </div>`).join('')
                  : '<span class="mu small">No calls in this period.</span>'}
                ${g.calls.length > limit ? `<button type="button" class="btn sm" data-tree-more="${esc(esaKey)}" style="align-self:flex-start;margin-top:4px">Show more (${g.calls.length - limit} remaining)</button>` : ''}
              </div>` : ''}
            ` : ''}`;
        }).join('') : '';

        return `<div class="bm-tree-sde">
          <div class="bm-tree-row lvl-sde ${sdeOpen ? 'open' : ''}" data-tree-sde="${esc(s.id)}">
            <div class="bm-tree-left">
              <span class="bm-tree-caret">${sdeOpen ? '−' : '+'}</span>
              <span>SDE – ${esc(s.name)}</span>
              <span class="mu small">(${s.lcGroups.length} L-Codes)</span>
            </div>
            <div class="bm-tree-counts">
              <span class="chip">Total: <b>${s.filteredTotal}</b></span>
            </div>
          </div>
          ${lcsHtml}
        </div>`;
      }).join('')
      : empty('No matching SDE, L-Code, ESA, or Ticket found.');

    $('#main').innerHTML = `
      <div class="nu card">
        <div class="bm-toolbar">
          <div>
            <h2>SDE → L-Code → ESA → Calls Mapping Tree</h2>
            <p class="mu small" style="margin:2px 0 0">${esc(range.label)} · Read-only interactive hierarchy</p>
          </div>
          <div class="acts">
            <button type="button" class="btn sm" id="bm_tree_exp_all">Expand All</button>
            <button type="button" class="btn sm" id="bm_tree_col_all">Collapse All</button>
          </div>
        </div>
        <div class="frm" style="margin-bottom:14px">
          <div><label class="l" for="bt_q">Search SDE, L-Code, ESA, Ticket #</label><input id="bt_q" value="${esc(bmTreeQ)}" placeholder="Search hierarchy…"></div>
          <div><label class="l" for="bt_sde">SDE</label><select id="bt_sde"><option value="">All SDEs</option>${options(sdeOpts, x => x.id, bmTreeSde, x => x.name || x.user_id)}</select></div>
          <div><label class="l" for="bt_lc">L-Code</label><select id="bt_lc"><option value="">All L-Codes</option>${options(lcOpts, x => x.id, bmTreeLc, x => x.lcode + ' · ' + x.company)}</select></div>
          <div><label class="l" for="bt_co">ESA</label><select id="bt_co"><option value="">All ESA</option>${options(coOpts, x => x.id, bmTreeCo, x => x.name)}</select></div>
          <div><label class="l" for="bt_st">Status</label><select id="bt_st"><option value="">All Statuses</option>${options(STATUS, x => x, bmTreeStatus, x => x)}</select></div>
          <div><label class="l" for="bt_per">Date Range</label><select id="bt_per">
            <option value="today" ${bmTreePeriod === 'today' ? 'selected' : ''}>Today</option>
            <option value="yesterday" ${bmTreePeriod === 'yesterday' ? 'selected' : ''}>Yesterday</option>
            <option value="7d" ${bmTreePeriod === '7d' ? 'selected' : ''}>Last 7 Days</option>
            <option value="30d" ${bmTreePeriod === '30d' ? 'selected' : ''}>Last 30 Days</option>
            <option value="thismonth" ${bmTreePeriod === 'thismonth' ? 'selected' : ''}>This Month</option>
            <option value="all" ${bmTreePeriod === 'all' ? 'selected' : ''}>All Time</option>
            <option value="custom" ${bmTreePeriod === 'custom' ? 'selected' : ''}>Custom</option>
          </select></div>
          ${bmTreePeriod === 'custom' ? `
            <div><label class="l" for="bt_from">From</label><input type="date" id="bt_from" value="${esc(range.from)}"></div>
            <div><label class="l" for="bt_to">To</label><input type="date" id="bt_to" value="${esc(range.to)}"></div>` : ''}
        </div>
        <div class="bm-tree">${treeHtml}</div>
      </div>`;

    if ($('#bt_q')) $('#bt_q').oninput = debounce(e => { bmTreeQ = e.target.value; VIEWS.bm_tree(); }, 250);
    if ($('#bt_sde')) $('#bt_sde').onchange = e => { bmTreeSde = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_lc')) $('#bt_lc').onchange = e => { bmTreeLc = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_co')) $('#bt_co').onchange = e => { bmTreeCo = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_st')) $('#bt_st').onchange = e => { bmTreeStatus = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_per')) $('#bt_per').onchange = e => { bmTreePeriod = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_from')) $('#bt_from').onchange = e => { bmTreeFrom = e.target.value; VIEWS.bm_tree(); };
    if ($('#bt_to')) $('#bt_to').onchange = e => { bmTreeTo = e.target.value; VIEWS.bm_tree(); };

    if ($('#bm_tree_exp_all')) $('#bm_tree_exp_all').onclick = () => {
      treeData.forEach(s => {
        bmTreeOpenSdes.add(s.id);
        s.lcGroups.forEach(g => {
          const lcKey = `${s.id}::${g.lcId}`;
          bmTreeOpenLcs.add(lcKey);
          bmTreeOpenEsas.add(`${lcKey}::${g.esaId}`);
        });
      });
      VIEWS.bm_tree();
    };
    if ($('#bm_tree_col_all')) $('#bm_tree_col_all').onclick = () => {
      bmTreeOpenSdes.clear(); bmTreeOpenLcs.clear(); bmTreeOpenEsas.clear();
      VIEWS.bm_tree();
    };
    document.querySelectorAll('[data-tree-sde]').forEach(el => {
      el.onclick = () => {
        const id = el.dataset.treeSde;
        if (bmTreeOpenSdes.has(id)) bmTreeOpenSdes.delete(id); else bmTreeOpenSdes.add(id);
        VIEWS.bm_tree();
      };
    });
    document.querySelectorAll('[data-tree-lc]').forEach(el => {
      el.onclick = () => {
        const id = el.dataset.treeLc;
        if (bmTreeOpenLcs.has(id)) bmTreeOpenLcs.delete(id); else bmTreeOpenLcs.add(id);
        VIEWS.bm_tree();
      };
    });
    document.querySelectorAll('[data-tree-esa]').forEach(el => {
      el.onclick = () => {
        const id = el.dataset.treeEsa;
        if (bmTreeOpenEsas.has(id)) bmTreeOpenEsas.delete(id); else bmTreeOpenEsas.add(id);
        VIEWS.bm_tree();
      };
    });
    document.querySelectorAll('[data-tree-more]').forEach(el => {
      el.onclick = () => {
        const id = el.dataset.treeMore;
        bmTreeCallLimits.set(id, (bmTreeCallLimits.get(id) || 25) + 25);
        VIEWS.bm_tree();
      };
    });
  }
};

function renderRankingCanvasPng(list, dateLabel, grandTotal) {
  const scale = 2;
  const W = 860;
  const rowH = 46;
  const headerH = 88;
  const tblHeadH = 40;
  const footerH = 128;
  const H = headerH + tblHeadH + list.length * rowH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const roundRect = (x, y, w, h, r, fill, stroke) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  };

  // Outer card
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);
  roundRect(16, 14, W - 32, H - 28, 16, '#ffffff', '#e2e8f0');

  // Title
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText('ESA-wise Cancellation Ranking', 36, 46);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${dateLabel}  ·  Total Requests: ${grandTotal}`, 36, 68);

  // Table header
  const ty = headerH;
  roundRect(32, ty, W - 64, tblHeadH, 10, '#f8fafc', '#e2e8f0');
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Rank', 50, ty + 24);
  ctx.fillText('ESA / Service Centre', 110, ty + 24);
  ctx.fillText('Submitted', 440, ty + 24);
  ctx.fillText('Approved', 545, ty + 24);
  ctx.fillText('Trend', 655, ty + 24);

  const maxCalls = list[0]?.total || 1;
  list.forEach((x, idx) => {
    const ry = ty + tblHeadH + idx * rowH;
    if (idx < list.length - 1) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(36, ry + rowH);
      ctx.lineTo(W - 36, ry + rowH);
      ctx.stroke();
    }

    // Rank medal circle
    const medalFill = x.rank === 1 ? '#fde047' : x.rank === 2 ? '#e2e8f0' : x.rank === 3 ? '#fdba74' : '#f1f5f9';
    const medalTxt = x.rank === 1 ? '#854d0e' : x.rank === 2 ? '#334155' : x.rank === 3 ? '#9a3412' : '#475569';
    ctx.beginPath();
    ctx.arc(62, ry + 23, 13, 0, Math.PI * 2);
    ctx.fillStyle = medalFill;
    ctx.fill();
    ctx.fillStyle = medalTxt;
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(x.rank), 62, ry + 27);
    ctx.textAlign = 'left';

    // Company Name
    ctx.fillStyle = '#0f172a';
    ctx.font = x.rank === 1 ? 'bold 13.5px system-ui, -apple-system, sans-serif' : '600 13.5px system-ui, -apple-system, sans-serif';
    const cname = x.name.length > 34 ? x.name.slice(0, 33) + '…' : x.name;
    ctx.fillText(cname, 110, ry + 27);

    // Numbers
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(x.total), 460, ry + 27);
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(x.Approved), 565, ry + 27);

    // Trend pill bar (+ optional trend label)
    const bx = 655, by = ry + 18, bw = x.trendLabel ? 112 : 155, bh = 10;
    roundRect(bx, by, bw, bh, 5, '#eef2f6', null);
    const fillW = Math.max(10, Math.round((x.total / maxCalls) * bw));
    const barCol = x.rank === 1 ? '#f59e0b' : x.rank === 2 ? '#3b82f6' : x.rank === 3 ? '#f97316' : '#64748b';
    roundRect(bx, by, fillW, bh, 5, barCol, null);
    if (x.trendLabel) {
      ctx.fillStyle = x.trendDir === 'down' ? '#15803d' : x.trendDir === 'up' ? '#b91c1c' : '#475569';
      ctx.font = 'bold 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(String(x.trendLabel), bx + bw + 8, ry + 27);
    }
  });

  // Warning box
  const wy = ty + tblHeadH + list.length * rowH + 14;
  roundRect(32, wy, W - 64, 52, 10, '#fef2f2', '#fecaca');
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(54, wy + 26, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', 54, wy + 31);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('High cancellation activity can impact your service performance and ranking.', 76, wy + 21);
  ctx.fillStyle = '#334155';
  ctx.font = '11.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('Please take necessary action to reduce avoidable cancellations and improve service quality.', 76, wy + 39);

  // Yellow bottom pill
  const py = wy + 64;
  roundRect(170, py, W - 340, 28, 14, '#fef08a', '#fde047');
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Reduce Avoidable Cancellations. Protect Your Service Rank!', W / 2, py + 18);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

function openRankingShareModal(ranked, dateLabel, grandTotal) {
  let limit = '5';
  const getSlice = () => (limit === 'all' ? ranked : ranked.slice(0, Number(limit)));
  const buildText = list => [
    '*ESA-wise Cancellation Ranking*',
    `Period: ${dateLabel} | Total Requests: ${grandTotal}`,
    '',
    ...list.map(x => `#${x.rank}. ${x.name} — ${x.total} Submitted (${x.Approved} Approved${x.trendLabel ? `, Trend: ${x.trendLabel}` : ''})`),
    '',
    'Reduce Avoidable Cancellations. Protect Your Service Rank!',
    'High cancellation activity can impact your service performance and ranking. Please take necessary action to reduce avoidable cancellations and improve service quality.'
  ].join('\n');

  const renderShare = () => {
    const list = getSlice();
    const reportText = buildText(list);
    const maxCalls = list[0]?.total || 1;
    const barColor = rank => rank === 1 ? '#f59e0b' : rank === 2 ? '#3b82f6' : rank === 3 ? '#f97316' : '#64748b';

    const scopeBtns = [
      ['3', 'Top 3'],
      ['5', 'Top 5'],
      ['10', 'Top 10'],
      ['all', 'All']
    ].map(([k, lbl]) => `<button type="button" class="seg-btn${limit === k ? ' on' : ''}" data-rk-scope="${k}">${lbl}</button>`).join('');

    const previewRows = list.map(x => {
      const barW = Math.max(8, Math.round((x.total / maxCalls) * 100));
      const badgeCls = x.rank <= 3 ? `r${x.rank}` : '';
      return `<tr>
        <td><span class="rank-num ${badgeCls}">${x.rank}</span></td>
        <td><b>${esc(x.name)}</b></td>
        <td><b>${x.total}</b></td>
        <td>${x.Approved}</td>
        <td>
          <div class="rank-bar-wrap">
            <div class="rank-bar-bg"><div class="rank-bar-fill" style="width:${barW}%;background:${barColor(x.rank)}"></div></div>
            ${x.trendLabel ? `<span class="rank-trend ${x.trendDir || 'flat'}">${esc(x.trendLabel)}</span>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    modal(`
      <div class="row" style="margin-bottom:10px">
        <div>
          <h2>Share Cancellation Ranking Report</h2>
          <p class="mu small" style="margin:2px 0 0">${esc(dateLabel)}</p>
        </div>
        <button type="button" class="modal-x" data-act="close" aria-label="Close">×</button>
      </div>
      <div class="seg-bar"><div class="seg-group"><span class="seg-lbl">Show</span>${scopeBtns}</div></div>
      ${table(['Rank', 'ESA / Service Centre', 'Submitted Cancel Calls', 'Approved Cancellations', 'Trend'], previewRows)}
      <div class="nu card" style="padding:10px 14px;margin:12px 0 8px;background:#fef2f2;border:1px solid #fecaca">
        <b style="color:#b91c1c">High cancellation activity</b> can impact your service performance and ranking. Please take necessary action to reduce avoidable cancellations and improve service quality.
      </div>
      <div style="text-align:center;margin-bottom:12px">
        <span class="pill" style="background:#fef08a;color:#1e293b;border:1px solid #fde047;font-weight:700">Reduce Avoidable Cancellations. Protect Your Service Rank!</span>
      </div>
      <div class="acts" style="margin-top:12px;justify-content:flex-end;flex-wrap:wrap">
        <button type="button" class="btn sm pri" id="rk_btn_png">${ico('download', 14)} Download PNG</button>
        <button type="button" class="btn sm" id="rk_btn_xlsx">${ico('spreadsheet', 14)} Download Excel</button>
        <button type="button" class="btn sm ok" id="rk_btn_wa">WhatsApp Share</button>
        <button type="button" class="btn sm" id="rk_btn_tg">Telegram Share</button>
        <button type="button" class="btn sm" id="rk_btn_copy">Copy Text</button>
      </div>
    `, 'lg');

    document.querySelectorAll('[data-rk-scope]').forEach(b => {
      b.onclick = () => { limit = b.dataset.rkScope; renderShare(); };
    });

    if ($('#rk_btn_png')) {
      $('#rk_btn_png').onclick = () => {
        const dataUrl = renderRankingCanvasPng(list, dateLabel, grandTotal);
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `cancellation_ranking_${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
        toast('PNG report downloaded — ready to share on WhatsApp or Telegram');
      };
    }
    if ($('#rk_btn_wa')) {
      $('#rk_btn_wa').onclick = () => {
        window.open('https://wa.me/?text=' + encodeURIComponent(reportText), '_blank', 'noopener');
      };
    }
    if ($('#rk_btn_tg')) {
      $('#rk_btn_tg').onclick = () => {
        window.open('https://t.me/share/url?url=&text=' + encodeURIComponent(reportText), '_blank', 'noopener');
      };
    }
    if ($('#rk_btn_copy')) {
      $('#rk_btn_copy').onclick = async () => {
        try {
          await navigator.clipboard.writeText(reportText);
          toast('Report copied to clipboard');
        } catch {
          toast('Could not copy automatically', true);
        }
      };
    }
    if ($('#rk_btn_xlsx')) {
      $('#rk_btn_xlsx').onclick = async () => {
        if (!await ensureXLSX()) return toast('Could not load Excel library', true);
        const out = list.map(x => ({
          Rank: x.rank,
          'ESA / Service Centre': x.name,
          'Submitted Cancel Calls': x.total,
          'Approved Cancellations': x.Approved,
          Trend: x.trendLabel || '—',
          Period: dateLabel
        }));
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(out);
        XLSX.utils.book_append_sheet(wb, ws, 'Cancellation Ranking');
        XLSX.writeFile(wb, `cancellation_ranking_${new Date().toISOString().slice(0, 10)}.xlsx`);
        toast('Excel report downloaded');
      };
    }
  };
  renderShare();
}

async function loadStorageStats() {
  const s = await admin('storage');
  if (s && $('#adm_storage_grid')) {
    const mb = typeof s.db_bytes === 'number' ? (s.db_bytes / 1048576).toFixed(1) : (s.db_bytes ? (Number(s.db_bytes) / 1048576).toFixed(1) : '—');
    $('#adm_storage_grid').innerHTML = `
      ${statCard('db', 'Database Size', `${mb} <small style="font-size:1rem">MB</small>`)}
      ${statCard('', 'Total Calls', s.calls ?? '—')}
      ${statCard('notes', 'Notifications', s.notes ?? '—')}
      ${statCard('sessions', 'Active Sessions', s.sessions ?? '—')}
    `;
  }
}

/* ---------- Super Admin Backup & Restore Management ---------- */
async function backupEdge(action, payload = {}, quiet = false) {
  try {
    const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/cc-backup`, {
      method: 'POST',
      headers: {
        apikey: CONFIG.SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ t: T, action, ...payload })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) {
      if (!quiet) toast(data?.error || `Backup service error (${res.status})`, true);
      return null;
    }
    return data;
  } catch (e) {
    if (!quiet) toast('Could not reach cc-backup Edge Function. Ensure it is deployed.', true);
    return { _unreachable: true };
  }
}

async function ensureJSZip() {
  if (window.JSZip) return true;
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  return !!window.JSZip;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function buildLocalBackupZip(contents = 'full', prefix = 'CCMS_Backup') {
  if (!await ensureJSZip()) { toast('Could not load ZIP library', true); return null; }
  const exp = await call('api_backup_export');
  if (!exp || exp.error) return null;

  const dataJson = JSON.stringify(exp.tables || {}, null, 2);
  const checksum = await sha256Hex(dataJson);
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const pad = n => String(n).padStart(2, '0');
  const stamp = `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}_${pad(ist.getUTCHours())}-${pad(ist.getUTCMinutes())}-${pad(ist.getUTCSeconds())}`;
  const filename = `${prefix}_${stamp}.zip`;

  const counts = {};
  Object.entries(exp.tables || {}).forEach(([k, v]) => { counts[k] = Array.isArray(v) ? v.length : 0; });

  const manifest = {
    app: 'Cancel Call Management System',
    format_version: '1.0',
    backup_type: contents,
    created_at: new Date().toISOString(),
    supabase_url: CONFIG.SUPABASE_URL,
    filename,
    data_sha256: checksum,
    table_counts: counts,
    excluded_for_security: ['staff.password_hash', 'sessions', 'cc_config (secrets/tokens)', 'SUPABASE_SERVICE_ROLE_KEY']
  };

  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('database/data.json', dataJson);

  if (contents === 'full') {
    const sch = exp.schema || {};
    const lines = [
      '-- Cancel Call Management System — Live Schema Snapshot',
      `-- Exported at: ${manifest.created_at}`,
      `-- Source project: ${CONFIG.SUPABASE_URL}`,
      ''
    ];
    if (Array.isArray(sch.extensions)) { lines.push('-- EXTENSIONS'); sch.extensions.forEach(x => lines.push(`create extension if not exists ${x};`)); lines.push(''); }
    if (Array.isArray(sch.indexes)) { lines.push('-- INDEXES'); sch.indexes.forEach(x => lines.push(`${x};`)); lines.push(''); }
    if (Array.isArray(sch.functions)) { lines.push('-- FUNCTIONS'); sch.functions.forEach(x => lines.push(`${x};\n`)); }
    if (Array.isArray(sch.triggers)) { lines.push('-- TRIGGERS'); sch.triggers.forEach(x => lines.push(`${x};`)); lines.push(''); }
    if (Array.isArray(sch.policies)) { lines.push('-- RLS POLICIES'); lines.push(JSON.stringify(sch.policies, null, 2)); }
    zip.file('database/schema_snapshot.sql', lines.join('\n'));
    zip.file('config/config.template.js', `/* Sanitized template */\nwindow.CONFIG = {\n  SUPABASE_URL: '${CONFIG.SUPABASE_URL}',\n  SUPABASE_KEY: '<YOUR_SUPABASE_PUBLISHABLE_KEY>'\n};\n`);
  }
  zip.file('README_RESTORE.md', `# Backup & Restore Guide\n\n- Created: ${manifest.created_at}\n- Source: ${CONFIG.SUPABASE_URL}\n- SHA-256: ${checksum}\n`);

  const zipB64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const size = Math.floor(zipB64.length * 0.75);
  return { ok: true, filename, size, manifest, zip_b64: zipB64, local_fallback: true };
}

function downloadBase64Zip(b64, filename) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fmtBytes(n) {
  const v = Number(n || 0);
  if (v < 1024) return v + ' B';
  if (v < 1048576) return (v / 1024).toFixed(1) + ' KB';
  return (v / 1048576).toFixed(2) + ' MB';
}

function renderBackupDashboard() {
  const connected = !!driveState?.connected;
  const folder = driveState?.folder;
  const sched = backupSched || { enabled: false, frequency: 'daily', time_ist: '02:00', destination: 'gdrive', contents: 'full', retention_days: 30 };

  const historyRows = connected
    ? (driveFiles || []).map(f => `
        <tr>
          <td><b>${esc(f.name)}</b><div class="mu small">${esc(f.path || '')}</div></td>
          <td>${ft(f.createdTime)}</td>
          <td>${fmtBytes(f.size)}</td>
          <td><span class="pill ok">Verified on Drive</span></td>
          <td class="acts">
            ${btn('bk_drive_dl', 'Download', f.id)}
            ${btn('bk_restore_drive', 'Restore', f.id, 'pri')}
            ${btn('bk_drive_del', 'Delete', f.id, 'no')}
          </td>
        </tr>`).join('')
    : (localBackups || []).map(b => `
        <tr>
          <td><b>${esc(b.filename)}</b><div class="mu small">Local browser download (this session)</div></td>
          <td>${ft(b.at)}</td>
          <td>${fmtBytes(b.size)}</td>
          <td><span class="chip">Local Only</span></td>
          <td class="acts">
            <button type="button" class="btn sm" onclick="downloadBase64Zip('${b.zip_b64}', '${esc(b.filename)}')">Download Again</button>
          </td>
        </tr>`).join('');

  return `
    ${driveState?._unreachable ? `
      <div class="nu card" style="border-left:4px solid var(--wn);padding:12px 16px">
        <b>Edge Function Not Deployed (<code>cc-backup</code>)</b>
        <p class="mu small" style="margin:4px 0 0">Google Drive OAuth, Cloud History, and Server Auto-Backup require deploying <code>supabase/functions/cc-backup</code>. <b>Download Backup (.zip)</b> and <b>Local .zip Restore</b> work directly via the database in the meantime.</p>
      </div>` : ''}
    <div class="nu card">
      <div class="row">
        <div>
          <h2>Google Drive Connection</h2>
          <p class="mu small" style="margin:4px 0 0">Authorize Google Drive via secure OAuth 2.0. Backups are organized under <code>Cancel_Call_Management_Backups/Year/Month/</code>.</p>
        </div>
        <span class="pill ${connected ? 'ok' : 'er'}">${connected ? 'Connected' : 'Disconnected'}</span>
      </div>
      <div class="row" style="margin-top:14px;gap:12px;flex-wrap:wrap">
        <div class="mu small">
          ${connected
      ? `Account: <b>${esc(driveState.email || 'Connected')}</b> · Folder: <b>${esc(folder?.name || 'Cancel_Call_Management_Backups')}</b>`
      : 'No Google Drive account connected yet.'}
        </div>
        <div class="acts" style="margin-left:auto">
          ${connected
      ? `${folder?.webViewLink ? `<a class="btn sm" href="${esc(folder.webViewLink)}" target="_blank" rel="noopener">Open in Drive</a>` : ''}
               <button type="button" class="btn sm" data-act="bk_drive_test">${ico('refresh', 14)} Test Connection</button>
               <button type="button" class="btn sm no" data-act="bk_drive_disconnect">Disconnect</button>`
      : `<button type="button" class="btn sm pri" data-act="bk_drive_connect">${ico('link', 14)} Connect Google Drive</button>`}
        </div>
      </div>
    </div>

    <div class="nu card">
      <div class="row">
        <div>
          <h2>Manual &amp; Download Backup</h2>
          <p class="mu small" style="margin:4px 0 0">Includes live database tables, live SQL functions/triggers/indexes/RLS policies, sanitized config template, and restore guide. Secrets are never included.</p>
        </div>
      </div>
      <div class="row" style="margin-top:14px;gap:12px;flex-wrap:wrap">
        <select id="bk_manual_contents" style="max-width:260px">
          <option value="full">Complete Backup (DB + Schema + Config)</option>
          <option value="db_only">Database Records Only (data.json)</option>
        </select>
        <div class="acts">
          <button type="button" class="btn pri" id="btn_bk_now" data-act="bk_manual_now" ${backupBusy ? 'disabled' : ''}>${ico('upload', 14)} Create Backup Now</button>
          <button type="button" class="btn" id="btn_bk_dl" data-act="bk_download_only" ${backupBusy ? 'disabled' : ''}>${ico('download', 14)} Download Backup (.zip)</button>
        </div>
      </div>
      <div id="bk_manual_prog" class="mu small" style="margin-top:10px"></div>
    </div>

    <div class="nu card">
      <div class="row">
        <div>
          <h2>Auto Backup Schedule</h2>
          <p class="mu small" style="margin:4px 0 0">Runs server-side via the <code>cc-backup</code> Edge Function (does not require browser to be open).</p>
        </div>
        <span class="pill ${sched.enabled ? 'ok' : 'locked'}">${sched.enabled ? 'Enabled' : 'Disabled'}</span>
      </div>
      <div class="frm" style="margin-top:14px">
        <div>
          <label class="l">Auto Backup</label>
          <select id="bk_auto_en">
            <option value="false" ${!sched.enabled ? 'selected' : ''}>Disabled</option>
            <option value="true" ${sched.enabled ? 'selected' : ''}>Enabled</option>
          </select>
        </div>
        <div>
          <label class="l">Frequency</label>
          <select id="bk_auto_freq">
            <option value="daily" ${sched.frequency === 'daily' ? 'selected' : ''}>Daily</option>
            <option value="weekly" ${sched.frequency === 'weekly' ? 'selected' : ''}>Weekly</option>
            <option value="monthly" ${sched.frequency === 'monthly' ? 'selected' : ''}>Monthly</option>
          </select>
        </div>
        <div>
          <label class="l">Backup Time (IST)</label>
          <input type="time" id="bk_auto_time" value="${esc(sched.time_ist || '02:00')}">
        </div>
        <div>
          <label class="l">Contents</label>
          <select id="bk_auto_cont">
            <option value="full" ${sched.contents === 'full' ? 'selected' : ''}>Complete Backup</option>
            <option value="db_only" ${sched.contents === 'db_only' ? 'selected' : ''}>Database Only</option>
          </select>
        </div>
        <div>
          <label class="l">Retention (Days)</label>
          <input type="number" id="bk_auto_ret" min="1" max="365" value="${Number(sched.retention_days || 30)}">
        </div>
        <div style="display:flex;align-items:flex-end">
          <button type="button" class="btn pri" data-act="bk_sched_save">Save Schedule</button>
        </div>
      </div>
      <div class="acts" style="margin-top:10px;gap:16px;flex-wrap:wrap">
        <span class="mu small">Latest Backup: <b>${sched.last_run_at ? ft(sched.last_run_at) + ' (' + esc(sched.last_status || 'ok') + ')' : 'Never'}</b></span>
        <span class="mu small">Next Scheduled: <b>${sched.next_run_at ? ft(sched.next_run_at) : '—'}</b></span>
        ${connected ? `<button type="button" class="btn sm" data-act="bk_drive_cleanup">${ico('trash', 13)} Clean Up Older Than ${Number(sched.retention_days || 30)}d</button>` : ''}
      </div>
    </div>

    <div class="nu card">
      <div class="row">
        <div>
          <h2>Backup History ${connected ? '(Google Drive)' : '(Local Session)'}</h2>
          <p class="mu small" style="margin:4px 0 0">${connected ? 'Read directly from Google Drive — zero database storage used.' : 'Connect Google Drive to view cloud backup history.'}</p>
        </div>
        ${connected ? `<button type="button" class="btn sm" data-act="bk_history_refresh">${ico('refresh', 14)} Refresh</button>` : ''}
      </div>
      ${historyRows
      ? table(['Filename & Path', 'Date', 'Size', 'Status', 'Actions'], historyRows)
      : empty(connected ? 'No backups found in Google Drive folder yet.' : 'No local backups created in this session.')}
    </div>

    <div class="nu card">
      <div class="row">
        <div>
          <h2>Restore Backup</h2>
          <p class="mu small" style="margin:4px 0 0">Select a Drive backup above or upload a local <code>.zip</code> backup to inspect integrity, preview counts, create a safety backup, and restore.</p>
        </div>
        <label class="btn sm" style="cursor:pointer">
          ${ico('folder', 14)} Inspect Local .zip
          <input type="file" id="bk_restore_file" accept=".zip" style="display:none">
        </label>
      </div>
    </div>`;
}

async function loadBackupDashboard() {
  const [sched, st] = await Promise.all([
    call('api_backup_schedule_get', {}, true),
    backupEdge('drive_status', {}, true)
  ]);
  if (sched && !sched.error) backupSched = sched;
  if (st) driveState = st;
  if (driveState?.connected) {
    const hist = await backupEdge('drive_history', {}, true);
    if (hist?.files) driveFiles = hist.files;
  } else {
    driveFiles = [];
  }
  if (tab === 'manage' && adminTab === 'system' && systemSubTab === 'backup') {
    const sysNav = `
      <div class="tabs" style="margin-bottom:16px">
        <button type="button" class="btn sm" data-act="adm_sys_tab" data-id="storage">${ico('settings', 14)} Storage &amp; Cleanup</button>
        <button type="button" class="btn sm on" data-act="adm_sys_tab" data-id="backup">${ico('download', 14)} Backup &amp; Restore</button>
      </div>`;
    if ($('#adm_view')) $('#adm_view').innerHTML = sysNav + renderBackupDashboard();
    bindBackupEvents();
  }
}

function bindBackupEvents() {
  const inp = $('#bk_restore_file');
  if (inp) {
    inp.onchange = async () => {
      const f = inp.files?.[0];
      inp.value = '';
      if (!f) return;
      const buf = await f.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await inspectAndConfirmRestore({ zip_b64: btoa(bin), label: f.name });
    };
  }
}

async function inspectAndConfirmRestore({ file_id, zip_b64, label }) {
  toast('Inspecting backup archive & verifying SHA-256…');
  let res = await backupEdge('restore_inspect', file_id ? { file_id } : { zip_b64 }, true);
  let localTables = null;
  if ((!res || res._unreachable) && zip_b64) {
    if (!await ensureJSZip()) return toast('Could not load ZIP library', true);
    const zip = await JSZip.loadAsync(zip_b64, { base64: true });
    const manifestTxt = await zip.file('manifest.json')?.async('string');
    const dataTxt = await zip.file('database/data.json')?.async('string');
    if (!manifestTxt || !dataTxt) return toast('Invalid backup archive: missing manifest.json or database/data.json', true);
    const manifest = JSON.parse(manifestTxt);
    const actualHash = await sha256Hex(dataTxt);
    if (manifest.data_sha256 && manifest.data_sha256 !== actualHash) {
      return toast('Backup integrity check failed (SHA-256 mismatch)', true);
    }
    localTables = JSON.parse(dataTxt);
    const preview = await call('api_backup_restore_preview', { p_tables: localTables });
    if (!preview) return;
    res = {
      ok: true,
      integrity_ok: true,
      same_project: manifest.supabase_url === CONFIG.SUPABASE_URL,
      target_project: CONFIG.SUPABASE_URL,
      manifest,
      preview
    };
  } else if (!res || res._unreachable) {
    return toast('Could not reach cc-backup Edge Function. Deploy cc-backup to inspect Drive backups.', true);
  }
  const bc = res.preview?.backup_counts || {};
  const cc = res.preview?.current_counts || {};
  modal(`
    <div class="row" style="margin-bottom:10px">
      <h2>Restore Preview: ${esc(label || res.manifest?.filename || 'Backup')}</h2>
      <button type="button" class="modal-x" data-act="close" aria-label="Close">×</button>
    </div>
    <div class="summary-bar" style="flex-direction:column;gap:6px;margin-bottom:14px">
      <div>Integrity (SHA-256): <b style="color:var(--ok)">Verified</b></div>
      <div>Source Project: <code>${esc(res.manifest?.supabase_url || '—')}</code></div>
      <div>Target Project: <code>${esc(res.target_project || CONFIG.SUPABASE_URL)}</code> ${res.same_project ? '<span class="pill ok">Same Project</span>' : '<span class="pill pending-req">Different Project</span>'}</div>
    </div>
    ${table(['Table', 'Backup Rows', 'Current DB Rows'], [
    ['Companies', bc.companies ?? 0, cc.companies ?? 0],
    ['L-Codes', bc.lcodes ?? 0, cc.lcodes ?? 0],
    ['SDE Mappings', bc.sde_companies ?? 0, cc.sde_companies ?? 0],
    ['Cancel Calls', bc.cancel_calls ?? 0, cc.cancel_calls ?? 0],
    ['BM Permissions', bc.bm_permissions ?? 0, cc.bm_permissions ?? 0]
  ].map(([t, b, c]) => `<tr><td><b>${t}</b></td><td>${b}</td><td>${c}</td></tr>`).join(''))}
    <div class="nu card" style="padding:10px 14px;margin:14px 0;border-left:4px solid var(--er)">
      <b>Warning:</b> Restoring will upsert matching records in the target database. An automatic <b>Safety Backup</b> will be created first before any changes are applied.
    </div>
    <div class="row" style="justify-content:flex-end;gap:10px">
      <button type="button" class="btn" data-act="close">Cancel</button>
      <button type="button" class="btn pri" id="btn_do_restore">Create Safety Backup &amp; Restore</button>
    </div>
  `, 'lg');

  const goBtn = $('#btn_do_restore');
  if (goBtn) {
    goBtn.onclick = async () => {
      if (!await ask('Confirm restore? A safety backup will be created first, then the backup records will be applied.', { ok: 'Restore Now' })) return;
      goBtn.disabled = true;
      goBtn.textContent = 'Creating Safety Backup & Restoring…';
      let applied = null;
      if (localTables) {
        const safety = await buildLocalBackupZip('full', 'CCMS_SafetyBackup_BeforeRestore');
        if (safety?.zip_b64) downloadBase64Zip(safety.zip_b64, safety.filename);
        const r = await call('api_backup_restore_apply', { p_tables: localTables, p_confirm: 'RESTORE_CONFIRMED' });
        if (r && !r.error) applied = { safety_backup: safety?.filename || 'Downloaded locally', applied: r };
      } else {
        applied = await backupEdge('restore_apply', {
          ...(file_id ? { file_id } : { zip_b64 }),
          confirm: 'RESTORE_CONFIRMED'
        });
      }
      if (!applied || applied._unreachable) {
        goBtn.disabled = false;
        goBtn.textContent = 'Create Safety Backup & Restore';
        return;
      }
      document.querySelectorAll('.ov').forEach(el => el.remove());
      toast(`Restore complete! Safety backup: ${applied.safety_backup}`);
      O = await call('api_options') || O;
      loadBackupDashboard();
    };
  }
}

function renderBmAccess() {
  const perms = (bmPermsData?.permissions || O.bm_perms || []);
  const reqs = bmPermsData?.requests || [];
  const pendingByKey = new Set(reqs.filter(r => r.status === 'Pending').map(r => r.permission_key));
  const cats = [...new Set(perms.map(p => p.category))];
  const q = (adminPermQ || '').toLowerCase().trim();

  const filtered = perms.filter(p => {
    if (adminPermCat && p.category !== adminPermCat) return false;
    if (q && !(p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q) || p.key.toLowerCase().includes(q))) return false;
    return true;
  });

  const grouped = new Map();
  filtered.forEach(p => {
    if (!grouped.has(p.category)) grouped.set(p.category, []);
    grouped.get(p.category).push(p);
  });

  const groupsHtml = [...grouped.entries()].map(([cat, list]) => `
    <div class="perm-group">
      <div class="perm-group-head">
        <span>${esc(cat)}</span>
        <span class="mu small">${list.length} ${list.length === 1 ? 'feature' : 'features'}</span>
      </div>
      ${list.map(p => {
    const currentVal = Object.prototype.hasOwnProperty.call(pendingPermChanges, p.key) ? pendingPermChanges[p.key] : !!p.enabled;
    const isLocked = !!p.admin_only || p.key === 'system.storage';
    const hasPending = pendingByKey.has(p.key);
    const statusPill = isLocked
      ? `<span class="pill locked">${ico('lock', 12)} LOCKED - ADMIN ONLY</span>`
      : (currentVal
        ? `<span class="pill ok">Enabled</span>`
        : `<span class="pill er">Disabled</span>`);
    const pendingPill = hasPending ? `<span class="pill pending-req">${ico('clock', 12)} Pending Request</span>` : '';
    const metaTxt = p.updated_at
      ? `Last updated: ${ft(p.updated_at)}${p.updated_by ? ' by ' + esc(p.updated_by) : ''}`
      : 'Default setting';
    return `
          <div class="perm-row">
            <div class="perm-info">
              <div class="perm-title">${esc(p.name)} ${statusPill} ${pendingPill}</div>
              <div class="perm-desc">${esc(p.description || '')}</div>
              <div class="perm-meta">${metaTxt}</div>
            </div>
            <div class="perm-ctrl">
              ${isLocked
        ? `<span class="mu small" style="font-weight:600">Admin Only</span>`
        : `<label class="perm-switch" title="Toggle ${esc(p.name)} for all BM users">
                     <input type="checkbox" data-perm-key="${esc(p.key)}" ${currentVal ? 'checked' : ''}>
                     <span class="perm-slider"></span>
                   </label>`}
            </div>
          </div>`;
  }).join('')}
    </div>
  `).join('');

  const changeCount = Object.keys(pendingPermChanges).length;
  return `
    ${driveState?._unreachable ? `
      <div class="nu card" style="border-left:4px solid var(--wn);padding:12px 16px">
        <b>Edge Function Not Deployed (<code>cc-backup</code>)</b>
        <p class="mu small" style="margin:4px 0 0">Google Drive OAuth, Cloud History, and Server Auto-Backup require deploying <code>supabase/functions/cc-backup</code>. <b>Download Backup (.zip)</b> and <b>Local .zip Restore</b> work directly via the database in the meantime.</p>
      </div>` : ''}
    <div class="nu card">
      <div class="row">
        <div>
          <h2>BM Access Management (Global BM Role)</h2>
          <p class="mu small" style="margin:4px 0 0">Changes apply immediately to <b>all BM users</b> in real time. Storage &amp; System is permanently locked for Super Admin only.</p>
        </div>
      </div>
      <div class="row" style="margin:16px 0 14px 0;gap:10px">
        <input id="adm_perm_q" value="${esc(adminPermQ)}" placeholder="Search permissions…" style="max-width:280px">
        <select id="adm_perm_cat" style="max-width:240px">
          <option value="">All Categories</option>
          ${cats.map(c => `<option value="${esc(c)}" ${adminPermCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </div>
      ${groupsHtml || empty('No permissions match your filter.')}
      ${changeCount ? `
        <div class="perm-save-bar">
          <span><b>${changeCount}</b> unsaved permission ${changeCount === 1 ? 'change' : 'changes'}</span>
          <div class="acts">
            <button type="button" class="btn sm" data-act="bm_perm_discard">Discard</button>
            <button type="button" class="btn sm pri" data-act="bm_perm_save">Save Changes</button>
          </div>
        </div>` : ''}
    </div>`;
}

function bindBmAccessEvents() {
  document.querySelectorAll('input[data-perm-key]').forEach(el => {
    el.onchange = () => {
      const key = el.dataset.permKey;
      const orig = !!(O.bm_perms || []).find(p => p.key === key)?.enabled;
      if (el.checked === orig) delete pendingPermChanges[key];
      else pendingPermChanges[key] = el.checked;
      $('#adm_view').innerHTML = renderBmAccess();
      bindBmAccessEvents();
      if ($('#adm_perm_q')) $('#adm_perm_q').oninput = e => { adminPermQ = e.target.value; $('#adm_view').innerHTML = renderBmAccess(); bindBmAccessEvents(); };
      if ($('#adm_perm_cat')) $('#adm_perm_cat').onchange = e => { adminPermCat = e.target.value; $('#adm_view').innerHTML = renderBmAccess(); bindBmAccessEvents(); };
    };
  });
}

function renderBmRequests() {
  const reqs = bmPermsData?.requests || [];
  const pendingCount = reqs.filter(r => r.status === 'Pending').length;
  const rowsHtml = reqs.map(r => {
    const statusCls = r.status === 'Pending' ? 'Pending' : (r.status === 'Approved' ? 'Approved' : 'Rejected');
    const actions = r.status === 'Pending'
      ? `<div class="acts">
           ${btn('bm_req_approve', 'Approve', r.id, 'ok')}
           ${btn('bm_req_reject', 'Reject', r.id, 'no')}
         </div>`
      : (r.status === 'Approved'
        ? `<div class="acts" style="flex-wrap:wrap;gap:6px">
             ${btn('bm_req_revoke', 'Revoke Approval', r.id, 'no')}
             <span class="mu small">${r.reviewed_at ? ft(r.reviewed_at) : 'Approved'}${r.reviewed_by ? ' by ' + esc(r.reviewed_by) : ''}</span>
           </div>`
        : `<span class="mu small">${r.reviewed_at ? ft(r.reviewed_at) : 'Reviewed'}${r.reviewed_by ? ' by ' + esc(r.reviewed_by) : ''}</span>`);
    return `<tr>
      <td><b>${esc(r.bm_name)}</b><div class="mu small">${esc(r.bm_uid)}</div></td>
      <td><b>${esc(r.permission_name)}</b><div class="mu small">${esc(r.category)}</div></td>
      <td>${r.reason ? esc(r.reason) : '<span class="mu">—</span>'}</td>
      <td>${ft(r.requested_at)}</td>
      <td><span class="bd ${statusCls}">${esc(r.status)}</span></td>
      <td>${actions}</td>
    </tr>`;
  }).join('');

  return `
    ${driveState?._unreachable ? `
      <div class="nu card" style="border-left:4px solid var(--wn);padding:12px 16px">
        <b>Edge Function Not Deployed (<code>cc-backup</code>)</b>
        <p class="mu small" style="margin:4px 0 0">Google Drive OAuth, Cloud History, and Server Auto-Backup require deploying <code>supabase/functions/cc-backup</code>. <b>Download Backup (.zip)</b> and <b>Local .zip Restore</b> work directly via the database in the meantime.</p>
      </div>` : ''}
    <div class="nu card">
      <div class="row">
        <div>
          <h2>BM Permission Requests</h2>
          <p class="mu small" style="margin:4px 0 0">Review access requests from Branch Managers.</p>
        </div>
        <span class="chip">${pendingCount} Pending</span>
      </div>
      <div class="nu card" style="padding:10px 14px;margin:14px 0;border-left:4px solid var(--primary);background:#f8fafc">
        <b>Note:</b> Approving a request enables that permission <b>globally for all BM users</b>, not only the requesting BM. You can change any permission later in <b>BM Access Management</b>.
      </div>
      ${reqs.length
      ? table(['BM Name', 'Requested Feature', 'Reason', 'Request Date', 'Status', 'Actions'], rowsHtml)
      : empty('No BM permission requests yet.')}
    </div>`;
}

async function drawTrend() {
  const r = await call('api_report', { f: F });
  if (!r || !$('#trend')) return;
  const max = Math.max(1, ...r.trend.map(x => x.n));
  $('#trend').innerHTML = r.trend.map(x => `<div title="${fd(x.d)}: ${x.n}">${x.n || ''}<i style="height:${x.n / max * 70}%"></i><small>${x.d.slice(8)}/${x.d.slice(5, 7)}</small></div>`).join('');
}

function drawCompanies() {
  const q = $('#cq').value.toLowerCase();
  $('#cnt').textContent = O.mine.length + ' selected';
  $('#list').innerHTML = O.companies.filter(c => c.name.toLowerCase().includes(q)).map(c => `<label class="ck"><input type="checkbox" data-co="${c.id}" ${O.mine.includes(c.id) ? 'checked' : ''}><span>${esc(c.name)}</span></label>`).join('') || empty('No companies yet.');
}
function drawBulk() {
  if (!$('#bulk')) return;
  $('#bulk').innerHTML = picked.size ? `<span class="chip">${picked.size} selected</span><span class="acts">${btn('bulkApprove', 'Approve Selected', '', 'ok')} ${btn('bulkReject', 'Reject Selected', '', 'no')}</span>` : '';
}
let respondBusy = false;
async function respond(ids, approve) {
  if (!me || me.role === 'esa') return;
  if (me.role === 'bm' && !hasPerm('calls.respond')) return showPermissionDeniedModal('calls.respond');
  if (respondBusy) return toast('Action in progress, please wait…', true);
  const cleanIds = [...new Set((ids || []).filter(Boolean))];
  if (!cleanIds.length) return;
  let remark = '';
  if (approve) {
    if (!await ask(`Approve ${cleanIds.length > 1 ? cleanIds.length + ' selected Cancel Calls' : 'this Cancel Call'}?`)) return;
  } else if (!(remark = await ask(`Reject ${cleanIds.length > 1 ? cleanIds.length + ' selected Cancel Calls' : 'this Cancel Call'}: enter your remark`, { input: true }))) return;
  respondBusy = true;
  try {
    const r = await call('api_respond', { p_ids: cleanIds, p_approve: approve, p_remark: remark });
    if (!r) return;
    toast(r.done ? `${r.done} updated and ESA notified` : 'Already handled or withdrawn', !r.done);
    picked.clear();
    drawBulk();
    // SDE drilldown: animate leaving cards + Pending ESA -> Approved Calls fly animation
    if (tab === 'calls' && me?.role === 'sde' && $('#sde_drill_list')) {
      const approvedTickets = cleanIds.map(id => rows.find(x => x.id === id)?.ticket_no).filter(Boolean);
      const leaving = cleanIds.map(id => $(`.sde-drill-card[data-call-id="${id}"]`)).filter(Boolean);
      leaving.forEach(el => el.classList.add('sde-card-leaving'));

      if (approve && r.done > 0 && $('#ov_pending_card') && $('#ov_approved_card')) {
        await flyPendingToApproved(r.done, approvedTickets);
      } else if (!approve && r.done > 0 && $('#ov_pending_card') && $('#ov_rejected_card')) {
        await flyPendingToRejected(r.done, approvedTickets);
      } else if (leaving.length) {
        await new Promise(res => setTimeout(res, 340));
      }

      const remaining = rows.filter(x => !cleanIds.includes(x.id));
      const companyName = sdeActiveCompany || null;
      if (companyName && remaining.length > 0) {
        await VIEWS._sdeCallsDrilldown(companyName, { refreshStats: true });
      } else {
        sdeActiveCompany = '';
        await VIEWS._sdeCallsGrouped({ skipFly: true });
      }
    } else {
      load();
    }
  } finally {
    respondBusy = false;
  }
}

/* ---------- notifications ---------- */
const seenLiveNotes = new Set();
const unread = () => notes.filter(n => n.unread).length;
function drawBell() {
  const b = $('#bell');
  if (b) b.innerHTML = `${ico('bell', 14)} Alerts` + (unread() ? `<em>${unread()}</em>` : '');
}
async function fetchNotes() {
  const r = await call('api_notes', {}, true);
  if (!Array.isArray(r)) return;
  notes = r.slice(0, 7);
  const fresh = lastNote === null
    ? []
    : notes.filter(n => n.id > lastNote && !seenLiveNotes.has(n.id));
  lastNote = Math.max(notes[0]?.id || 0, lastNote || 0);
  drawBell();
  if (!fresh.length) return;
  fresh.slice(0, 3).forEach(n => {
    seenLiveNotes.add(n.id);
    toast(n.msg);
    // When Web Push is active in background, the Service Worker displays the system notification.
    try {
      if (!pushOn && document.hidden && Notification.permission === 'granted') {
        new Notification('Cancel Call Management', { body: n.msg, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'cc-' + n.id });
      }
    } catch { /* not supported on this device */ }
  });
  beep();
}

/* Refresh only lists, so typing in a form is never lost */
async function refreshCalls() {
  if (tab === 'records') await Promise.all([load(), drawTrend()]);
  else if (tab === 'home' && me?.role === 'esa') {
    const res = await call('api_calls', { f: {}, p_limit: 1, p_offset: 0 }, true);
    if (res && $('#stats')) await updateOverviewStats($('#stats'), res.counts, { role: 'esa', clickableRejected: true });
  } else if (tab === 'calls' && me?.role === 'sde') {
    if ($('#sde_drill_list') && sdeActiveCompany) await VIEWS._sdeCallsDrilldown(sdeActiveCompany, { refreshStats: true });
    else await VIEWS._sdeCallsGrouped();
  } else if (tab === 'bm_dashboard' && me?.role === 'bm') {
    await VIEWS.bm_dashboard({ silent: true });
  } else if (tab === 'bm_tree' && me?.role === 'bm') {
    await VIEWS.bm_tree({ silent: true });
  }
  else await load();
}

/* Many pings close together become one refresh, and refreshes never overlap */
const want = { notes: false, calls: false, perms: false };
let queued = null, running = false;
function queue(...what) {
  what.forEach(k => want[k] = true);
  if (!queued && !running) queued = setTimeout(runQueue, 250);
}
async function runQueue() {
  queued = null; running = true;
  const { notes: n, calls: c, perms: p } = want;
  want.notes = want.calls = want.perms = false;
  try {
    if (n) await fetchNotes();
    if (p && me && me.role !== 'esa') {
      O = await call('api_options', {}, true) || O;
      if (me.role === 'bm' || me.role === 'admin') {
        const availableTabs = tabsFor().map(t => t[0]);
        if (!availableTabs.includes(tab)) tab = availableTabs[0];
        shell();
        if (VIEWS[tab]) await VIEWS[tab]();
      }
    }
    if (c) await refreshCalls();
  } finally {
    running = false;
    if (want.notes || want.calls || want.perms) queue();
  }
}

/* ---------- Supabase Realtime (WebSocket) ---------- */
let realtime = null;
const joined = new Set();
const rtChannels = new Map();
const isLive = () => !!realtime && Array.isArray(me?.topics) && me.topics.length > 0 && me.topics.every(t => joined.has(t));
const loadScript = src => new Promise(done => {
  const s = document.createElement('script');
  s.src = src; s.onload = s.onerror = done;
  document.head.append(s);
});
function syncRealtime() {
  if (!realtime || !Array.isArray(me?.topics)) return;
  const desired = new Set(me.topics);
  for (const [topic, ch] of rtChannels.entries()) {
    if (!desired.has(topic)) {
      try { realtime.removeChannel(ch); } catch { /* ignore */ }
      rtChannels.delete(topic);
      joined.delete(topic);
    }
  }
  desired.forEach(topic => {
    if (rtChannels.has(topic)) return;
    // Pings carry no sensitive data; records are fetched via signed-in RPCs.
    const ch = realtime.channel(topic)
      .on('broadcast', { event: 'note' }, () => queue('notes'))
      .on('broadcast', { event: 'calls' }, () => queue('calls'))
      .on('broadcast', { event: 'perms' }, () => queue('perms'))
      .subscribe(status => {
        if (status === 'SUBSCRIBED') {
          joined.add(topic);
          queue('notes', 'calls');
        } else {
          joined.delete(topic);
        }
      });
    rtChannels.set(topic, ch);
  });
}
async function connectRealtime() {
  if (!Array.isArray(me?.topics) || !me.topics.length) return;
  if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js');
  if (!window.supabase) return; // the 20s fallback keeps working
  if (!realtime) {
    realtime = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  syncRealtime();
}

/* ---------- Web Push (works with the tab closed) ---------- */
let pushOn = false;
let swListenerBound = false;
const pushSupported = () => location.protocol.startsWith('http') && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function b64ToU8(b64) {
  return Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
function sameKey(a, b) {
  if (!a || !b) return false;
  const u8 = new Uint8Array(a);
  return u8.length === b.length && u8.every((v, i) => v === b[i]);
}
async function enablePush(ask) {
  if (!pushSupported() || !me?.vapid) return false;
  try {
    if (!swListenerBound) {
      swListenerBound = true;
      navigator.serviceWorker.addEventListener('message', e => {
        if (e.data?.type === 'cc_push') queue('notes', 'calls');
      });
    }
    if (ask && await Notification.requestPermission() !== 'granted') return false;
    if (Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    const key = b64ToU8(me.vapid);
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey && !sameKey(sub.options.applicationServerKey, key)) {
      await call('api_push', { p_sub: sub.toJSON(), p_on: false }, true);
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    pushOn = !!await call('api_push', { p_sub: sub.toJSON(), p_on: true }, true);
  } catch { pushOn = false; }
  return pushOn;
}
async function disablePush() {
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
    if (sub) { await call('api_push', { p_sub: sub.toJSON(), p_on: false }, true); await sub.unsubscribe(); }
  } catch { /* nothing to remove */ }
  pushOn = false;
}

let audioCtx = null;
function unlockAudio() {
  try {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
  } catch { /* audio unavailable */ }
}
document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('keydown', unlockAudio, { passive: true });

function beep() {
  try {
    if (!audioCtx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new AC();
    if (audioCtx.state === 'suspended') {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      audioCtx.resume().catch(() => { });
    }
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, now);
    o.frequency.setValueAtTime(1174.66, now + 0.09);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    o.connect(g).connect(audioCtx.destination);
    o.start(now);
    o.stop(now + 0.23);
  } catch { /* sound blocked */ }
}
async function showNotes() {
  const perm = 'Notification' in window ? Notification.permission : 'denied';
  const canAsk = 'Notification' in window && perm !== 'denied' && (perm === 'default' || (me && me.vapid && pushSupported() && !pushOn));
  const statusChip = pushOn
    ? '<span class="chip Approved">Desktop Alerts On</span>'
    : (perm === 'denied' ? '<span class="chip Rejected">Alerts Blocked</span>' : '');

  const notesList = (Array.isArray(notes) ? notes : []).slice(0, 7);
  const notesHtml = notesList.length
    ? `<div class="notes-feed">
        ${notesList.map(n => `
          <div class="note-card ${n.unread ? 'new' : ''}">
            <div class="note-icon">${ico('bell', 18)}</div>
            <div class="note-content">
              <div class="note-msg">${esc(n.msg || 'Notification')}</div>
              <div class="note-time">${ft(n.at)}</div>
            </div>
            ${n.unread ? '<span class="note-badge">New</span>' : ''}
          </div>
        `).join('')}
      </div>`
    : `<div class="empty-notes">
        <div class="empty-icon">${ico('bell', 44)}</div>
        <h3>No Notifications Yet</h3>
        <p class="mu small">You're all caught up! New alerts and cancel call updates will appear here.</p>
      </div>`;

  modal(`
    <div class="notes-header">
      <div class="notes-title-box">
        <h2>Notifications</h2>
        <span class="chip">${notesList.length} ${notesList.length === 1 ? 'alert' : 'alerts'}</span>
      </div>
      <div class="notes-header-acts">
        ${canAsk ? btn('allow', `${ico('bell', 14)} Enable Desktop Alerts`, '', 'pri sm') : statusChip}
        <button type="button" class="modal-x" data-act="close" aria-label="Close notifications">×</button>
      </div>
    </div>
    ${notesHtml}
  `, 'notes-modal');

  try {
    if (unread() && notesList[0]?.id) {
      await call('api_notes_seen', { p_id: notesList[0].id }, true);
    }
    notesList.forEach(n => n.unread = false);
    drawBell();
  } catch (err) {
    console.warn('api_notes_seen:', err);
  }
}

/* ---------- admin actions ---------- */
function refreshAdminView() {
  if (tab === 'manage') VIEWS.manage();
  else if (tab === 'dir') VIEWS.dir();
}

async function manage(action, d, done = 'Saved') {
  const r = await admin(action, d);
  if (!r) return false;
  document.querySelectorAll('.ov').forEach(el => el.remove());
  toast(action === 'cleanup' ? r.deleted + ' old records deleted' : done);
  O = await call('api_options') || O;
  refreshAdminView();
  return true;
}

/* ---------- events ---------- */
const ACTIONS = {
  tab: id => { $('#app_shell')?.classList.remove('sb-open'); go(id); },
  sb_collapse: () => {
    sidebarCollapsed = !sidebarCollapsed;
    $('#app_shell')?.classList.toggle('collapsed', sidebarCollapsed);
    try { localStorage.setItem('cc_sb_col', sidebarCollapsed ? '1' : '0'); } catch { /* ignore */ }
  },
  sb_open: () => $('#app_shell')?.classList.add('sb-open'),
  sb_close: () => $('#app_shell')?.classList.remove('sb-open'),
  ov_toggle_pending: () => {
    ovPendingExpanded = !ovPendingExpanded;
    const el = $('#stats') || $('#sde_stats');
    if (el && ovLastData) el.innerHTML = renderOverviewCards(ovLastData);
  },
  ov_rejected_filter: async () => {
    if (tab === 'home' && me?.role === 'esa') {
      await go('mycalls');
      F.status = 'Rejected';
      load();
    } else if (tab === 'mycalls' || tab === 'records') {
      F.status = 'Rejected';
      page = 0;
      load();
    } else if (me?.role === 'sde') {
      go('sde_analytics');
    }
  },
  logout: async () => {
    const loginPage = me?.role === 'esa' ? 'index.html' : 'staff.html';
    await disablePush();
    await call('api_logout', {}, true);
    store.clear();
    if ($('#app')) $('#app').innerHTML = '';
    location.replace(loginPage);
  },
  close: (id, el) => el.closest('.ov').remove(),
  notes: showNotes,
  allow: async (id, el) => {
    el.remove();
    if (me?.vapid && pushSupported()) {
      const ok = await enablePush(true);
      toast(ok ? 'Alerts are on, even when this tab is closed' : 'Could not turn on push alerts', !ok);
    } else if ('Notification' in window) {
      const p = await Notification.requestPermission();
      toast(p === 'granted' ? 'Desktop browser alerts enabled' : 'Desktop alerts permission not granted', p !== 'granted');
    }
  },
  status: id => { F.status = id; page = 0; load(); },
  esa_status: id => {
    F.status = id; page = 0;
    VIEWS.mycalls();
  },
  esa_day: id => {
    F.from = '';
    F.to = '';
    F._dayFilter = id || '';
    page = 0;
    VIEWS.mycalls();
  },
  page: id => { page = +id; picked.clear(); load(); },
  reset: () => go(tab),
  detail,
  ov_list: kind => {
    const items = ovListCache[kind] || [];
    const title = kind === 'pending' ? 'Pending Approval' : 'Approved Calls';
    const isSde = me?.role === 'sde';
    const body = items.length
      ? (isSde
        ? table(['ESA Name', kind === 'pending' ? 'Pending Calls' : 'Approved Calls'], items.map(g => `<tr><td><b>${esc(g.name)}</b></td><td><b>${g.count}</b></td></tr>`).join(''))
        : table(['Customer Name', 'Mobile Number', 'Ticket Number', 'ESA'], items.map(x => `<tr class="cl" data-act="detail" data-id="${esc(x.id)}"><td><b>${esc(x.customer_name || '—')}</b></td><td>${esc(x.mobile_no || '—')}</td><td>${esc(x.ticket_no)}</td><td>${esc(x.company || '—')}</td></tr>`).join('')))
      : empty('No records found.');
    modal(`<h2>${title} (${items.length})</h2>${body}`, 'lg');
  },
  call_edit: id => {
    if (me?.role === 'bm' && !hasPerm('calls.edit')) return showPermissionDeniedModal('calls.edit');
    const x = rows.find(r => r.id === id);
    if (!x) return;
    const lcOpts = (O.lcodes || []).map(l => `<option value="${esc(l.id)}" ${l.id === x.lcode_id ? 'selected' : ''}>${esc(l.lcode)} — ${esc(l.company)}</option>`).join('');
    modal(`<h2>Edit Cancel Call (${esc(x.ticket_no)})</h2>
      <form class="frm" id="call_edit_form">
        <div><label class="l" for="ce_tk">Ticket Number *</label><input id="ce_tk" value="${esc(x.ticket_no)}" required minlength="7" maxlength="40" autocapitalize="characters"></div>
        <div><label class="l" for="ce_cust">Customer Name</label><input id="ce_cust" value="${esc(x.customer_name || '')}" maxlength="100"></div>
        <div><label class="l" for="ce_mob">Mobile Number</label><input id="ce_mob" type="tel" value="${esc(x.mobile_no || '')}" maxlength="20"></div>
        <div><label class="l" for="ce_date">Created Date *</label><input id="ce_date" type="date" value="${esc((x.created_date || '').slice(0, 10))}" required></div>
        <div><label class="l" for="ce_lc">L-Code / ESA</label><select id="ce_lc"><option value="">Keep Current (${esc(x.lcode)})</option>${lcOpts}</select></div>
        <div><label class="l" for="ce_st">Status</label><select id="ce_st">
          <option value="Pending" ${x.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="Approved" ${x.status === 'Approved' ? 'selected' : ''}>Approved</option>
          <option value="Rejected" ${x.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
        </select></div>
        <div><label class="l" for="ce_urg">Priority</label><select id="ce_urg">
          <option value="false" ${!x.urgent ? 'selected' : ''}>Normal</option>
          <option value="true" ${x.urgent ? 'selected' : ''}>Urgent</option>
        </select></div>
        <div class="full"><label class="l" for="ce_rem">ESA Remarks *</label><textarea id="ce_rem" rows="2" required maxlength="500">${esc(x.remarks || '')}</textarea></div>
        <div class="full"><label class="l" for="ce_resp">Response Remark</label><textarea id="ce_resp" rows="2" maxlength="500">${esc(x.response_remark || '')}</textarea></div>
        <div class="full row" style="justify-content:flex-end;gap:10px;margin-top:8px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button type="submit" class="btn pri">Save Changes</button>
        </div>
      </form>`);
    $('#call_edit_form').onsubmit = async e => {
      e.preventDefault();
      const b = $('#call_edit_form button[type=submit]');
      b.disabled = true;
      const r = await call('api_call_crud', {
        p_action: 'update',
        d: {
          id: x.id,
          ticket_no: $('#ce_tk').value.trim(),
          customer_name: $('#ce_cust').value.trim(),
          mobile_no: $('#ce_mob').value.trim(),
          created_date: $('#ce_date').value,
          lcode_id: $('#ce_lc').value || null,
          status: $('#ce_st').value,
          urgent: $('#ce_urg').value === 'true',
          remarks: $('#ce_rem').value.trim(),
          response_remark: $('#ce_resp').value.trim()
        }
      });
      b.disabled = false;
      if (!r || r.error) return;
      document.querySelectorAll('.ov').forEach(el => el.remove());
      toast('Cancel call updated');
      await Promise.all([load(), ...(tab === 'records' && (me.role === 'admin' || hasPerm('reports.view')) ? [drawTrend()] : [])]);
    };
  },
  call_delete: async id => {
    if (me?.role === 'bm' && !hasPerm('calls.delete')) return showPermissionDeniedModal('calls.delete');
    const x = rows.find(r => r.id === id);
    if (!x) return;
    if (!await ask(`Permanently delete cancel call "${x.ticket_no}" (${x.company})?`, { ok: 'Delete Call' })) return;
    const r = await call('api_call_crud', { p_action: 'delete', d: { id: x.id } });
    if (!r || r.error) return;
    document.querySelectorAll('.ov').forEach(el => el.remove());
    toast('Cancel call deleted');
    await Promise.all([load(), ...(tab === 'records' && (me.role === 'admin' || hasPerm('reports.view')) ? [drawTrend()] : [])]);
  },
  export: exportData,
  bulk_import: openBulkImport,
  esa_export: openEsaExport,
  sample_template: downloadSampleTemplate,
  sde_exp_xlsx: () => doSdeExport('xlsx'),
  sde_exp_csv: () => doSdeExport('csv'),
  sde_co_drilldown: id => { VIEWS._sdeCallsDrilldown(id); },
  sde_co_back: () => { sdeActiveCompany = ''; VIEWS._sdeCallsGrouped({ skipFly: true }); },
  dir_tab: id => { dirTab = id; VIEWS.dir(); },
  open_select_companies: () => {
    modal(`
      <h2>Select ESA</h2>
      <p class="mu small">Check the ESA you want to monitor and manage cancel calls for.</p>
      <div class="row" style="margin:12px 0"><input id="cq" placeholder="Search ESA…" aria-label="Search ESA" style="width:100%"></div>
      <div id="cnt" class="chip" style="margin-bottom:12px"></div>
      <div id="list" style="max-height:360px;overflow-y:auto"></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px">
        <button type="button" class="btn pri" onclick="document.querySelectorAll('.ov').forEach(el=>el.remove());if(tab==='sde_companies')VIEWS.sde_companies();">Done</button>
      </div>
    `);
    drawCompanies();
    if ($('#cq')) $('#cq').oninput = drawCompanies;
  },
  adm_tab: id => {
    if (me?.role !== 'admin' && (id === 'system' || id === 'bm_access' || id === 'bm_requests')) {
      return showPermissionDeniedModal('system.storage');
    }
    adminTab = id;
    VIEWS.manage();
  },
  req_perm: id => showPermissionDeniedModal(id),
  bm_perm_discard: () => {
    pendingPermChanges = {};
    VIEWS.manage();
  },
  bm_perm_save: async () => {
    const keys = Object.keys(pendingPermChanges);
    if (!keys.length) return;
    const disablingImportant = keys.filter(k => pendingPermChanges[k] === false && IMPORTANT_PERMS.has(k));
    if (disablingImportant.length) {
      const names = disablingImportant.map(k => permMeta(k).name).join(', ');
      if (!await ask(`Disable important BM permissions (${names})? All BM users will immediately lose access.`, { ok: 'Confirm Disable' })) return;
    }
    const r = await call('api_bm_permissions_save', { p_changes: pendingPermChanges });
    if (!r || r.error) return;
    pendingPermChanges = {};
    toast('BM permissions updated globally');
    O = await call('api_options') || O;
    VIEWS.manage();
  },
  bm_req_approve: async id => {
    const req = (bmPermsData?.requests || []).find(x => x.id === id);
    const msg = req
      ? `Approve "${req.permission_name}"? This will enable the permission globally for ALL BM users.`
      : 'Approve this permission request? This will enable it globally for all BM users.';
    if (!await ask(msg, { ok: 'Approve Globally' })) return;
    const r = await call('api_bm_permission_review', { p_request_id: id, p_approve: true });
    if (!r || r.error) return;
    toast('Request approved and permission enabled for all BM users');
    O = await call('api_options') || O;
    VIEWS.manage();
  },
  bm_req_reject: async id => {
    if (!await ask('Reject this permission request? Current BM permissions will remain unchanged.', { ok: 'Reject' })) return;
    const r = await call('api_bm_permission_review', { p_request_id: id, p_approve: false });
    if (!r || r.error) return;
    toast('Permission request rejected');
    O = await call('api_options') || O;
    VIEWS.manage();
  },
  bm_req_revoke: async id => {
    const req = (bmPermsData?.requests || []).find(x => x.id === id);
    const msg = req
      ? `Revoke approval for "${req.permission_name}"? This will disable the permission globally for ALL BM users immediately.`
      : 'Revoke this approval? This will disable the permission globally for all BM users.';
    if (!await ask(msg, { ok: 'Revoke Approval' })) return;
    const r = await call('api_bm_permission_revoke', { p_request_id: id });
    if (!r || r.error) return;
    toast('Approval revoked and permission disabled for all BM users');
    O = await call('api_options') || O;
    VIEWS.manage();
  },
  adm_filter_pending: () => { adminStaffStatus = 'pending'; adminTab = 'staff'; VIEWS.manage(); },
  adm_lc_prev: () => { if (adminLcPage > 0) { adminLcPage--; VIEWS.manage(); } },
  adm_lc_next: () => { adminLcPage++; VIEWS.manage(); },
  adm_refresh_storage: () => loadStorageStats(),
  adm_sys_tab: id => {
    if (me?.role !== 'admin') return showPermissionDeniedModal('system.storage');
    systemSubTab = id === 'backup' ? 'backup' : 'storage';
    VIEWS.manage();
  },
  bk_drive_connect: async () => {
    if (me?.role !== 'admin') return;
    const res = await backupEdge('oauth_url');
    if (!res?.url) return;
    window.open(res.url, 'cc_gdrive_oauth', 'width=540,height=640');
    const onMsg = e => {
      if (e.data?.type === 'cc_gdrive_connected') {
        window.removeEventListener('message', onMsg);
        toast('Google Drive connected: ' + (e.data.email || ''));
        loadBackupDashboard();
      }
    };
    window.addEventListener('message', onMsg);
  },
  bk_drive_test: async () => {
    const res = await backupEdge('drive_test');
    if (res?.ok) toast(`Drive OK: ${res.user?.emailAddress || 'Connected'} (Folder: ${res.folder?.name || 'Ready'})`);
  },
  bk_drive_disconnect: async () => {
    if (!await ask('Disconnect Google Drive? Scheduled cloud backups will pause until reconnected.', { ok: 'Disconnect' })) return;
    const res = await backupEdge('drive_disconnect');
    if (res?.ok) {
      toast('Google Drive disconnected');
      loadBackupDashboard();
    }
  },
  bk_manual_now: async () => {
    if (backupBusy) return toast('A backup job is already running', true);
    backupBusy = true;
    const prog = $('#bk_manual_prog');
    if (prog) prog.textContent = 'Generating backup archive…';
    if ($('#btn_bk_now')) $('#btn_bk_now').disabled = true;
    try {
      const contents = $('#bk_manual_contents')?.value || 'full';
      let res = await backupEdge('manual_backup', { contents, upload_drive: true }, true);
      if (!res || res._unreachable) {
        res = await buildLocalBackupZip(contents, 'CCMS_Backup');
        if (!res) return;
        toast('Edge Function not deployed — generated local ZIP backup instead');
      } else if (res.drive_file) {
        toast(`Backup uploaded to Drive: ${res.drive_file.path || res.filename}`);
      } else if (res.drive_error) {
        toast('Backup generated locally; Drive upload failed: ' + res.drive_error, true);
      } else {
        toast('Backup generated (Google Drive not connected)');
      }
      localBackups.unshift({ filename: res.filename, size: res.size, at: new Date().toISOString(), zip_b64: res.zip_b64 });
      if (localBackups.length > 5) localBackups.pop();
      if (prog) prog.innerHTML = `Created <b>${esc(res.filename)}</b> (${fmtBytes(res.size)}) — <button type="button" class="btn sm" onclick="downloadBase64Zip('${res.zip_b64}', '${esc(res.filename)}')">Download ZIP</button>`;
      await loadBackupDashboard();
    } finally {
      backupBusy = false;
    }
  },
  bk_download_only: async () => {
    if (backupBusy) return toast('A backup job is already running', true);
    backupBusy = true;
    const prog = $('#bk_manual_prog');
    if (prog) prog.textContent = 'Preparing ZIP backup for download…';
    try {
      const contents = $('#bk_manual_contents')?.value || 'full';
      let res = await backupEdge('download_backup', { contents }, true);
      if (!res || res._unreachable) {
        res = await buildLocalBackupZip(contents, 'CCMS_Backup');
      }
      if (!res?.zip_b64) return;
      downloadBase64Zip(res.zip_b64, res.filename);
      localBackups.unshift({ filename: res.filename, size: res.size, at: new Date().toISOString(), zip_b64: res.zip_b64 });
      if (localBackups.length > 5) localBackups.pop();
      toast(`Downloaded ${res.filename} (${fmtBytes(res.size)})`);
      if (prog) prog.textContent = `Downloaded ${res.filename} (${fmtBytes(res.size)}).`;
    } finally {
      backupBusy = false;
    }
  },
  bk_sched_save: async () => {
    const cfg = {
      enabled: $('#bk_auto_en')?.value === 'true',
      frequency: $('#bk_auto_freq')?.value || 'daily',
      time_ist: $('#bk_auto_time')?.value || '02:00',
      contents: $('#bk_auto_cont')?.value || 'full',
      retention_days: Number($('#bk_auto_ret')?.value || 30),
      destination: 'gdrive'
    };
    const res = await call('api_backup_schedule_save', { p_cfg: cfg });
    if (res && !res.error) {
      toast('Auto backup schedule saved');
      loadBackupDashboard();
    }
  },
  bk_history_refresh: () => loadBackupDashboard(),
  bk_drive_dl: async id => {
    toast('Downloading backup from Google Drive…');
    const res = await backupEdge('drive_download', { file_id: id });
    if (res?.zip_b64) downloadBase64Zip(res.zip_b64, res.filename);
  },
  bk_drive_del: async id => {
    if (!await ask('Permanently delete this backup file from Google Drive?', { ok: 'Delete' })) return;
    const res = await backupEdge('drive_delete', { file_id: id });
    if (res?.ok) {
      toast('Backup deleted from Google Drive');
      loadBackupDashboard();
    }
  },
  bk_drive_cleanup: async () => {
    const days = Number($('#bk_auto_ret')?.value || backupSched?.retention_days || 30);
    if (!await ask(`Delete all Google Drive backups older than ${days} days?`, { ok: 'Clean Up' })) return;
    const res = await backupEdge('drive_cleanup', { retention_days: days });
    if (res?.ok) {
      toast(`${res.deleted || 0} old backup(s) deleted from Google Drive`);
      loadBackupDashboard();
    }
  },
  bk_restore_drive: id => {
    const f = (driveFiles || []).find(x => x.id === id);
    inspectAndConfirmRestore({ file_id: id, label: f?.name });
  },
  open_add_staff: () => {
    if (me?.role === 'bm' && !hasPerm('users.add')) return showPermissionDeniedModal('users.add');
    modal(`<h2>Create Staff Account</h2>
      <form class="frm" data-form="staff_add">
        <div><label class="l" for="st_name">Full Name</label><input id="st_name" name="name" placeholder="e.g. Rahul Sharma" maxlength="60"></div>
        <div><label class="l" for="st_id">Login ID *</label><input id="st_id" name="value" placeholder="e.g. sde_rahul" required maxlength="40"></div>
        <div><label class="l" for="st_pass">Password *</label><input id="st_pass" name="pass" type="password" placeholder="6+ characters" required minlength="6" autocomplete="new-password"></div>
        <div><label class="l" for="st_role">Role *</label><select id="st_role" name="role">
          <option value="sde">SDE (Service Delivery Executive)</option>
          <option value="bm">BM (Branch Manager)</option>
          ${me?.role === 'admin' ? '<option value="admin">Super Admin</option>' : ''}
        </select></div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Create Account</button>
        </div>
      </form>`);
  },
  open_edit_staff: id => {
    if (me?.role === 'bm' && !hasPerm('users.edit')) return showPermissionDeniedModal('users.edit');
    const s = O.staff.find(x => x.id === id);
    if (!s) return;
    if (me?.role === 'bm' && s.role === 'admin') return toast('Only Super Admin can modify Super Admin accounts', true);
    const isSelf = s.id === me.id;
    modal(`<h2>Edit Staff Account (${esc(s.user_id)})</h2>
      <form class="frm" data-form="staff_edit">
        <input type="hidden" name="id" value="${s.id}">
        <div><label class="l" for="ed_uid">Login ID</label><input id="ed_uid" value="${esc(s.user_id)}" readonly></div>
        <div><label class="l" for="ed_name">Full Name</label><input id="ed_name" name="name" value="${esc(s.name || '')}" placeholder="Full Name" maxlength="60"></div>
        <div><label class="l" for="ed_role">Role</label>
          <select id="ed_role" name="role" ${isSelf ? 'disabled' : ''}>
            <option value="sde" ${s.role === 'sde' ? 'selected' : ''}>SDE</option>
            <option value="bm" ${s.role === 'bm' ? 'selected' : ''}>BM</option>
            ${me?.role === 'admin' ? `<option value="admin" ${s.role === 'admin' ? 'selected' : ''}>Super Admin</option>` : ''}
          </select>
          ${isSelf ? `<input type="hidden" name="role" value="${esc(s.role)}">` : ''}
        </div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Save Changes</button>
        </div>
      </form>`);
  },
  staff_delete: async id => {
    if (me?.role === 'bm' && !hasPerm('users.edit')) return showPermissionDeniedModal('users.edit');
    const s = O.staff.find(x => x.id === id);
    if (!s) return;
    const msg = `Permanently delete staff account "${s.name ? s.name + ' (' + s.user_id + ')' : s.user_id}"?`;
    if (await ask(msg, { ok: 'Delete' })) {
      manage('staff_delete', { id }, 'Staff account deleted');
    }
  },
  edit_staff_secret: async () => {
    if (me?.role === 'bm' && !hasPerm('settings.secret_key')) return showPermissionDeniedModal('settings.secret_key');
    const cur = O.staff_secret || 'BLUESTAR2026';
    const k = await ask('Set new Staff Registration Secret Key (Security Code)', { input: true, value: cur, ok: 'Update Key' });
    if (k && k.trim()) {
      const r = await admin('set_staff_secret', { value: k.trim() });
      if (!r || r.error) return;
      toast('Staff registration Secret Key updated');
      O = await call('api_options') || O;
      if (tab === 'manage') VIEWS.manage();
    }
  },
  open_map_sde: id => {
    if (me?.role === 'bm' && !hasPerm('companies.assign')) return showPermissionDeniedModal('companies.assign');
    const s = O.staff.find(x => x.id === id);
    if (!s) return;
    const assignedIds = new Set(Array.isArray(s.companies) ? s.companies.map(String) : (s.id === me.id && O.mine ? O.mine.map(String) : []));

    const getUniqueLcodes = () => {
      const seen = new Set();
      const list = [];
      (O.lcodes || []).forEach(l => {
        if (!seen.has(l.company_id)) {
          seen.add(l.company_id);
          list.push(l);
        }
      });
      return list;
    };

    const updateCount = () => {
      const uniqueLcodes = getUniqueLcodes();
      const cnt = uniqueLcodes.filter(l => assignedIds.has(String(l.company_id))).length;
      const b = $('#map_count_badge');
      if (b) b.textContent = `${cnt} of ${uniqueLcodes.length} selected`;
    };

    const renderList = (filter = '') => {
      const q = filter.toLowerCase();
      const listEl = $('#map_lc_list');
      if (!listEl) return;
      const uniqueLcodes = getUniqueLcodes();
      const filtered = uniqueLcodes.filter(l => {
        if (!q) return true;
        return l.lcode.toLowerCase().includes(q) || (l.company || '').toLowerCase().includes(q);
      });
      listEl.innerHTML = filtered.length ? filtered.map(l => {
        const isChecked = assignedIds.has(String(l.company_id));
        return `
          <label class="ck plain map-lc-row" data-cid="${l.company_id}" style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;margin:8px 0;background:var(--card-bg,#f4f7fb);border-radius:10px;cursor:pointer;border:1px solid rgba(0,0,0,0.06);gap:12px">
            <span style="display:flex;align-items:center;gap:12px;flex:1">
              <input type="checkbox" class="map-lc-chk" value="${l.company_id}" ${isChecked ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <b style="font-size:1.05rem;color:var(--tx)">${esc(l.company || 'Unknown Company')}</b>
                <span class="chip" style="font-size:0.8rem;font-weight:700;padding:2px 8px">${esc(l.lcode)}</span>
              </div>
            </span>
            <span class="bd ${l.active ? 'Approved' : 'Rejected'}" style="font-size:0.75rem">${l.active ? 'Active' : 'Inactive'}</span>
          </label>
        `;
      }).join('') : '<div class="mu" style="text-align:center;padding:24px">No L-Codes match your search.</div>';
      updateCount();
    };

    modal(`
      <div style="max-width:640px;width:100%">
        <h2>Map L-Codes for SDE</h2>
        <div style="margin-bottom:14px">
          <div style="font-size:1.05rem"><b>${esc(s.name ? s.name + ' (' + s.user_id + ')' : s.user_id)}</b></div>
          <p class="mu small" style="margin:4px 0 0 0">Select the L-Codes this SDE should manage. Cancel Calls submitted under selected L-Codes will appear in this SDE's dashboard.</p>
        </div>
        <div class="row" style="margin-bottom:12px;gap:8px;align-items:center">
          <input id="map_lc_filter" placeholder="Search L-Code or Company name…" style="flex:1">
          <button type="button" class="btn sm" id="btn_map_all">Select All</button>
          <button type="button" class="btn sm" id="btn_map_none">Deselect All</button>
          <span id="map_count_badge" class="chip"></span>
        </div>
        <div id="map_lc_list" style="max-height:360px;overflow-y:auto;padding-right:4px"></div>
        <div class="row" style="margin-top:20px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button type="button" class="btn pri" id="btn_save_mapping">Save Mapping</button>
        </div>
      </div>
    `);

    renderList();

    const filterInput = $('#map_lc_filter');
    if (filterInput) filterInput.oninput = e => renderList(e.target.value.trim());

    const allBtn = $('#btn_map_all');
    if (allBtn) allBtn.onclick = () => {
      getUniqueLcodes().forEach(l => assignedIds.add(String(l.company_id)));
      document.querySelectorAll('.map-lc-chk').forEach(ck => ck.checked = true);
      updateCount();
    };

    const noneBtn = $('#btn_map_none');
    if (noneBtn) noneBtn.onclick = () => {
      assignedIds.clear();
      document.querySelectorAll('.map-lc-chk').forEach(ck => ck.checked = false);
      updateCount();
    };

    const listDiv = $('#map_lc_list');
    if (listDiv) listDiv.onchange = e => {
      if (e.target.classList.contains('map-lc-chk')) {
        const val = String(e.target.value);
        if (e.target.checked) assignedIds.add(val);
        else assignedIds.delete(val);
        updateCount();
      }
    };

    const saveBtn = $('#btn_save_mapping');
    if (saveBtn) saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      const selected = Array.from(assignedIds);
      const ok = await manage('sde_companies_map', { id: s.id, companies: selected }, 'L-Code mapping updated for ' + (s.name || s.user_id));
      if (ok) {
        s.companies = selected;
        s.companies_count = selected.length;
        if (s.id === me.id) O.mine = selected;
        document.querySelectorAll('.ov').forEach(el => el.remove());
        refreshAdminView();
      } else {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Mapping';
      }
    };
  },
  open_add_company: () => {
    if (me?.role === 'bm' && !hasPerm('companies.add')) return showPermissionDeniedModal('companies.add');
    modal(`<h2>Add ESA &amp; L-Code</h2>
      <form class="frm" data-form="company_add">
        <div><label class="l" for="ac_name">ESA Name *</label><input id="ac_name" name="name" placeholder="e.g. Jupiter Air System" required maxlength="100"></div>
        <div><label class="l" for="ac_lcode">Primary L-Code *</label><input id="ac_lcode" name="lcode" placeholder="e.g. LJ00349-03" required maxlength="30" autocapitalize="characters"></div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Add ESA</button>
        </div>
      </form>`);
  },
  open_edit_company: id => {
    if (me?.role === 'bm' && !hasPerm('companies.edit')) return showPermissionDeniedModal('companies.edit');
    const c = O.companies.find(x => x.id === id);
    if (!c) return;
    const lcs = (O.lcodes || []).filter(x => x.company_id === c.id);
    const primaryLc = lcs[0]?.lcode || c.lcode || '';
    const dupNotice = lcs.length > 1
      ? `<div class="nu card" style="padding:10px 14px;margin-bottom:14px;border-left:4px solid var(--wn)">
          <b style="color:var(--er)">${ico('alert', 14)} Multiple L-Codes exist for this ESA: ${lcs.map(x => x.lcode).join(', ')}.</b><br>
          <small class="mu">Saving will keep only the L-Code entered below and automatically remove duplicates.</small>
        </div>`
      : '';
    modal(`<h2>Edit ESA & L-Code</h2>
      ${dupNotice}
      <form class="frm" data-form="company_edit">
        <input type="hidden" name="id" value="${c.id}">
        <div><label class="l" for="ed_co_name">ESA Name *</label><input id="ed_co_name" name="name" value="${esc(c.name)}" required maxlength="100"></div>
        <div><label class="l" for="ed_co_lc">L-Code *</label><input id="ed_co_lc" name="lcode" value="${esc(primaryLc)}" required maxlength="30" autocapitalize="characters"></div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Save Changes</button>
        </div>
      </form>`);
  },
  open_add_lcode: () => {
    modal(`<h2>Add New L-Code (ESA Account)</h2>
      <form class="frm" data-form="lcode_add">
        <div><label class="l" for="lc_code">L-Code *</label><input id="lc_code" name="value" placeholder="e.g. L12345" required maxlength="30" autocapitalize="characters"></div>
        <div><label class="l" for="lc_co">ESA *</label><select id="lc_co" name="company" required>
          ${options(O.companies, x => x.id, '', x => x.name)}
        </select></div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Add L-Code</button>
        </div>
      </form>`);
  },
  open_edit_lcode: id => {
    const l = O.lcodes.find(x => x.id === id);
    if (!l) return;
    modal(`<h2>Edit L-Code (${esc(l.lcode)})</h2>
      <form class="frm" data-form="lcode_edit">
        <input type="hidden" name="id" value="${l.id}">
        <div><label class="l" for="ed_lc_code">L-Code *</label><input id="ed_lc_code" name="lcode" value="${esc(l.lcode)}" required maxlength="30" autocapitalize="characters"></div>
        <div><label class="l" for="ed_lc_co">ESA *</label><select id="ed_lc_co" name="company" required>
          ${options(O.companies, x => x.id, l.company_id, x => x.name)}
        </select></div>
        <div class="full row" style="margin-top:16px;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" data-act="close">Cancel</button>
          <button class="btn pri">Save Changes</button>
        </div>
      </form>`);
  },
  lcode_delete: async id => {
    const l = O.lcodes.find(x => x.id === id);
    if (!l) return;
    if (await ask(`Delete L-Code "${l.lcode}"?\n\nNOTE: Historical Cancel Calls will NOT be deleted. They will remain saved and labeled as "(Deleted Account)" in reports and exports.`, { ok: 'Delete' })) {
      manage('lcode_delete', { id }, 'L-Code deleted (historical calls preserved)');
    }
  },
  withdraw: async id => {
    if (await ask('Remove this Cancel Call?') && await call('api_esa_action', { p_id: id, p_action: 'withdraw' })) { toast('Call removed'); load(); }
  },
  resubmit: async id => {
    const m = await ask('Resubmit with new remarks', { input: true, value: rows.find(x => x.id === id)?.remarks, ok: 'Resubmit' });
    if (m && await call('api_esa_action', { p_id: id, p_action: 'resubmit', p_remarks: m })) { toast('Call resubmitted'); load(); }
  },
  approve: id => respond([id], true),
  reject: id => respond([id], false),
  bulkApprove: () => respond([...picked], true),
  bulkReject: () => respond([...picked], false),
  staff_active: id => { const s = O.staff.find(x => x.id === id); manage('staff_active', { id, value: String(!s.active) }, 'Account updated'); },
  staff_reset: async id => {
    const p = await ask('New password for ' + O.staff.find(x => x.id === id).user_id, { input: true, type: 'password' });
    if (p) manage('staff_reset', { id, value: p }, 'Password reset');
  },
  company_rename: async id => {
    const n = await ask('Rename ESA', { input: true, value: O.companies.find(x => x.id === id).name });
    if (n) manage('company_rename', { id, value: n }, 'ESA renamed');
  },
  company_delete: async id => {
    if (me?.role === 'bm' && !hasPerm('companies.delete')) return showPermissionDeniedModal('companies.delete');
    const c = O.companies.find(x => x.id === id);
    if (!c) return;
    const l = (O.lcodes || []).find(x => x.company_id === c.id);
    const label = `${c.name}${l ? ' (' + l.lcode + ')' : ''}`;
    if (!await ask(`Delete ESA "${label}" and its associated L-Code?\n\nNOTE: Historical Cancel Calls will NOT be deleted. They will remain saved and labeled as "(Deleted Account)" in reports and exports.`, { ok: 'Delete' })) return;

    // Try deleting company
    let res = await admin('company_delete', { id });

    // If older backend requires moving/deleting L-Codes first, delete the L-Codes and retry
    if (res?.error && (res.error.includes('L-Code') || res.error.includes('lcode'))) {
      const lcodes = (O.lcodes || []).filter(x => x.company_id === id);
      for (const lc of lcodes) {
        const delLc = await admin('lcode_delete', { id: lc.id });
        if (delLc?.error) {
          toast(delLc.error, true);
          return;
        }
      }
      res = await admin('company_delete', { id });
    }

    if (res?.error) {
      toast(res.error, true);
      return;
    }

    document.querySelectorAll('.ov').forEach(el => el.remove());
    toast('ESA & L-Code deleted (historical calls preserved)');
    O = await call('api_options') || O;
    if (tab === 'manage') VIEWS.manage();
  },
  lcode_active: id => manage('lcode_active', { id, value: String(!O.lcodes.find(x => x.id === id).active) }, 'L-Code updated'),
  cleanup: async () => {
    const months = $('#months').value;
    if (await ask(`Permanently delete resolved calls older than ${months} months?`, { ok: 'Delete' })) manage('cleanup', { value: months });
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) ACTIONS[el.dataset.act]?.(el.dataset.id, el);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelector('.ov #no, .ov [data-act=close]')?.click();
  if (e.key === 'Enter' && e.target.matches('tr[data-act]')) e.target.click();
});

let typing;
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'tk') {
    if (!$('#cd')?.dataset.manual) {
      $('#cd').value = extractDate(e.target.value.trim().toUpperCase(), '');
    }
  }
  if (id === 'cd') {
    if (e.target.value.trim()) e.target.dataset.manual = 'true';
    else delete e.target.dataset.manual;
  }
  if (id === 'cq') drawCompanies();
  if (id === 'search') { clearTimeout(typing); typing = setTimeout(() => { F.q = e.target.value.trim(); page = 0; load(); }, 300); }
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'sde_select_all') {
    const pendingRows = (rows || []).filter(x => x.status === 'Pending');
    if (el.checked) pendingRows.forEach(x => picked.add(x.id));
    else pendingRows.forEach(x => picked.delete(x.id));
    document.querySelectorAll('#sde_drill_list input[data-pick]').forEach(cb => {
      cb.checked = el.checked;
      cb.closest('.sde-drill-card')?.classList.toggle('selected', el.checked);
    });
    drawBulk();
  }
  if (el.dataset.pick) {
    el.checked ? picked.add(el.dataset.pick) : picked.delete(el.dataset.pick);
    el.closest('.sde-drill-card')?.classList.toggle('selected', el.checked);
    const sa = $('#sde_select_all');
    if (sa) {
      const pendingRows = (rows || []).filter(x => x.status === 'Pending');
      sa.checked = pendingRows.length > 0 && pendingRows.every(x => picked.has(x.id));
    }
    drawBulk();
  }
  if (el.dataset.map && !await manage('lcode_map', { id: el.dataset.map, value: el.value }, 'Mapping updated')) VIEWS.manage();
  if (el.dataset.co) {
    const id = el.dataset.co, on = el.checked;
    if (await call('api_sde_company', { p_company: id, p_on: on })) {
      O.mine = on ? [...O.mine, id] : O.mine.filter(x => x !== id);
      me = await call('api_me') || me;
      syncRealtime();
    }
    drawCompanies();
    queue('notes', 'calls');
  }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, button = form.querySelector('button:not([type=button])');
  if (button.disabled) return;
  button.disabled = true;
  try {
    if (form.id === 'newcall') {
      const btnRect = button.getBoundingClientRect();
      const ticket = $('#tk').value.trim().toUpperCase();
      const customer = $('#cn').value.trim();
      const mobile = $('#mn')?.value.trim() || '';
      const dateStr = extractDate(ticket, $('#cd').value.trim());
      if (!dateStr) return toast('No date found. Please check Ticket Number or enter Created Date (DD/MM/YYYY)', true);
      const isoDate = toIsoDate(dateStr);
      if (!isoDate) return toast('Invalid date format. Use DD/MM/YYYY', true);
      const payload = { p_ticket: ticket, p_date: isoDate, p_remarks: $('#rm').value };
      if (customer) payload.p_customer = customer;
      if (mobile) payload.p_mobile = mobile;
      let ok = await call('api_submit', payload);
      if (ok) {
        toast('Cancel Call submitted successfully');
        form.reset(); $('#cd').value = ''; delete $('#cd')?.dataset.manual;
        if (tab === 'home') {
          await flyCallsToPending(btnRect, 1, [ticket]);
          const res = await call('api_calls', { f: {}, p_limit: 1, p_offset: 0 }, true);
          if (res && $('#stats')) await updateOverviewStats($('#stats'), res.counts, { role: 'esa', clickableRejected: true });
        } else {
          await go('mycalls');
        }
      }
    } else if (form.id === 'filters') {
      readFilters(); page = 0; path = [];
      await Promise.all([load(), drawTrend()]);
    } else if (form.id === 'profile') {
      const ok = await call('api_esa_profile', { p_lcode: me.lcode, p_company: $('#p_company').value.trim() });
      if (ok) {
        me = await call('api_me') || me;
        shell(); await VIEWS.profile();
        toast('Profile saved');
      }
    } else if (form.id === 'sde_profile_form') {
      const name = $('#sde_name').value.trim();
      let ok = await call('api_sde_profile', { p_name: name });
      if (ok) {
        me.full_name = name;
        me.name = name || me.user_id;
        shell();
        await VIEWS.sde_profile();
        toast('Profile updated');
      }
    } else if (form.id === 'pwform') {
      if ($('#new').value !== $('#new2').value) return toast('New passwords do not match', true);
      if (await call('api_password', { p_old: $('#old').value, p_new: $('#new').value })) {
        toast('Password updated');
        if (me.mustChange) { me.mustChange = false; await start(); } else form.reset();
      }
    } else if (form.dataset.form === 'company_add') {
      const data = Object.fromEntries(new FormData(form));
      const name = (data.name || '').trim();
      const lcode = (data.lcode || '').trim().toUpperCase();
      if (!name || !lcode) return toast('Please enter both ESA Name and L-Code', true);
      const r = await admin('company_add', { name, lcode, value: name });
      if (r?.error) return toast(r.error, true);
      toast('ESA & L-Code added');
      form.reset();
      O = await call('api_options') || O;
      const createdCo = (O.companies || []).find(c => c.name.toLowerCase() === name.toLowerCase());
      if (createdCo && !(O.lcodes || []).some(l => l.company_id === createdCo.id)) {
        await admin('lcode_add', { value: lcode, company: createdCo.id });
        O = await call('api_options') || O;
      }
      refreshAdminView();
    } else if (form.dataset.form === 'company_edit') {
      const data = Object.fromEntries(new FormData(form));
      const id = data.id;
      const name = (data.name || '').trim();
      const lcode = (data.lcode || '').trim().toUpperCase();
      if (!name || !lcode) return toast('Please enter both ESA Name and L-Code', true);
      let r = await admin('company_edit', { id, name, lcode });
      if (r?.error) {
        await admin('company_rename', { id, value: name });
        const existingL = (O.lcodes || []).find(l => l.company_id === id);
        if (existingL) await admin('lcode_edit', { id: existingL.id, lcode, company: id });
        else await admin('lcode_add', { value: lcode, company: id });
      }
      // If company had multiple duplicate L-Codes, delete any extras so only 1 remains
      const extras = (O.lcodes || []).filter(l => l.company_id === id && l.lcode.toUpperCase() !== lcode);
      for (const ex of extras) {
        await admin('lcode_delete', { id: ex.id });
      }
      document.querySelectorAll('.ov').forEach(el => el.remove());
      toast('ESA & L-Code updated');
      O = await call('api_options') || O;
      refreshAdminView();
    } else if (form.dataset.form) {
      await manage(form.dataset.form, Object.fromEntries(new FormData(form)), form.dataset.form === 'announce' ? 'Announcement sent' : 'Added');
    }
  } finally { button.disabled = false; }
});

/* ---------- hover tooltip for truncated remarks ---------- */
(() => {
  let tipEl = null;
  const hideTip = () => { if (tipEl) { tipEl.remove(); tipEl = null; } };
  document.addEventListener('mouseover', e => {
    const cell = e.target.closest?.('[data-tip]');
    if (!cell) return;
    const text = cell.dataset.tip?.trim();
    if (!text) return;
    hideTip();
    tipEl = document.createElement('div');
    tipEl.className = 'cc-tip';
    tipEl.textContent = text;
    document.body.append(tipEl);
    const r = cell.getBoundingClientRect();
    const tr = tipEl.getBoundingClientRect();
    const left = Math.min(window.innerWidth - tr.width - 12, Math.max(12, r.left));
    const top = r.bottom + tr.height + 10 < window.innerHeight ? r.bottom + 6 : Math.max(12, r.top - tr.height - 6);
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  });
  document.addEventListener('mouseout', e => {
    const cell = e.target.closest?.('[data-tip]');
    if (cell && (!e.relatedTarget || !cell.contains(e.relatedTarget))) hideTip();
  });
  window.addEventListener('scroll', hideTip, true);
})();

let pendingStackTimer = null;
function startPendingStackLoop() {
  if (pendingStackTimer) { clearInterval(pendingStackTimer); pendingStackTimer = null; }
  const card = $('#ov_pending_card');
  const stack = card?.querySelector('.ov-stack:not(.ltr)');
  if (!card || !stack) return;
  const items = () => [...stack.querySelectorAll('.ov-stack-item')];
  if (items().length < 2) return;

  pendingStackTimer = setInterval(() => {
    if (!document.body.contains(stack)) { clearInterval(pendingStackTimer); pendingStackTimer = null; return; }
    if (card.matches(':hover')) return;
    const list = items();
    if (list.length < 2) return;
    const front = list[0];
    front.classList.add('lift-out');
    // Glide remaining items forward one layer
    for (let i = 1; i < list.length; i++) {
      list[i].classList.remove('layer-0', 'layer-1', 'layer-2');
      list[i].classList.add(`layer-${i - 1}`);
    }
    setTimeout(() => {
      if (!document.body.contains(stack)) return;
      front.classList.remove('layer-0', 'layer-1', 'layer-2', 'lift-out');
      front.classList.add(`layer-${list.length - 1}`);
      stack.append(front);
    }, 300);
  }, 2000);
}

/* ---------- fly-to-target parabolic bubble animation ---------- */
function flyCallBubbles({ from, to, count = 1, labels = [], variant = 'pending', onLaunch, onLand }) {
  if (!to || !from || count <= 0) return Promise.resolve();
  const sRect = typeof from.getBoundingClientRect === 'function' ? from.getBoundingClientRect() : from;
  const tRect = to.getBoundingClientRect();
  if (!sRect.width && !sRect.height) return Promise.resolve();

  const startX = sRect.left + sRect.width / 2;
  const startY = sRect.top + Math.min(72, sRect.height * 0.45);
  const endX = tRect.left + tRect.width / 2;
  const endY = tRect.top + Math.min(72, tRect.height * 0.38);
  const dx = endX - startX;
  const dy = endY - startY;
  const lift = Math.max(70, Math.min(150, Math.abs(dx) * 0.25 + 65));

  const visualCount = Math.min(count, 25);
  const stagger = visualCount === 1 ? 0 : Math.min(120, Math.max(55, 1000 / visualCount));
  const duration = visualCount === 1 ? 1200 : 1050;
  const pulseCls = variant === 'ok' ? 'ov-land-pulse-ok' : (variant === 'er' ? 'ov-land-pulse-er' : 'ov-land-pulse');
  const iconName = variant === 'ok' ? 'check' : (variant === 'er' ? 'x' : 'clock');

  const jobs = [];
  for (let i = 0; i < visualCount; i++) {
    jobs.push(new Promise(resolve => {
      setTimeout(() => {
        const stepCount = (i === visualCount - 1 && count > visualCount) ? (count - visualCount + 1) : 1;
        onLaunch?.(stepCount, i);

        const chip = document.createElement('div');
        chip.className = variant === 'ok' ? 'fly-chip ok' : (variant === 'er' ? 'fly-chip er' : 'fly-chip');
        const lbl = labels[i] || (count > 1 ? `Call #${i + 1}` : (variant === 'ok' ? 'Approved' : (variant === 'er' ? 'Rejected' : 'Submitted')));
        chip.innerHTML = `${ico(iconName, 12)}<span>${esc(lbl)}</span>`;
        document.body.append(chip);
        const cRect = chip.getBoundingClientRect();
        chip.style.left = (startX - cRect.width / 2) + 'px';
        chip.style.top = (startY - cRect.height / 2) + 'px';

        const steps = 28;
        const frames = [];
        for (let k = 0; k <= steps; k++) {
          const rawT = k / steps;
          const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
          const x = dx * t;
          // Rejected bubbles drop in a sharper downward/wobble arc; others rise smoothly
          const arcLift = variant === 'er' ? lift * 0.6 : lift;
          const y = 2 * (1 - t) * t * (-arcLift) + t * t * dy;
          const rot = variant === 'er' ? Math.sin(rawT * Math.PI * 3) * 8 : 0;
          const sc = rawT < 0.12
            ? 0.55 + 0.55 * (rawT / 0.12)
            : (rawT < 0.55 ? 1.1 : 1.1 - 0.65 * ((rawT - 0.55) / 0.45));
          const op = rawT < 0.1
            ? rawT / 0.1
            : (rawT > 0.86 ? Math.max(0, 1 - (rawT - 0.86) / 0.14) : 1);
          frames.push({
            transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`,
            opacity: op.toFixed(2),
            offset: rawT
          });
        }

        const anim = chip.animate(frames, { duration, easing: 'linear', fill: 'forwards' });
        anim.onfinish = () => {
          chip.remove();
          onLand?.(stepCount, i);
          to.classList.remove(pulseCls);
          void to.offsetWidth;
          to.classList.add(pulseCls);
          resolve();
        };
      }, i * stagger);
    }));
  }

  return Promise.all(jobs).then(() => {
    setTimeout(() => to.classList.remove(pulseCls), 460);
  });
}

function flyCallsToPending(sourceElOrRect, count = 1, labels = []) {
  const target = $('#ov_pending_card');
  const valEl = target?.querySelector('.ov-val');
  let curVal = valEl ? (parseInt(valEl.textContent, 10) || 0) : 0;
  return flyCallBubbles({
    from: sourceElOrRect,
    to: target,
    count,
    labels,
    variant: 'pending',
    onLand: stepCount => {
      if (valEl) { curVal += stepCount; valEl.textContent = curVal; }
    }
  });
}

function flyPendingToApproved(count = 1, labels = []) {
  const fromCard = $('#ov_pending_card');
  const toCard = $('#ov_approved_card');
  const pValEl = fromCard?.querySelector('.ov-val');
  const aValEl = toCard?.querySelector('.ov-val');
  let pVal = pValEl ? (parseInt(pValEl.textContent, 10) || 0) : 0;
  let aVal = aValEl ? (parseInt(aValEl.textContent, 10) || 0) : 0;
  return flyCallBubbles({
    from: fromCard,
    to: toCard,
    count,
    labels,
    variant: 'ok',
    onLaunch: stepCount => {
      if (pValEl) { pVal = Math.max(0, pVal - stepCount); pValEl.textContent = pVal; }
    },
    onLand: stepCount => {
      if (aValEl) { aVal += stepCount; aValEl.textContent = aVal; }
    }
  });
}

function flyPendingToRejected(count = 1, labels = []) {
  const fromCard = $('#ov_pending_card');
  const toCard = $('#ov_rejected_card');
  const pValEl = fromCard?.querySelector('.ov-val');
  const rValEl = toCard?.querySelector('.ov-val');
  let pVal = pValEl ? (parseInt(pValEl.textContent, 10) || 0) : 0;
  let rVal = rValEl ? (parseInt(rValEl.textContent, 10) || 0) : 0;
  return flyCallBubbles({
    from: fromCard,
    to: toCard,
    count,
    labels,
    variant: 'er',
    onLaunch: stepCount => {
      if (pValEl) { pVal = Math.max(0, pVal - stepCount); pValEl.textContent = pVal; }
    },
    onLand: stepCount => {
      if (rValEl) { rVal += stepCount; rValEl.textContent = rVal; }
      if (toCard) {
        const lvl = rVal <= 0 ? 0 : (rVal <= 2 ? 1 : (rVal <= 5 ? 2 : (rVal <= 10 ? 3 : 4)));
        toCard.classList.remove('crack-1', 'crack-2', 'crack-3', 'crack-4');
        if (lvl > 0) {
          toCard.classList.add('crack-' + lvl);
          let svg = toCard.querySelector('.ov-cracks');
          if (!svg) {
            toCard.insertAdjacentHTML('afterbegin', `<svg class="ov-cracks lvl-${lvl}" viewBox="0 0 260 190" preserveAspectRatio="none" aria-hidden="true">
              <path class="cr-l1" d="M225 0 L205 26 L216 42 L192 64" />
              <path class="cr-l2" d="M205 26 L176 34 L162 52 M216 42 L242 58 L260 54" />
              <path class="cr-l3" d="M192 64 L164 78 L148 106 L124 118 M28 190 L52 158 L44 136 L70 116" />
              <path class="cr-l4" d="M164 78 L188 104 L175 134 L196 158 M52 158 L84 166 L102 146 M0 82 L32 96 L56 84" />
            </svg>`);
          } else {
            svg.setAttribute('class', `ov-cracks lvl-${lvl}`);
          }
        }
      }
    }
  });
}

/* ---------- start ---------- */
async function start() {
  me = await call('api_me');
  if (!me) { $('#app').innerHTML = '<div class="auth"><div class="nu login"><p>Could not connect.</p><button class="btn pri" onclick="location.reload()">Try again</button> <button class="btn" onclick="store.clear();location.replace(\'index.html\')">Logout</button></div></div>'; return; }
  if (me.role !== 'esa') O = await call('api_options') || { companies: [], lcodes: [], staff: [], mine: [] };
  if (location.hash === '#must') {
    history.replaceState(null, '', 'dashboard.html');
  }
  const wanted = location.hash.slice(1), tabs = tabsFor().map(t => t[0]);
  await go(tabs.includes(wanted) ? wanted : tabs[0]);
  await fetchNotes();
  connectRealtime();
  enablePush(false);
}

if (!T) location.replace('index.html');
else {
  start();
  let ticks = 0;
  const catchUp = () => {
    if (!me || me.mustChange) return;
    if (!isLive()) connectRealtime();
    queue('notes', 'calls');
  };
  // Realtime does the work. Poll every 20s only while it is down, plus a safety check every 5 minutes.
  setInterval(() => { ticks++; if (me && (ticks % 15 === 0 || (!isLive() && !document.hidden))) catchUp(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); });
  window.addEventListener('online', catchUp);

  // Handle BFCache restore & post-logout Back navigation
  window.addEventListener('pageshow', e => {
    if (!store.get()) {
      if ($('#app')) $('#app').innerHTML = '';
      location.replace('index.html');
      return;
    }
    if (e.persisted) {
      call('api_me', {}, true).then(res => {
        if (!res || !store.get()) {
          store.clear();
          if ($('#app')) $('#app').innerHTML = '';
          location.replace('index.html');
        }
      });
    }
  });

  // Sync tab on browser Back/Forward hash navigation without redirect loops
  window.addEventListener('popstate', () => {
    if (!store.get()) {
      if ($('#app')) $('#app').innerHTML = '';
      location.replace('index.html');
      return;
    }
    if (!me) return;
    const wanted = location.hash.slice(1);
    const tabs = tabsFor().map(t => t[0]);
    const target = tabs.includes(wanted) ? wanted : tabs[0];
    if (target !== tab) go(target);
  });
}
