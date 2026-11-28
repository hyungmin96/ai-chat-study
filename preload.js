const { contextBridge, ipcRenderer } = require('electron');

// 구독하고 해제 함수를 돌려준다
const on = (channel, cb) => {
  const f = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, f);
  return () => ipcRenderer.removeListener(channel, f);
};

contextBridge.exposeInMainWorld('api', {
  listMap: () => ipcRenderer.invoke('listMap'),
  getTimeline: (id) => ipcRenderer.invoke('getTimeline', id),
  search: (text) => ipcRenderer.invoke('search', text),
  grade: (entryId, result) => ipcRenderer.invoke('grade', entryId, result),
  save: (item) => ipcRenderer.invoke('save', item),
  ask: (question, model, chatId, reqId, template) => ipcRenderer.invoke('ask', question, model, chatId, reqId, template),
  onAskText: (cb) => on('askText', cb),
  split: (item) => ipcRenderer.invoke('split', item),
  reparent: (nodeId, parentId) => ipcRenderer.invoke('reparent', nodeId, parentId),
  transfer: (item) => ipcRenderer.invoke('transfer', item),
  onMapChanged: (cb) => on('mapChanged', cb),
  listChats: () => ipcRenderer.invoke('listChats'),
  readChat: (id) => ipcRenderer.invoke('readChat', id),
  remove: (item) => ipcRenderer.invoke('remove', item),
  removeTurn: (chatId, at) => ipcRenderer.invoke('removeTurn', chatId, at),
  removeChat: (chatId) => ipcRenderer.invoke('removeChat', chatId),
  rename: (id, title) => ipcRenderer.invoke('rename', id, title),
  place: (items) => ipcRenderer.invoke('place', items),
  resetPlaces: (items) => ipcRenderer.invoke('resetPlaces', items),
  label: (ids, text) => ipcRenderer.invoke('label', ids, text),
  link: (item) => ipcRenderer.invoke('link', item),
  unlink: (source, target) => ipcRenderer.invoke('unlink', source, target),
  removeMany: (ids) => ipcRenderer.invoke('removeMany', ids),
  relocate: (item) => ipcRenderer.invoke('relocate', item),
  arrange: (items, groups) => ipcRenderer.invoke('arrange', items, groups),
  nest: (names, target) => ipcRenderer.invoke('nest', names, target),
  ungroup: (name) => ipcRenderer.invoke('ungroup', name),
  copyNodes: (items) => ipcRenderer.invoke('copyNodes', items),
  addNode: (item) => ipcRenderer.invoke('addNode', item),
  editEntry: (entryId, value) => ipcRenderer.invoke('editEntry', entryId, value),
  nameLink: (source, target, name) => ipcRenderer.invoke('nameLink', source, target, name),
  batch: (calls, label) => ipcRenderer.invoke('batch', calls, label),
  undo: () => ipcRenderer.invoke('undo'),
  onUndone: (cb) => on('undone', cb),
  openNode: (id, practice) => ipcRenderer.invoke('openNode', id, practice),
  gradeNode: (id, result) => ipcRenderer.invoke('gradeNode', id, result),
  practice: (live) => ipcRenderer.invoke('practice', live),
  onPracticeEnd: (cb) => on('practiceEnd', cb),
  review: (state) => ipcRenderer.invoke('review', state),
  getReview: () => ipcRenderer.invoke('getReview'),
  onReview: (cb) => on('review', cb),
  reviewNext: (id) => ipcRenderer.invoke('reviewNext', id),
  onReviewNext: (cb) => on('reviewNext', cb),
  closeNode: () => ipcRenderer.invoke('closeNode'),
  sidePane: (n) => ipcRenderer.invoke('sidePane', n),
  askMic: () => ipcRenderer.invoke('askMic'),
  transcribe: (wav) => ipcRenderer.invoke('transcribe', wav),
});
