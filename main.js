const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const esbuild = require('esbuild');
const store = require('./src/store');
const ai = require('./src/ai');

// shortcut: 개발 실행 전용 앱이라 시작할 때마다 화면을 번들한다(npm start·테스트 모두 `electron .` 한 경로). 배포하게 되면 빌드 단계로 뺀다.
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'src/renderer/app.jsx')],
  bundle: true, outdir: path.join(__dirname, 'dist'), jsx: 'automatic', logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' },
});

const db = store.open(process.env.APP_DB || path.join(app.getPath('userData'), 'knowledge.db'));

ipcMain.handle('listMap', () => db.listMap());
ipcMain.handle('getTimeline', (_e, id) => db.getTimeline(id));
ipcMain.handle('save', (_e, item) => db.save(item));
ipcMain.handle('ask', (_e, question) => ai.ask(question, db.listMap().nodes));
ipcMain.handle('compare', (_e, idA, idB) => {
  const full = (id) => ({ ...db.getNode(id), entries: db.getTimeline(id) });
  return ai.compare(full(idA), full(idB));
});

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280, height: 800, title: '지식 지도', backgroundColor: '#f7f8f3',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, 'src/renderer/index.html'));
});
app.on('window-all-closed', () => app.quit());
