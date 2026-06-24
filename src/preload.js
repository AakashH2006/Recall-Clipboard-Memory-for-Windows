const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('recall', {
  getData:          ()           => ipcRenderer.invoke('get-data'),
  copyItem:         (id)         => ipcRenderer.invoke('copy-item', id),
  deleteRecent:     (id)         => ipcRenderer.invoke('delete-recent', id),
  saveToVault:      (id)         => ipcRenderer.invoke('save-to-vault', id),
  deleteVault:      (id)         => ipcRenderer.invoke('delete-vault', id),
  renameVault:      (id, name)   => ipcRenderer.invoke('rename-vault', { id, name }),
  pinVault:         (id)         => ipcRenderer.invoke('pin-vault', id),
  openSource:       (url)        => ipcRenderer.invoke('open-source', url),
  exportVault:      ()           => ipcRenderer.invoke('export-vault'),
  dismissNudge:     (id)         => ipcRenderer.invoke('dismiss-vault-nudge', id),
  search:           (q)          => ipcRenderer.invoke('search', q),
  hideWindow:       ()           => ipcRenderer.invoke('hide-window'),
  onDataUpdate:     (cb)         => ipcRenderer.on('data-update', (_, d) => cb(d)),
});
