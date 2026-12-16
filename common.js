/* Shared helpers */
if (location.protocol.startsWith('http') && !document.querySelector('link[rel="manifest"]')) {
  const m = document.createElement('link');
  m.rel = 'manifest';
  m.href = 'manifest.json';
  document.head.appendChild(m);
}
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get() { try { return sessionStorage.getItem('cc_t') || localStorage.getItem('cc_t'); } catch { return null; } },
  set(t, keep) { try { this.clear(); (keep ? localStorage : sessionStorage).setItem('cc_t', t); } catch { toast('Allow browser storage to sign in', true); } },
  clear() { try { sessionStorage.removeItem('cc_t'); localStorage.removeItem('cc_t'); } catch { /* storage blocked */ } }
};

function ico(name, size = 15) {
  const icons = {
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    check_circle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    spreadsheet: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    analytics: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'
  };
  const body = icons[name] || '';
  return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'tst' + (bad ? ' er' : '');
  t.innerHTML = `
    <div class="tst-icon">${bad ? ico('alert', 16) : ico('check', 16)}</div>
    <div class="tst-body">
      <div class="tst-title">${bad ? 'Alert' : 'Success'}</div>
      <div class="tst-msg">${esc(msg)}</div>
    </div>
    <button type="button" class="tst-close" aria-label="Close">×</button>
  `;
  t.querySelector('.tst-close').onclick = () => t.remove();
  $('#toast').append(t);
  setTimeout(() => {
    t.classList.add('tst-hide');
    setTimeout(() => t.remove(), 250);
  }, 4500);
}

/* Call a database function. Returns the data, or undefined after showing the error. */
async function api(fn, args = {}, quiet = false) {
  try {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) {
      if (data?.message === 'SESSION_EXPIRED') { store.clear(); location.replace('index.html'); return; }
      if (typeof data?.message === 'string' && data.message.startsWith('PERMISSION_DENIED:')) {
        const permKey = data.message.slice('PERMISSION_DENIED:'.length).trim();
        if (!quiet && typeof window.onPermissionDenied === 'function') window.onPermissionDenied(permKey);
        return;
      }
      if (data?.code === 'PGRST202') throw new Error(`Database function "${fn}" is missing. Run the latest migration SQL in Supabase.`);
      throw new Error(data?.code === '23505' ? 'This entry already exists' : data?.message || 'Request failed');
    }
    if (data?.error) { if (!quiet) toast(data.error, true); return; }
    return data ?? true;
  } catch (e) {
    if (!quiet) toast(e instanceof TypeError ? 'No connection. Check your internet.' : e.message, true);
  }
}

/* Browser inspection & DevTools detection (deterrent only; real security is enforced server-side) */
(() => {
  const MSG = 'Unauthorized browser inspection detected. Please login again.';
  const FLAG = 'cc_inspect_msg';
  let triggered = false;

  try {
    if (sessionStorage.getItem(FLAG) === '1') {
      sessionStorage.removeItem(FLAG);
      if ($('#toast')) toast(MSG, true);
    }
  } catch { /* ignore storage errors */ }

  function handleInspectDetected() {
    if (triggered) return;
    triggered = true;
    const hadSession = !!store.get();
    store.clear();
    const isAuthPage = document.body?.dataset?.page && document.body.dataset.page !== 'app';
    if (isAuthPage) {
      toast(MSG, true);
      setTimeout(() => { triggered = false; }, 1200);
      return;
    }
    if (hadSession || document.body?.dataset?.page === 'app') {
      try { sessionStorage.setItem(FLAG, '1'); } catch { /* ignore */ }
      location.replace('index.html');
    } else {
      toast(MSG, true);
      setTimeout(() => { triggered = false; }, 1200);
    }
  }

  document.addEventListener('contextmenu', e => {
    if (e.target?.closest?.('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
  });

  document.addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const isF12 = k === 'f12' || e.keyCode === 123;
    const isViewSource = mod && !e.shiftKey && !e.altKey && k === 'u';
    const isDevTools = mod && (e.shiftKey || e.altKey) && (k === 'i' || k === 'j' || k === 'c' || k === 'k' || k === 'e' || k === 'u');
    if (isF12 || isViewSource || isDevTools) {
      e.preventDefault();
      handleInspectDetected();
    }
  });

  // Non-blocking DevTools console probe (skips mobile/touch viewports to avoid false positives)
  const isDesktop = () => window.innerWidth >= 768 && !('ontouchstart' in window && navigator.maxTouchPoints > 0);
  const probe = () => {
    if (triggered || !isDesktop()) return;
    let opened = false;
    const bait = new Image();
    Object.defineProperty(bait, 'id', {
      get() {
        opened = true;
        return '';
      }
    });
    try {
      const con = globalThis['console'];
      if (con && typeof con['log'] === 'function') con['log'](bait);
    } catch { /* ignore */ }
    if (opened) handleInspectDetected();
  };

  setInterval(probe, 1500);
})();
