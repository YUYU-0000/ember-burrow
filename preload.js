const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desk', {
  ready: () => ipcRenderer.send('app:ready'),
  grab: (x, y) => ipcRenderer.send('win:grab', x, y),
  drag: (x, y) => ipcRenderer.send('win:drag', x, y),
  release: () => ipcRenderer.send('win:release'),
  isPinned: () => ipcRenderer.invoke('win:isPinned'),
  togglePin: () => ipcRenderer.invoke('win:togglePin'),
  isAutoStart: () => ipcRenderer.invoke('app:isAutoStart'),
  toggleAutoStart: () => ipcRenderer.invoke('app:toggleAutoStart'),
  update: () => ipcRenderer.invoke('app:update'),
  quit: () => ipcRenderer.send('app:quit'),
  copy: (text) => ipcRenderer.invoke('app:copy', text),
});
