/* ── State ───────────────────────────────────────────────────────────────────*/
let currentTab = 'recent';
let currentData = { recent: [], vault: [] };
let expandedId = null;
let searchQuery = '';
let pendingNudgeId = null;

/* ── Init ────────────────────────────────────────────────────────────────────*/
document.addEventListener('DOMContentLoaded', async () => {
  currentData = await window.recall.getData();
  render();
  bindEvents();
  window.recall.onDataUpdate(d => { currentData = d; render(); checkNudges(); });
});

/* ── Bind static events ───────────────────────────────────────────────────── */
function bindEvents() {
  // Tabs
  document.querySelectorAll('.tab').forEach(t =>
    t.addEventListener('click', () => { currentTab = t.dataset.tab; setTab(t); render(); })
  );

  // Search
  const si = document.getElementById('search-input');
  const cb = document.getElementById('btn-clear-search');
  si.addEventListener('input', () => {
    searchQuery = si.value.trim();
    cb.classList.toggle('visible', searchQuery.length > 0);
    render();
  });
  cb.addEventListener('click', () => { si.value = ''; searchQuery = ''; cb.classList.remove('visible'); render(); });

  // Close / hide
  document.getElementById('btn-close').addEventListener('click', () => window.recall.hideWindow());

  // Export
  document.getElementById('btn-export').addEventListener('click', async () => {
    const json = await window.recall.exportVault();
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `recall-vault-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
  });

  // Expanded overlay close
  document.getElementById('exp-close').addEventListener('click', closeExpanded);
  document.getElementById('expanded-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeExpanded();
  });
}

/* ── Tab switch ───────────────────────────────────────────────────────────── */
function setTab(el) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
}

/* ── Render ───────────────────────────────────────────────────────────────── */
function render() {
  let items = currentTab === 'recent' ? currentData.recent : currentData.vault;

  // Search filter (live)
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = items.filter(i =>
      i.content.toLowerCase().includes(q) || i.label.toLowerCase().includes(q)
    );
  }

  // Sort vault: pinned first
  if (currentTab === 'vault') {
    items = [...items].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  }

  const list = document.getElementById('item-list');
  const empty = document.getElementById('empty-state');

  if (items.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'flex';
    empty.querySelector('p').textContent = searchQuery ? 'No results' : 'Nothing here yet';
    empty.querySelector('span').textContent = searchQuery ? 'Try a different search' :
      (currentTab === 'recent' ? 'Copy any text to start' : 'Save items from Recent to keep them');
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = items.map(item => renderItem(item)).join('');
  attachItemEvents(list, items);
}

/* ── Render single item ───────────────────────────────────────────────────── */
function typeEmoji(type) {
  return { link: '🔗', github: '', code: '📄', text: '📋' }[type] || '📋';
}

function renderItem(item) {
  const isVault = currentTab === 'vault';
  const now = Date.now();

  let metaLine = '';
  let expiryBar = '';

  if (!isVault && item.expiresAt) {
    const left = item.expiresAt - now;
    const pct = Math.max(0, Math.min(100, (left / (24 * 60 * 60 * 1000)) * 100));
    const fillClass = pct < 10 ? 'crit' : pct < 25 ? 'warn' : '';
    const leftStr = left < 3600000 ? `${Math.max(0, Math.floor(left/60000))}m left` :
                    left < 86400000 ? `${Math.floor(left/3600000)}h left` : '24h';
    metaLine = leftStr;
    expiryBar = `<div class="expiry-bar"><div class="expiry-fill ${fillClass}" style="width:${pct}%"></div></div>`;
  } else if (isVault) {
    const d = new Date(item.savedAt || item.copiedAt);
    metaLine = `Saved ${d.toLocaleDateString()}`;
  }

  const pinnedClass = item.pinned ? 'pinned' : '';

  const actions = isVault ? `
    <button class="act-btn" data-action="copy" title="Copy">
      <svg viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="8" height="9" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M3 11V3a1 1 0 011-1h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
    </button>
    <button class="act-btn" data-action="pin" title="${item.pinned ? 'Unpin' : 'Pin to top'}">
      <svg viewBox="0 0 16 16" fill="none"><path d="M10 2l-4 4 1 1-3 3h4l1 1-1 4 2-2 2 2-1-4 1-1h4l-3-3 1-1-4-4z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>
    </button>
    <button class="act-btn danger" data-action="delete" title="Delete">
      <svg viewBox="0 0 16 16" fill="none"><path d="M3 5h10M6 5V3h4v2M6 8v4M10 8v4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
    </button>
  ` : `
    <button class="act-btn" data-action="copy" title="Copy">
      <svg viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="8" height="9" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M3 11V3a1 1 0 011-1h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
    </button>
    <button class="act-btn save" data-action="save" title="Save to Vault">
      <svg viewBox="0 0 16 16" fill="none"><path d="M8 3v7M5 7l3 3 3-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
    </button>
    <button class="act-btn danger" data-action="delete" title="Delete">
      <svg viewBox="0 0 16 16" fill="none"><path d="M3 5h10M6 5V3h4v2M6 8v4M10 8v4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
    </button>
  `;

  return `
    <li class="item ${pinnedClass}" data-id="${item.id}">
      <div class="item-type-icon">${typeEmoji(item.type)}</div>
      <div class="item-body">
        <div class="item-label">${escHtml(item.label)}</div>
        ${metaLine ? `<div class="item-meta">${escHtml(metaLine)}</div>` : ''}
        ${expiryBar}
      </div>
      <div class="item-actions">${actions}</div>
    </li>
  `;
}

/* ── Attach event listeners to rendered items ──────────────────────────────── */
function attachItemEvents(list, items) {
  list.querySelectorAll('.item').forEach(el => {
    const id = el.dataset.id;
    const item = items.find(i => i.id === id);
    if (!item) return;

    // Click row → expand
    el.addEventListener('click', e => {
      if (e.target.closest('.act-btn')) return;
      openExpanded(item);
    });

    // Action buttons
    el.querySelectorAll('.act-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        handleAction(btn.dataset.action, id, item);
      });
    });
  });
}

async function handleAction(action, id, item) {
  if (action === 'copy')   { await window.recall.copyItem(id); flashCopied(); }
  if (action === 'delete') { currentTab === 'vault' ? window.recall.deleteVault(id) : window.recall.deleteRecent(id); }
  if (action === 'save')   { await window.recall.saveToVault(id); showNotifBar('Saved to Vault ✓', 'info', 2000); }
  if (action === 'pin')    { await window.recall.pinVault(id); }
}

/* ── Expanded view ─────────────────────────────────────────────────────────── */
function openExpanded(item) {
  expandedId = item.id;
  const overlay = document.getElementById('expanded-overlay');
  document.getElementById('exp-label').textContent = item.label;

  // Meta
  const isVault = currentTab === 'vault';
  const d = new Date(item.copiedAt);
  let meta = `Copied ${d.toLocaleDateString()} ${d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;
  if (isVault && item.savedAt) meta += ` · Saved ${new Date(item.savedAt).toLocaleDateString()}`;
  document.getElementById('exp-meta').textContent = meta;

  // Content (selectable)
  document.getElementById('exp-content').textContent = item.content;

  // Source
  const src = document.getElementById('exp-source');
  if (item.source && item.source !== 'Clipboard' && /^https?:\/\//i.test(item.source)) {
    src.textContent = `↗ Copied from ${new URL(item.source).hostname}`;
    src.onclick = () => window.recall.openSource(item.source);
  } else {
    src.textContent = '';
    src.onclick = null;
  }

  // Actions
  const acts = document.getElementById('exp-actions');
  if (isVault) {
    acts.innerHTML = `
      <button class="action-btn primary" id="exp-copy">Copy</button>
      <button class="action-btn secondary" id="exp-rename">Rename</button>
      <button class="action-btn del" id="exp-del">Delete</button>
    `;
    acts.querySelector('#exp-copy').onclick = () => { window.recall.copyItem(item.id); flashCopied(); closeExpanded(); };
    acts.querySelector('#exp-rename').onclick = () => startRename(item);
    acts.querySelector('#exp-del').onclick = () => { window.recall.deleteVault(item.id); closeExpanded(); };
  } else {
    acts.innerHTML = `
      <button class="action-btn primary" id="exp-copy">Copy</button>
      <button class="action-btn secondary" id="exp-save">Save to Vault</button>
      <button class="action-btn del" id="exp-del">Delete</button>
    `;
    acts.querySelector('#exp-copy').onclick = () => { window.recall.copyItem(item.id); flashCopied(); closeExpanded(); };
    acts.querySelector('#exp-save').onclick = async () => { await window.recall.saveToVault(item.id); closeExpanded(); showNotifBar('Saved to Vault ✓', 'info', 2000); };
    acts.querySelector('#exp-del').onclick = () => { window.recall.deleteRecent(item.id); closeExpanded(); };
  }

  overlay.classList.remove('hidden');
}

function closeExpanded() {
  document.getElementById('expanded-overlay').classList.add('hidden');
  expandedId = null;
}

function startRename(item) {
  const label = document.getElementById('exp-label');
  const old = item.label;
  label.innerHTML = `<input class="rename-input" id="ri" value="${escHtml(old)}" maxlength="80"/>`;
  const inp = document.getElementById('ri');
  inp.focus(); inp.select();
  async function confirm() {
    const val = inp.value.trim();
    if (val && val !== old) { await window.recall.renameVault(item.id, val); }
    label.textContent = val || old;
  }
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') confirm(); if (e.key === 'Escape') { label.textContent = old; } });
  inp.addEventListener('blur', confirm);
}

/* ── Vault nudge (in-app) ──────────────────────────────────────────────────── */
function checkNudges() {
  const now = Date.now();
  const nudge = currentData.vault.find(item => {
    const last = item.lastAccessed || item.savedAt;
    return now - last > 7 * 24 * 60 * 60 * 1000 && !item._nudgedInApp;
  });
  if (nudge && nudge.id !== pendingNudgeId) {
    pendingNudgeId = nudge.id;
    nudge._nudgedInApp = true;
    showNotifBar(`"${nudge.label}" — unused for 7+ days. Still need it?`, 'warn', 0, [
      { text: 'Keep', cb: () => { window.recall.dismissNudge(nudge.id); hideNotifBar(); } },
      { text: 'Delete', cb: () => { window.recall.deleteVault(nudge.id); hideNotifBar(); } }
    ]);
    // Also show badge
    document.getElementById('notif-badge').style.display = 'flex';
  }
}

/* ── Notification bar ──────────────────────────────────────────────────────── */
let notifTimer = null;
function showNotifBar(msg, type='info', duration=3000, btns=[]) {
  const bar = document.getElementById('notif-bar');
  bar.className = `notif-bar ${type}`;
  bar.innerHTML = `<span class="notif-text">${escHtml(msg)}</span>` +
    btns.map((b,i) => `<button data-ni="${i}">${escHtml(b.text)}</button>`).join('');
  btns.forEach((b,i) => bar.querySelector(`[data-ni="${i}"]`).addEventListener('click', b.cb));
  if (notifTimer) clearTimeout(notifTimer);
  if (duration > 0) notifTimer = setTimeout(hideNotifBar, duration);
}
function hideNotifBar() {
  document.getElementById('notif-bar').className = 'notif-bar hidden';
  document.getElementById('notif-badge').style.display = 'none';
  pendingNudgeId = null;
}

/* ── Flash "Copied" feedback ───────────────────────────────────────────────── */
function flashCopied() { showNotifBar('Copied to clipboard ✓', 'info', 1500); }

/* ── Utils ───────────────────────────────────────────────────────────────────*/
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
