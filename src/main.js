const { app, BrowserWindow, Tray, Menu, globalShortcut, clipboard, nativeImage, ipcMain, Notification, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// ─── Low-RAM flags ────────────────────────────────────────────────────────────
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=128');
app.commandLine.appendSwitch('disable-background-networking');

// ─── Single instance lock ─────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// ─── Simple JSON store (no native module issues) ──────────────────────────────
const DATA_FILE = path.join(app.getPath('userData'), 'recall-data.json');

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {}
  return { recent: [], vault: [] };
}

function saveData(data) {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(data), 'utf8'); } catch {}
}

// ─── State ────────────────────────────────────────────────────────────────────
let tray = null;
let win = null;
let data = loadData();
let lastClip = clipboard.readText();
let pollInterval = null;
let cleanupInterval = null;
let notifiedIds = new Set();

// ─── Helpers ──────────────────────────────────────────────────────────────────
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function detectType(text) {
  if (/^https?:\/\//i.test(text)) {
    const ghMatch = text.match(/github\.com\/([^/]+\/[^/\s?#]+)/i);
    if (ghMatch) return { type: 'github', label: `GitHub Repo · ${ghMatch[1]}` };
    try { return { type: 'link', label: `Link · ${new URL(text).hostname}` }; } catch {}
  }
  if (/^```[\s\S]*```$/.test(text.trim()) || /^\s*(function|const |let |var |def |import |class |#include|<\?php)/m.test(text))
    return { type: 'code', label: 'Code Snippet' };
  return { type: 'text', label: text.slice(0, 40) + (text.length > 40 ? '…' : '') };
}

function addItem(text, source) {
  // Duplicate check
  const existing = data.recent.find(i => i.content === text);
  if (existing) { existing.copiedAt = Date.now(); saveData(data); sendUpdate(); return; }

  const { type, label } = detectType(text);
  data.recent.unshift({
    id: genId(), content: text, label, type,
    source: source || 'Unknown', copiedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    notified: false
  });
  // Keep max 200 items in RAM
  if (data.recent.length > 200) data.recent = data.recent.slice(0, 200);
  saveData(data);
  sendUpdate();
}

function sendUpdate() {
  if (win && !win.isDestroyed()) win.webContents.send('data-update', data);
}

// ─── Clipboard polling (light: 800ms) ────────────────────────────────────────
function startPolling() {
  pollInterval = setInterval(() => {
    try {
      const text = clipboard.readText();
      if (text && text !== lastClip && text.trim().length > 0) {
        lastClip = text;
        addItem(text, 'Clipboard');
      }
    } catch {}
  }, 800);
}

// ─── Expiry & notifications (every 2 min) ────────────────────────────────────
function runCleanup() {
  const now = Date.now();

  // Fire expiry warnings (< 1hr left, once per item)
  data.recent.forEach(item => {
    const left = item.expiresAt - now;
    if (left > 0 && left < 60 * 60 * 1000 && !item.notified) {
      item.notified = true;
      notify('Recall — Item expiring soon', `"${item.label}" disappears in under an hour.`, () => {
        showWindow();
      });
    }
  });

  // Remove expired
  const before = data.recent.length;
  data.recent = data.recent.filter(i => i.expiresAt > now);
  if (data.recent.length !== before) sendUpdate();

  // Vault inactivity nudges (7+ days untouched)
  data.vault.forEach(item => {
    const lastTouch = item.lastAccessed || item.savedAt;
    if (now - lastTouch > 7 * 24 * 60 * 60 * 1000 && !notifiedIds.has(item.id)) {
      notifiedIds.add(item.id);
      notify('Recall — Vault item unused', `"${item.label}" hasn't been used in 7+ days. Still need it?`, () => {
        showWindow();
      });
    }
  });

  saveData(data);
}

// ─── Native notifications ─────────────────────────────────────────────────────
function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: false });
  if (onClick) n.on('click', onClick);
  n.show();
}

// ─── Window ───────────────────────────────────────────────────────────────────
function createWindow() {
  win = new BrowserWindow({
    width: 420,
    height: 640,
    minWidth: 360,
    minHeight: 480,
    show: false,
    frame: false,
    resizable: true,
    skipTaskbar: true,
    icon: path.join(__dirname, 'icons', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  win.loadFile(path.join(__dirname, 'popup.html'));

  win.on('blur', () => { if (win && !win.isDestroyed()) win.hide(); });
  win.on('close', (e) => { e.preventDefault(); win.hide(); });
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();

  // Position near tray (bottom-right)
  const { screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = display.workAreaSize;
  win.setPosition(sw - 440, sh - 660);

  win.show();
  win.focus();
  win.webContents.send('data-update', data);
}

// ─── Tray ─────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, 'icons', 'tray.png');
  let img;
  try {
    img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) throw new Error('empty');
  } catch {
    // fallback: generate from base64
    const b64 = `iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAApUlEQVR4nGNgGOmAkViFUd4n/pNq+LKtFgTNZ6KV5cTqI+gAci0nVj9RIUBLQNABxMQjJfqJCgFyHUGMPrwKarK+UxT/yKBlGidWu7AKUtNiQg4ZfImQlr7HZv7gC4FRB9AbsBBS0DyV4ySlltRm/zDHJTfgITDgDiAYBfiCjxpgwENgwB1A1VxATnQNeAgMuAMGXy7A1XKhFhh0DZIBbxOOggEHADqlNGmNYRkxAAAAAElFTkSuQmCC`;
    img = nativeImage.createFromDataURL(`data:image/png;base64,${b64}`);
  }

  tray = new Tray(img);
  tray.setToolTip('Recall — Clipboard Memory');

  const menu = Menu.buildFromTemplate([
    { label: 'Open Recall', click: showWindow },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.exit(0); } }
  ]);

  tray.on('click', showWindow);
  tray.setContextMenu(menu);
}

// ─── IPC handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('get-data', () => data);

ipcMain.handle('copy-item', (_, id) => {
  const item = [...data.recent, ...data.vault].find(i => i.id === id);
  if (item) { clipboard.writeText(item.content); item.lastAccessed = Date.now(); saveData(data); }
});

ipcMain.handle('delete-recent', (_, id) => {
  data.recent = data.recent.filter(i => i.id !== id);
  saveData(data); sendUpdate();
});

ipcMain.handle('save-to-vault', (_, id) => {
  const idx = data.recent.findIndex(i => i.id === id);
  if (idx === -1) return;
  const [item] = data.recent.splice(idx, 1);
  item.savedAt = Date.now(); item.lastAccessed = Date.now();
  delete item.expiresAt; delete item.notified;
  data.vault.unshift(item);
  saveData(data); sendUpdate();
});

ipcMain.handle('delete-vault', (_, id) => {
  data.vault = data.vault.filter(i => i.id !== id);
  notifiedIds.delete(id);
  saveData(data); sendUpdate();
});

ipcMain.handle('rename-vault', (_, { id, name }) => {
  const item = data.vault.find(i => i.id === id);
  if (item) { item.label = name; saveData(data); sendUpdate(); }
});

ipcMain.handle('pin-vault', (_, id) => {
  const item = data.vault.find(i => i.id === id);
  if (item) { item.pinned = !item.pinned; saveData(data); sendUpdate(); }
});

ipcMain.handle('open-source', (_, url) => {
  if (url && /^https?:\/\//i.test(url)) shell.openExternal(url);
});

ipcMain.handle('export-vault', () => {
  return JSON.stringify(data.vault, null, 2);
});

ipcMain.handle('dismiss-vault-nudge', (_, id) => {
  notifiedIds.add(id);
  const item = data.vault.find(i => i.id === id);
  if (item) { item.lastAccessed = Date.now(); saveData(data); }
});

ipcMain.handle('search', (_, query) => {
  const q = query.toLowerCase();
  return {
    recent: data.recent.filter(i => i.content.toLowerCase().includes(q) || i.label.toLowerCase().includes(q)),
    vault: data.vault.filter(i => i.content.toLowerCase().includes(q) || i.label.toLowerCase().includes(q))
  };
});

ipcMain.handle('hide-window', () => { if (win) win.hide(); });

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createTray();
  createWindow();

  // Global hotkey: Ctrl+Shift+V
  globalShortcut.register('CommandOrControl+Shift+V', showWindow);

  startPolling();
  cleanupInterval = setInterval(runCleanup, 2 * 60 * 1000);
  runCleanup(); // run once on start

  app.on('second-instance', showWindow);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (pollInterval) clearInterval(pollInterval);
  if (cleanupInterval) clearInterval(cleanupInterval);
});

app.on('window-all-closed', () => {}); // Keep alive via tray
