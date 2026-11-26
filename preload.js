const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  listMap: () => ipcRenderer.invoke('listMap'),
  getTimeline: (id) => ipcRenderer.invoke('getTimeline', id),
  save: (item) => ipcRenderer.invoke('save', item),
  ask: (question) => ipcRenderer.invoke('ask', question),
  compare: (idA, idB) => ipcRenderer.invoke('compare', idA, idB),
});
