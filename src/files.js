// 첨부 파일: 보내기 전에는 <dir>/pending, 답을 받은 문답의 것은 <dir>/files(대화 파일에는 {file, name, kind, size}만 남고, 문답을 지우면 chats가 지운다)
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const MAX = 20 * 1024 * 1024;
const COUNT = 5;
const IMAGE = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i;
const BAD_TYPE = '이미지·PDF·글(UTF-8) 파일만 첨부할 수 있어요.';
const BAD_IMAGE = '이미지를 읽지 못했어요.';

const isText = (bytes) => {
  if (bytes.includes(0)) return false;
  try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return true; } catch { return false; }
};
// 화면과 휴대폰이 줄여 보낸 사진은 JPEG라 그대로 두고, 그쪽에서 못 읽은 형식(HEIC 등)만 macOS sips로 바꾼다
const toJpeg = (from, to) => new Promise((resolve) => {
  execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-Z', '2000', from, '--out', to], { timeout: 60000 },
    (e) => resolve(!e && fs.existsSync(to))); // 못 읽는 파일도 종료코드 0이라 결과 파일을 본다
});

function open(dir) {
  const waiting = path.join(dir, 'pending');
  const kept = path.join(dir, 'files');
  fs.rmSync(waiting, { recursive: true, force: true }); // 지난 실행에서 보내지 않은 첨부
  const pending = new Map(); // file → 첨부. 저장하는 중이면 null(개수에는 든다)
  const at = (base, file) => path.join(base, path.basename(file));
  const located = (base, list = []) => list.map((f) => ({ ...f, path: at(base, f.file) }));

  async function add(name, bytes, imagesOnly) {
    if (!(bytes instanceof Uint8Array) || typeof name !== 'string') throw new Error('bad file');
    if (bytes.length > MAX) return { error: '파일 하나는 20MB까지예요.' };
    if (pending.size >= COUNT) return { error: `첨부는 ${COUNT}개까지예요.` };
    const image = IMAGE.test(name);
    const pdf = !image && Buffer.from(bytes.subarray(0, 5)).toString() === '%PDF-';
    const kind = image ? 'image' : pdf ? 'pdf' : bytes.length && isText(bytes) ? 'text' : null;
    if (!kind || (imagesOnly && !image)) return { error: BAD_TYPE };
    const id = randomUUID();
    const file = `${id}.${{ image: 'jpg', pdf: 'pdf', text: 'txt' }[kind]}`;
    const out = at(waiting, file);
    pending.set(file, null);
    try {
      fs.mkdirSync(waiting, { recursive: true });
      if (image && !(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) {
        const raw = at(waiting, `${id}${path.extname(name).toLowerCase()}.raw`);
        fs.writeFileSync(raw, bytes);
        const ok = await toJpeg(raw, out);
        fs.rmSync(raw, { force: true });
        if (!ok) { pending.delete(file); return { error: BAD_IMAGE }; }
      } else fs.writeFileSync(out, bytes);
      // 이름은 프롬프트에도 들어가므로 줄바꿈을 없앤다
      const meta = { file, name: name.replace(/\s+/g, ' ').slice(0, 100), kind, size: fs.statSync(out).size };
      pending.set(file, meta);
      return { ...meta, url: pathToFileURL(out).href };
    } catch (e) { pending.delete(file); throw e; }
  }

  function drop(file) {
    if (!pending.get(file)) return;
    pending.delete(file);
    fs.rmSync(at(waiting, file), { force: true });
  }
  // 보내는 동안은 대기 목록에서 빼고(그 사이 새 첨부를 받는다), 실패하면 back, 성공하면 keep
  const take = (names = []) => {
    const list = names.map((n) => pending.get(n)).filter(Boolean);
    list.forEach((f) => pending.delete(f.file));
    return located(waiting, list);
  };
  const back = (list) => list.forEach(({ path: _, ...f }) => pending.set(f.file, f));
  const keep = (list) => list.map(({ path: from, ...f }) => {
    fs.mkdirSync(kept, { recursive: true });
    fs.renameSync(from, at(kept, f.file));
    return f;
  });
  // 저장한 첨부: AI에 보낼 때는 경로, 화면에는 file:// 주소
  const saved = (list) => located(kept, list).filter((f) => fs.existsSync(f.path));
  const view = (list = []) => list.map((f) => ({ ...f, url: pathToFileURL(at(kept, f.file)).href }));

  return { add, drop, take, back, keep, saved, view };
}

module.exports = { open, MAX };
