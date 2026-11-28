// 대화 파일: <dir>/<id>.jsonl, 한 줄에 문답 1개({at, model, question, answer, situation, placement, files?}). 지식 삭제(remove)·채팅 삭제(drop·clear) 말고는 덧붙이기만 한다.
// 첨부 파일은 <dir>/files에 있다(src/files.js).
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function open(dir) {
  const file = (id) => {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`bad chat id: ${id}`);
    return path.join(dir, `${id}.jsonl`);
  };

  const read = (id) => fs.readFileSync(file(id), 'utf8').split('\n').flatMap((line) => {
    try {
      const t = JSON.parse(line);
      return typeof t?.question === 'string' && typeof t.answer === 'string' ? [t] : [];
    } catch { return []; } // 빈 줄·깨진 줄은 건너뛴다
  });

  // shortcut: 목록을 만들 때마다 모든 파일을 읽는다. 대화가 수천 개가 되면 색인을 둔다.
  function list() {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .filter((f) => /^[0-9a-f-]{36}\.jsonl$/.test(f))
      .map((f) => { const id = f.slice(0, -6); return { id, turns: read(id) }; })
      .filter((c) => c.turns.length)
      .sort((a, b) => String(b.turns.at(-1).at).localeCompare(String(a.turns.at(-1).at)))
      .map((c) => ({ id: c.id, title: c.turns[0].question }));
  }

  function append(id, turn) {
    const chatId = id || randomUUID();
    const f = file(chatId);
    fs.mkdirSync(dir, { recursive: true });
    const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    // 쓰다 끊긴 마지막 줄에 이어 붙지 않게 줄을 바꾼다
    fs.appendFileSync(f, (old && !old.endsWith('\n') ? '\n' : '') + JSON.stringify(turn) + '\n');
    return chatId;
  }

  // 남길 문답으로 파일을 다시 쓴다. 지운 문답의 첨부도 지운다. 남는 문답이 없으면 파일을 지우고 true
  function rewrite(id, kept) {
    const names = (turns) => turns.flatMap((t) => (t.files || []).map((f) => path.basename(f.file)));
    const stay = new Set(names(kept));
    const gone = names(read(id)).filter((f) => !stay.has(f));
    if (!kept.length) fs.unlinkSync(file(id));
    else {
      const tmp = `${file(id)}.tmp`; // 쓰다 끊겨도 원본이 남게 바꿔치기한다
      fs.writeFileSync(tmp, kept.map((t) => JSON.stringify(t) + '\n').join(''));
      fs.renameSync(tmp, file(id));
    }
    gone.forEach((f) => fs.rmSync(path.join(dir, 'files', f), { force: true }));
    return !kept.length;
  }

  // 질문·답이 같은 문답 줄을 지운다. 문답이 남지 않아 지운 대화 id들을 돌려준다.
  function remove(pairs) {
    const key = (t) => JSON.stringify([t.question, t.answer]);
    const gone = new Set(pairs.map(key));
    return list().flatMap(({ id }) => {
      const turns = read(id);
      if (!turns.some((t) => gone.has(key(t)))) return [];
      return rewrite(id, turns.filter((t) => !gone.has(key(t)))) ? [id] : [];
    });
  }

  // 대화 하나에서 그 시각의 문답 한 줄만 지운다
  const drop = (id, at) => rewrite(id, read(id).filter((t) => t.at !== at));

  const clear = (id) => rewrite(id, []);

  return { list, read, append, remove, drop, clear };
}

module.exports = { open };
