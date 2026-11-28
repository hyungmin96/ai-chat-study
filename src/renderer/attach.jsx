import { useState, useEffect, useRef } from 'react';

const MAX = 20 * 1024 * 1024;
const COUNT = 5;
const TEXT_MAX = 500000; // 글 파일은 통째로 모델에 보내므로 한 채팅의 합을 막는다

// 보내면 안 되는 이유(없으면 빈 글). all: 이 채팅에서 보낸 것과 입력창의 첨부, waiting: 입력창의 첨부
export function blockReason(cli, all, waiting) {
  if (waiting.length > COUNT) return `첨부는 ${COUNT}개까지예요.`;
  if (cli === 'codex' && all.some((f) => f.kind === 'pdf')) return 'GPT 모델은 PDF를 못 읽어요. 다른 모델을 골라 주세요.';
  if (all.reduce((n, f) => n + (f.kind === 'text' ? f.size : 0), 0) > TEXT_MAX) return '글 파일이 너무 커요. 한 채팅에서 합쳐 500KB까지 보낼 수 있어요.';
  return '';
}

// 긴 변 2000px JPEG로 줄인다(사진의 회전 정보도 반영). 못 읽는 형식(HEIC 등)은 원본을 보내 main에서 바꾼다
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // 투명한 부분은 흰색
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  } catch { return file; }
}

// 입력창의 첨부: 목록, 안내(note), 휴대폰 QR 창(pop: null = 닫힘, {qr?, error?}), 끌어다 놓기
export function useAttachments() {
  const [list, setList] = useState([]);
  const [note, setNote] = useState(null); // {text, err}
  const [adding, setAdding] = useState(0);
  const [pop, setPop] = useState(null);
  const [over, setOver] = useState(false);
  useEffect(() => window.api.onAttached((a) => {
    setList((l) => [...l, { ...a, from: '폰' }]); setPop(null); setNote({ text: '휴대폰에서 사진이 도착했어요.' });
  }), []);
  useEffect(() => {
    if (!pop) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setPop(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [!!pop]);
  const fail = (text) => setNote({ text, err: true });
  const add = async (files) => {
    setNote(null); setAdding((n) => n + 1);
    for (const file of files) {
      try {
        if (file.size > MAX) { fail('파일 하나는 20MB까지예요.'); continue; }
        const photo = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
        const body = photo ? await shrink(file) : file;
        const r = await window.api.attach(file.name, new Uint8Array(await body.arrayBuffer()));
        if (r.error) fail(r.error); else setList((l) => [...l, { ...r, from: '맥' }]);
      } catch { fail('파일을 첨부하지 못했어요.'); }
    }
    setAdding((n) => n - 1);
  };
  const remove = (file) => { window.api.detach(file); setList((l) => l.filter((f) => f.file !== file)); setNote(null); };
  const togglePop = async () => {
    if (pop) { setPop(null); return; }
    setPop({});
    const r = await window.api.phone().catch(() => ({ error: '휴대폰 연결을 켜지 못했어요.' }));
    setPop((now) => now && r); // 그사이 닫았으면 다시 열지 않는다
  };
  const files = (e) => e.dataTransfer.types.includes('Files');
  const drop = {
    onDragOver: (e) => { if (files(e)) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
    onDrop: (e) => { if (files(e)) { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); } },
  };
  return { list, setList, note, setNote, adding: adding > 0, add, remove, pop, setPop, togglePop, over, drop };
}

// 첨부 목록. onRemove가 없으면 보낸 문답의 것(빼기 없음)
export function Atts({ items, onRemove }) {
  if (!items?.length) return null;
  return (
    <div className="atts">{items.map((a) => (
      <div key={a.file} className={`atc ${a.kind}`} title={a.name}>
        {a.kind === 'image'
          ? <><img src={a.url} alt={a.name} />{a.from && <em>{a.from}</em>}</>
          : <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4" /></svg><span><b>{a.name}</b><small>{Math.max(1, Math.round(a.size / 1024)).toLocaleString('ko-KR')}KB</small></span></>}
        {onRemove && <button type="button" aria-label={`${a.name} 빼기`} onClick={() => onRemove(a.file)}>×</button>}
      </div>))}</div>
  );
}

// 마이크 왼쪽의 파일·이미지 첨부 버튼과 이미지 창
export function AttachButtons({ att }) {
  const anyInput = useRef(null);
  const imageInput = useRef(null);
  const picked = (e) => { att.add([...e.target.files]); e.target.value = ''; };
  const open = (input) => { att.setPop(null); input.current.click(); };
  const { pop } = att;
  return (<>
    <input type="file" ref={anyInput} multiple hidden onChange={picked} />
    <input type="file" ref={imageInput} accept="image/*" multiple hidden onChange={picked} />
    <button type="button" className="tool" id="attFile" aria-label="파일 첨부" title="파일 첨부 (이미지·PDF·텍스트)" onClick={() => open(anyInput)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 11-8.6 8.6a5 5 0 0 1-7-7l9-9a3.3 3.3 0 0 1 4.7 4.7l-9 9a1.7 1.7 0 0 1-2.4-2.4L15.5 7" /></svg></button>
    <button type="button" className="tool" id="attImg" aria-label="이미지 첨부" title="이미지 첨부" aria-expanded={!!pop} onClick={att.togglePop}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 18 5-5 4 4 3-3 4 4" /></svg></button>
    {pop && <div className="attPop" role="group" aria-label="이미지 첨부">
      <button type="button" className="btn" onClick={() => open(imageInput)}>이 맥에서 사진 고르기</button>
      {pop.qr && <img className="qr" src={pop.qr} alt="휴대폰으로 사진 보내기 QR" />}
      <small role="status">{pop.error || (pop.qr ? <>휴대폰 카메라로 QR을 열면<br />찍은 사진이 여기 입력창에 바로 붙어요.<br />맥과 같은 Wi-Fi·핫스팟이어야 해요.</> : '휴대폰 연결을 켜는 중…')}</small>
    </div>}
  </>);
}
