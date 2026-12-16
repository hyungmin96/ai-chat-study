const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, protocol, shell, systemPreferences } = require('electron');
const esbuild = require('esbuild');
const store = require('./src/store');
const ai = require('./src/ai');
const chats = require('./src/chats');
const files = require('./src/files');
const phone = require('./src/phone');
const qrcode = require('qrcode-generator');
const speech = require('./src/speech');
const vaults = require('./src/vault');
const recalls = require('./src/recall');

if (app.isPackaged) {
  try {
    const out = require('node:child_process').execFileSync(process.env.SHELL || '/bin/zsh', ['-ilc', 'echo __PATH__$PATH'], { encoding: 'utf8', timeout: 5000 });
    const found = out.match(/__PATH__(.*)/);
    if (found) process.env.PATH = found[1];
  } catch {}
}

// shortcut: 개발 실행 전용 앱이라 시작할 때마다 화면을 번들한다(npm start·테스트 모두 `electron .` 한 경로). 배포하게 되면 빌드 단계로 뺀다.
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'src/renderer/app.jsx')],
  bundle: true, outdir: path.join(__dirname, 'dist'), jsx: 'automatic', logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' },
});

const dbFile = process.env.APP_DB || path.join(app.getPath('userData'), 'knowledge.db');
const base = store.open(dbFile);
const oldVault = path.join(app.getPath('documents'), 'ai-chat-study');
const vaultDir = vaults.rootFor(process.env, dbFile, app.isPackaged ? oldVault : path.join(__dirname, 'knowledge'));
if (vaultDir !== oldVault && !process.env.APP_VAULT && !process.env.APP_DB) vaults.adopt(oldVault, vaultDir);
const vault = vaults.open(vaultDir, base);
const recall = recalls.open(path.dirname(dbFile), base);
const profiles = require('./src/profile').open(path.dirname(dbFile), ai.profile());
const READS = new Set(['listMap', 'getTimeline', 'getNode', 'recentQuestions', 'search', 'hasNode', 'saved']);
let due;
const touch = () => { due ||= setImmediate(() => { due = null; syncVault(); }); };
const db = Object.fromEntries(Object.entries(base).map(([name, fn]) => [name, READS.has(name) || typeof fn !== 'function' ? fn
  : (...args) => { const result = fn(...args); touch(); return result; }]));
const notices = { applied: [], rejected: [] };
const syncVault = (startup) => {
  const r = vault.sync(startup);
  if (!r.applied.length && !r.rejected.length) return;
  notices.applied.push(...r.applied);
  notices.rejected.push(...r.rejected);
  if (r.applied.length) {
    recall.refresh().catch((e) => console.error('recall', e.message));
    main?.webContents.send('mapChanged', true);
    detail?.webContents.send('mapChanged');
  }
  main?.webContents.send('vault');
};
protocol.registerSchemesAsPrivileged([{ scheme: 'vaultimg', privileges: { standard: true, secure: true } }]);
const talkDir = path.join(path.dirname(dbFile), 'chats');
const talks = chats.open(talkDir);
const uploads = files.open(talkDir);

// 화면 테스트는 창을 띄우지 않고 돈다. 가짜 CLI(FAKE_CLI_DIR)로 켜면 기본이고, APP_HIDDEN=0이면 보인다
const hidden = process.env.APP_HIDDEN ? process.env.APP_HIDDEN === '1' : !!process.env.FAKE_CLI_DIR;
if (hidden) app.dock?.hide();

ipcMain.handle('vaultNotices', () => ({ applied: notices.applied.splice(0), rejected: notices.rejected.splice(0) }));
let picked = [];
ipcMain.handle('pickMd', async () => {
  const r = await dialog.showOpenDialog(main, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Markdown', extensions: ['md'] }] });
  if (r.canceled) return null;
  const skipped = [];
  picked = r.filePaths.flatMap((file) => {
    try {
      const note = vaults.readNote(file);
      if (/\.md$/i.test(file) && note.title && note.answer) return [{ file, note }];
    } catch {}
    skipped.push(path.basename(file));
    return [];
  });
  return { files: picked.map((f) => path.basename(f.file)), skipped };
});
ipcMain.handle('importMd', (_e, items, group) => {
  const name = String(group || '').trim().slice(0, 30);
  if (!name || !Array.isArray(items) || !items.length) throw new Error('bad import');
  const notes = items.map(({ index, x, y }) => {
    const { file, note } = picked[index];
    return { title: note.title, answer: vault.localize(note.answer, path.dirname(file)), x, y };
  });
  const calls = [...(db.listMap().groups.some((g) => g.name === name) ? [] : [['addGroup', name]]), ['importNotes', notes, name]];
  const ids = db.batch(calls, `md ${notes.length}개 가져오기`).at(-1);
  detail?.webContents.send('mapChanged');
  return ids;
});
ipcMain.handle('listMap', () => db.listMap());
ipcMain.handle('getTimeline', (_e, id) => db.getTimeline(id));
ipcMain.handle('search', (_e, text) => db.search(text));
ipcMain.handle('find', (_e, text, mode) => recall.find(text, mode));
let recing = null;
ipcMain.handle('recommend', async (_e, id) => {
  recing?.abort();
  const c = (recing = new AbortController());
  try { return await recall.recommend(id, c.signal); } finally { if (recing === c) recing = null; }
});
ipcMain.handle('cancelRec', () => recing?.abort());
ipcMain.handle('ignoreRec', (_e, a, b) => recall.ignore(a, b));
ipcMain.handle('grade', (_e, entryId, result) => {
  db.grade(entryId, result);
  main.webContents.send('mapChanged', true); // true: 지도에서 고른 노드는 그대로 둔다
});
ipcMain.handle('gradeNode', (_e, id, result) => {
  db.gradeNode(id, result);
  main.webContents.send('mapChanged', true);
});
// '가리고 떠올리기': 시작하면 열린 지식 창을 닫고, 끝나면 연습 중에 연 지식 창의 제한을 푼다
ipcMain.handle('practice', (_e, on) => { if (on) detail?.close(); else detail?.webContents.send('practiceEnd'); });
ipcMain.handle('save', (_e, item) => {
  const id = db.save(item);
  refreshDetail(); // 열려 있는 지식 창에 덧붙인 문답을 반영
  return id;
});
// 나누기·덧대기는 지식 창에서 하므로 본 창 지도를 다시 읽게 한다
const reshape = (fn) => (_e, ...args) => {
  const id = fn(...args);
  main.webContents.send('mapChanged');
  return id;
};
ipcMain.handle('split', reshape((item) => db.split(item)));
ipcMain.handle('transfer', reshape((item) => db.transfer(item)));
// 상위만 바뀌므로 지식 창은 새로 고치지 않고 다시 읽게 해 켜 둔 토글을 남긴다
ipcMain.handle('reparent', (_e, nodeId, parentId) => {
  db.setParent(nodeId, parentId);
  main.webContents.send('mapChanged', true);
  detail?.webContents.send('mapChanged');
});
ipcMain.handle('listChats', () => talks.list());
ipcMain.handle('readChat', (_e, id) => talks.read(id).map((t) => ({ ...t, files: uploads.view(t.files), saved: db.saved(t.question, t.answer) })));
// 지우는 채팅 문답이 지도에 저장돼 있으면 지식에서도 뺀다
const forget = (turns) => {
  const gone = turns.flatMap((t) => db.removeTurn(t.question, t.answer));
  if (gone.includes(detailNode)) detail?.close(); else refreshDetail();
};
// 채팅의 문답 하나 삭제. 대화에 문답이 안 남으면 true
ipcMain.handle('removeTurn', (_e, id, at) => {
  forget(talks.read(id).filter((t) => t.at === at));
  return talks.drop(id, at);
});
ipcMain.handle('removeChat', (_e, id) => {
  forget(talks.read(id));
  talks.clear(id);
});
// 지식 삭제: DB에서 지우고, 고른 경우 대화 파일의 같은 문답도 지운다
ipcMain.handle('remove', (_e, { nodeId, chats, spread }) => {
  const turns = db.remove({ nodeId, spread });
  if (nodeId === detailNode) detail?.close(); else refreshDetail();
  return { chats: chats ? talks.remove(turns) : [], turns: turns.map((t) => ({ ...t, saved: db.saved(t.question, t.answer) })) };
});
// 지운 지식을 보던 지식 창은 닫고, 아니면 다시 읽게 한다
const refresh = () => { if (detailNode && !db.hasNode(detailNode)) detail?.close(); else refreshDetail(); };
ipcMain.handle('removeMany', (_e, ids, dissolve, whole) => {
  const turns = db.removeMany(ids, dissolve, whole);
  refresh();
  return turns.map((t) => ({ ...t, saved: db.saved(t.question, t.answer) }));
});
ipcMain.handle('arrange', (_e, items, groups) => db.arrange(items, groups));
ipcMain.handle('nest', (_e, names, target) => db.nest(names, target));
ipcMain.handle('ungroup', (_e, name) => db.ungroup(name));
ipcMain.handle('copyNodes', (_e, items) => db.copyNodes(items));
ipcMain.handle('addNode', (_e, item) => db.createNode(item));
ipcMain.handle('editEntry', (_e, entryId, value) => {
  db.editEntry(entryId, value);
  if (_e.sender === main.webContents) detail?.webContents.send('mapChanged');
  main.webContents.send('mapChanged', true); // 고친 지식 창은 스스로 다시 읽는다
});
  const found = ai.profile() ? await profiles.find(question).catch((err) => { console.error('profile', err.message); return { picks: [] }; }) : { picks: [] };
ipcMain.on('saveNow', (e, name, ...args) => {
  try {
    if (!['rename', 'editEntry', 'createNode'].includes(name)) throw new Error(`bad save: ${name}`);
    db[name](...args);
    e.returnValue = true;
  } catch { e.returnValue = false; }
});
ipcMain.handle('rename', (_e, id, title) => { db.rename(id, title); refreshDetail(); });
ipcMain.handle('place', (_e, items) => db.place(items));
ipcMain.handle('scatter', (_e, items) => db.scatter(items));
ipcMain.handle('label', (_e, ids, text) => db.label(ids, text));
// 선이 바뀌면 열려 있는 지식 창의 연관 지식 목록만 다시 읽게 한다
const relink = (fn) => (_e, ...args) => { fn(...args); detail?.webContents.send('mapChanged'); };
ipcMain.handle('link', relink((item) => db.link(item)));
ipcMain.handle('unlink', relink((source, target) => db.unlink(source, target)));
ipcMain.handle('nameLink', relink((source, target, name) => db.nameLink(source, target, name)));
ipcMain.handle('batch', relink((calls, label) => db.batch(calls, label)));
// 되돌리기는 두 창 어디서든 누르고, 알림과 지도 갱신은 본 창이 한다
ipcMain.handle('undo', () => {
  const r = db.undo();
  if (r && !r.failed) refresh();
  main.webContents.send('undone', r);
});
ipcMain.handle('ask', async (e, question, model, chatId, reqId, template, fileIds) => {
  const nodes = db.listMap().nodes.map((n) => ({ ...n, questions: db.recentQuestions(n.id) }));
  const history = (chatId ? talks.read(chatId) : []).map((t) => ({ ...t, files: uploads.saved(t.files) }));
  const now = uploads.take(fileIds);
  let r;
  try {
    r = await ai.ask(question, nodes, history, model,
      (text) => { if (!e.sender.isDestroyed()) e.sender.send('askText', reqId, text); }, template, now, profiles.format(found.picks));
  } catch (err) { uploads.back(now); throw err; } // 첨부는 입력창으로 돌아가 다시 보낼 수 있다
  // 답을 받은 문답만 파일에 남긴다
  const { answer, tokens, situation } = r;
  const at = new Date().toISOString(); // 문답 하나를 지울 때 이 값으로 찾는다
  const kept = uploads.keep(now);
  const turn = { at, model, question, answer, tokens, situation, ...(kept.length && { files: kept }) };
  return { ...r, at, files: uploads.view(kept), chatId: talks.append(chatId, turn) };
});
// 첨부: 맥에서 고른 파일과 휴대폰이 보낸 사진을 같은 대기 목록에 둔다
ipcMain.handle('attach', (_e, name, bytes) => uploads.add(name, bytes));
ipcMain.handle('detach', (_e, file) => uploads.drop(file));
let phoneUrl; // 업로드 서버는 QR 창을 처음 열 때 켜고 앱이 끝날 때까지 둔다
ipcMain.handle('phone', async () => {
  phoneUrl ||= phone.open(async (name, bytes) => {
    const r = await uploads.add(name, bytes, true);
    if (r.error) return r.error.startsWith('첨부는') ? { error: '맥의 첨부가 가득 찼어요.' } : r;
    main.webContents.send('attached', r);
    return r;
  });
  const url = await phoneUrl();
  if (!url) return { error: '네트워크에 연결되어 있지 않아요. Wi-Fi나 핫스팟에 연결해 주세요.' };
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return { qr: qr.createDataURL(4, 16) };
});
// 음성 입력: macOS 마이크 권한을 묻고, 녹음은 로컬 whisper.cpp로 받아쓴다
const voiceModel = path.join(app.getPath('userData'), 'models', 'ggml-large-v3-turbo-q5_0.bin');
ipcMain.handle('askMic', () => process.platform !== 'darwin' || systemPreferences.askForMediaAccess('microphone'));
ipcMain.handle('transcribe', (_e, wav) => speech.transcribe(wav, voiceModel));
const page = path.join(__dirname, 'src/renderer/index.html');
const createWindow = (options) => {
  const win = new BrowserWindow({
    backgroundColor: '#191919', titleBarStyle: 'hidden', trafficLightPosition: { x: 10, y: 16 }, // 제목 줄 없이 본문 색이 위까지(macOS)
    show: !hidden, ...options,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: !hidden }, // 숨긴 창도 그리기·타이머가 돌게
  });
  // AI 답의 링크가 앱 창을 바꾸지 못하게 하고 http·https만 기본 브라우저로 연다
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
};
let main;
let detail; // 지식 창은 하나만 두고 다시 쓴다
let detailNode; // 지식 창이 보여 주는 지식

// 지식 창의 옆 칸: 한 열의 목표 너비와 최소 너비
const COL = 420, MIN_COL = 360;
let aside = null; // 옆 칸이 있는 동안 기억하는, 칸을 열기 전 창의 {x, width}
// 옆 칸이 있으면 새로 고침(reload) 대신 다시 읽게 해 칸과 토글을 남긴다
const refreshDetail = () => (aside ? detail?.webContents.send('mapChanged') : detail?.reload());
const narrow = () => { if (aside) detail?.setBounds({ ...detail.getBounds(), ...aside }); aside = null; };
// 칸 수 n에 맞게 창을 오른쪽으로 넓히고(화면 밖이면 왼쪽으로) {base: 기준 지식 너비, cols: 열 수}를 돌려준다
ipcMain.handle('sidePane', (_e, n) => {
  if (!detail || !n) { narrow(); return null; }
  const bounds = detail.getBounds();
  const area = require('electron').screen.getDisplayMatching(bounds).workArea; // screen은 앱 준비 뒤에만 쓸 수 있다
  if (ai.profile()) profiles.refresh().catch((e) => console.error('profile', e.message));
  aside ||= { x: bounds.x, width: bounds.width };
  const base = Math.min(aside.width, area.width - MIN_COL);
  const cols = Math.min(n, Math.max(1, Math.floor((area.width - base) / MIN_COL)));
  const width = Math.min(area.width, base + cols * COL);
  detail.setBounds({ ...bounds, x: Math.max(area.x, Math.min(aside.x, area.x + area.width - width)), width });
  return { base, cols };
});


ipcMain.handle('toPanel', (_e, id) => {
  main.webContents.send('showPanel', String(id));
  main.show(); main.focus();
  detail?.close();
});
ipcMain.handle('openNode', (_e, id, practice) => {
  if (!detail) {
    detail = createWindow({ width: 960, height: 600, backgroundColor: '#252525' });
    detail.on('closed', () => { detail = null; aside = null; });
  }
  // 옆 칸을 열어 둔 지식을 다시 누르면 그대로 둔다(떠올리기는 새로 연다)
  if (aside && String(id) === detailNode && !practice) { if (!hidden) detail.show(); return; }
  narrow(); // 다른 지식으로 바뀌면 옆 칸을 모두 닫고 원래 너비
  detailNode = String(id);
  detail.loadFile(page, { query: { node: detailNode, ...(practice && { practice: '1' }) } });
  if (!hidden) detail.show();
});
app.whenReady().then(() => {
  protocol.handle('vaultimg', (request) => {
    const name = new URL(request.url).pathname.slice(1);
    const data = vault.readImage(name);
    const type = name.endsWith('.svg') ? 'image/svg+xml' : `image/${name.split('.').pop().replace('jpg', 'jpeg')}`;
    return data ? new Response(data, { headers: { 'content-type': type } }) : new Response(null, { status: 404 });
  });
  syncVault(true);
  try { vault.watch(() => syncVault()); } catch (e) { console.error('vault', e.message); }
  app.on('will-quit', () => vault.sync());
  main = createWindow({ width: 1280, height: 800, title: 'map' });
  main.on('closed', () => app.quit());
  main.loadFile(page);
  main.webContents.once('did-finish-load', () => recall.warm().catch((e) => console.error('recall', e.message)));
});
app.on('window-all-closed', () => app.quit());
