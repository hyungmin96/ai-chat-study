import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import TEMPLATES from '../templates';
import EXAMPLE_ANSWERS from '../template-examples.json';
import Md from './md';
import { Combo } from './widgets';
import { ERR_DEL, useStored, api, FIND } from './shared';
import { chain } from './graph';

// 붙일 지식을 고르는 폼(상위 바꾸기). top이 있으면 지식을 고르지 않는 버튼(run(null))을 더한다
export function PickNode({ others, note, ok, fail, top, run, onClose, ...rest }) {
  const [to, setTo] = useState(others[0]?.id);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const go = async (target) => {
    setBusy(true); setFailed(false);
    try { await run(target); } catch { setFailed(true); setBusy(false); }
  };
  return (
    <form {...rest} onSubmit={(e) => { e.preventDefault(); go(to); }}>
      {others.length > 0 && <div className="f">붙일 지식<Combo opts={others.map((n) => ({ v: n.id, t: n.title }))} value={to} onChange={setTo} label="붙일 지식" field /></div>}
      <p className="note">{note}</p>
      {failed && <div className="err" role="alert">{fail}</div>}
      <div className="row"><button className="btn pri" disabled={busy || !to}>{ok}</button>
        {top && <button type="button" className="btn" disabled={busy} onClick={() => go(null)}>{top}</button>}
        <button type="button" className="btn" disabled={busy} onClick={onClose}>취소</button></div>
    </form>
  );
}
// 지도 위에 잠깐 뜨는 상자(우클릭 메뉴·카테고리 입력). 바깥을 누르거나 Esc면 닫힌다.
export function Pop({ x, y, onClose, children, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current, r = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - r.width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - r.height - 8))}px`;
    (el.querySelector('input,button:not(:disabled)') || el).focus(); // 모두 비활성이어도 Esc가 먹게
  }, [x, y]);
  useEffect(() => {
    const away = (e) => { if (!ref.current.contains(e.target)) onClose(); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [onClose]);
  const key = (e) => {
    if (e.defaultPrevented) return; // 안쪽 목록(Combo)이 처리한 키
    if (e.key === 'Escape') onClose();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...ref.current.querySelectorAll('button:not(:disabled)')];
    all[(all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return <div className="pop" ref={ref} tabIndex={-1} onKeyDown={key} {...rest}>{children}</div>;
}
export function DeleteDialog({ node, onDelete, onClose }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements;
    setBusy(true);
    try { await onDelete({ nodeId: node.id, chats: f.chats.checked, spread: f.spread.checked }); } catch { setFailed(true); }
  };
  return (
    <dialog className="dlg" id="delDlg" aria-labelledby="delTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector('[type=button]').focus(); } }} onClose={onClose}>
      {/* 체크박스에서 Enter를 눌러 바로 지워지지 않게 한다 */}
      <form onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Enter' && e.target.type === 'checkbox') e.preventDefault(); }}>
        <h2 id="delTitle">「{node.title}」 지식을 지울까요?</h2>
        <p className="note">노드와 이 지식의 문답을 지워요. 앱을 끄기 전까지 ⌘/Ctrl+Z로 되돌릴 수 있어요(지운 채팅 내용은 돌아오지 않아요). 딸린 연관 지식은 앞 지식에 이어져요.</p>
        <label><input type="checkbox" name="chats" />이 문답이 나온 채팅 내용도 지우기</label>
        <label><input type="checkbox" name="spread" />다른 지식에 복사한 내용도 지우기</label>
        {failed && <div className="err" role="alert">{ERR_DEL}</div>}
        <div className="row"><button type="button" className="btn" onClick={onClose}>취소</button><button className="btn danger" disabled={busy}>삭제</button></div>
      </form>
    </dialog>
  );
}
// 몇 가지 중 하나를 고르는 확인창. done(고른 값) · 취소·Esc는 done(null)
// options: [값, 글, 모양, 설명, 비활성]. 설명이 있으면 선택지를 세로로 놓는다
export function ChoiceDialog({ title, note, options, done }) {
  const tall = options.some((o) => o[3]);
  const buttons = options.map(([value, text, tone = '', desc, off]) => <button key={value} className={`btn ${tone}`} disabled={off} onClick={() => done(value)}>{text}{desc && <small>{desc}</small>}</button>);
  return (
    <dialog className="dlg" id="askDlg" aria-labelledby="askTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector('.row button').focus(); } }} onClose={() => done(null)}>
      <h2 id="askTitle">{title}</h2>
      {note && <p className="note">{note}</p>}
      {tall && <div className="opts">{buttons}</div>}
      <div className="row"><button className="btn" onClick={() => done(null)}>취소</button>{!tall && buttons}</div>
    </dialog>
  );
}
// 답변 템플릿 고르기. 예시는 저장해 둔 답이라 AI를 부르지 않는다. `이 템플릿 사용`만 적용한다.
export function TemplateBox({ value, onPick, onClose }) {
  const [sel, setSel] = useState(value);
  const answer = EXAMPLE_ANSWERS[sel];
  return (
    <dialog className="dlg tplDlg" id="tplDlg" aria-labelledby="tplTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector(':checked').focus(); } }} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onPick(sel); onClose(); }}>
        <h2 id="tplTitle">답변 템플릿</h2>
        <div className="tplBody">
          <fieldset aria-label="템플릿">
            {TEMPLATES.map((t) => <label key={t.id}><input type="radio" name="template" value={t.id} checked={sel === t.id} onChange={() => setSel(t.id)} /><span>{t.name}</span><small>{t.desc}</small></label>)}
          </fieldset>
          <div className="preview" tabIndex={0} key={sel}>
            <p className="tag">저장된 예시 · Claude Sonnet · {answer.length}자</p>
            <div className="me">철학이란 무엇인가</div>
            <Md className="ai" text={answer} />
          </div>
        </div>
        <p className="note">개념 질문(‘~란 무엇인가’)에 적용돼요. 예시는 저장해 둔 답이라 지침을 고치거나 다른 모델을 고르면 실제 답이 다를 수 있어요.</p>
        <div className="row"><button type="button" className="btn" onClick={onClose}>닫기</button><button className="btn pri">이 템플릿 사용</button></div>
      </form>
    </dialog>
  );
}
// 지식 검색 상자(Spotlight처럼 화면 위쪽에 뜬다). Enter로 검색하고, Esc나 바깥을 누르면 닫기만 한다.
const SEARCH_MODES = [['title', '제목만'], ['body', '내용'], ['both', '제목+내용'], ['vec', '연관높은순']];
const highlight = (text, q) => {
  const w = q.trim();
  if (!w) return text;
  return text.split(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
};
function foundNote(f, q, mode) {
  const where = f.inTitle ? '제목 일치' : f.inBody ? '본문 일치' : '단어 일치 없음';
  if (mode === 'vec') return `연관 ${f.score.toFixed(2)} · ${where}`;
  if (f.inTitle || !f.snip) return `제목 ${f.inTitle}곳 · 본문 ${f.inBody}곳`;
  return <>본문: "{highlight(f.snip, q)}"</>;
}
export function SearchBox({ text, onSearch, onPick, onClose }) {
  const [none, setNone] = useState(false);
  const [mode, setMode] = useStored('searchMode', 'both');
  const [q, setQ] = useState(text);
  const [found, setFound] = useState([]);
  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => api.find(q, mode).then((r) => { if (!stale) setFound(r); }, () => { if (!stale) setFound([]); }), mode === 'vec' ? 300 : 80);
    return () => { stale = true; clearTimeout(t); };
  }, [q, mode]);
  return (
    <dialog className="spot" id="searchDlg" aria-label="지식 검색" ref={(el) => { if (el && !el.open) el.showModal(); }} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <label>{FIND}<input id="mapSearch" aria-label="지식 검색어" placeholder="제목과 본문에서 검색" autoComplete="off" defaultValue={text}
        onFocus={(e) => e.target.select()} onChange={(e) => { setNone(false); setQ(e.target.value); }}
        onKeyDown={async (e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!await onSearch(e.currentTarget.value)) setNone(true);
        }} /></label>
      <div className="methods" role="radiogroup" aria-label="검색 방식">
        {SEARCH_MODES.map(([value, name]) => <label key={value}><input type="radio" name="searchMode" value={value} checked={mode === value} onChange={() => setMode(value)} /> {name}</label>)}
      </div>
      {found.length > 0 && <ul className="cands" aria-label="검색 후보">
        {found.map((f) => <li key={f.id}><button type="button" data-node={f.id} onClick={() => onPick(f.id, q, found.map((x) => x.id))}>
          <span className="t">{highlight(f.title, q)}</span><span className="s">{foundNote(f, q, mode)}</span></button></li>)}
      </ul>}
      {none && <p role="status">맞는 지식이 없어요.</p>}
    </dialog>
  );
}
export function GroupDialog({ parent, count, rename, taken, onMake, onClose }) {
  const [bad, setBad] = useState(false);
  return (
    <dialog className="dlg formDlg" id="groupDlg" aria-labelledby="groupTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector('input').focus(); } }} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); const name = e.currentTarget.elements.group.value.trim(); if ((count || rename) && taken(name)) return setBad(true); onMake(name); }}>
        <h2 id="groupTitle">{rename ? `「${rename}」 이름 수정` : count ? `${count}개를 ${parent ? `「${parent}」의 하위` : '새'} 그룹으로 지정` : parent ? `「${parent}」의 새 하위 그룹` : '새 그룹'}</h2>
        <input type="text" name="group" maxLength={30} required pattern=".*\S.*" placeholder="그룹 이름" aria-label="그룹 이름" autoComplete="off" defaultValue={rename} onChange={() => setBad(false)} />
        {bad && <p className="hint" role="alert">같은 이름의 그룹이 있어요. 다른 이름을 넣어 주세요.</p>}
        <div className="row"><button type="button" className="btn" onClick={onClose}>취소</button><button className="btn accent">{rename ? '바꾸기' : count ? '지정' : '만들기'}</button></div>
      </form>
    </dialog>
  );
}
export function ImportDialog({ files, skipped, up, onImport, onClose }) {
  const groups = [...up.keys()];
  const [on, setOn] = useState(() => files.map(() => true));
  const [mode, setMode] = useState(groups.length ? 'old' : 'new');
  const [old, setOld] = useState(groups[0] || '');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const chosen = on.flatMap((yes, i) => (yes ? [i] : [])), group = (mode === 'old' ? old : name).trim();
    if (!chosen.length) return setError('파일을 하나 이상 골라 주세요');
    if (!group) return setError('그룹 이름을 적어 주세요');
    setBusy(true);
    try { await onImport(chosen, group); } catch { setBusy(false); setError('가져오지 못했어요. 파일을 확인해 주세요.'); }
  };
  return (
    <dialog className="dlg formDlg" id="importDlg" aria-labelledby="importTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector('input').focus(); } }} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id="importTitle">md 가져오기</h2>
        <fieldset><legend>고른 파일 — 파일 1개 = 노드 1개</legend>
          {files.map((file, i) => <label key={i}><input type="checkbox" checked={on[i]} onChange={() => { setOn(on.map((x, j) => (j === i ? !x : x))); setError(''); }} />{file}</label>)}
        </fieldset>
        {skipped.length > 0 && <p className="note" role="status">읽을 수 없어 건너뛴 파일: {skipped.join(', ')}</p>}
        <fieldset><legend>어느 그룹에 넣을까요?</legend>
          <label><input type="radio" name="to" checked={mode === 'old'} disabled={!groups.length} onChange={() => setMode('old')} />있는 그룹</label>
          <select size={5} aria-label="있는 그룹" value={old} disabled={!groups.length} onChange={(e) => { setOld(e.target.value); setMode('old'); setError(''); }}>
            {groups.map((g) => <option key={g} value={g}>{chain(up, g).join(' / ')}</option>)}
          </select>
          <label><input type="radio" name="to" checked={mode === 'new'} onChange={() => setMode('new')} />새 그룹</label>
          <input type="text" maxLength={30} placeholder="새 그룹 이름" aria-label="새 그룹 이름" autoComplete="off" value={name} onFocus={() => setMode('new')} onChange={(e) => { setName(e.target.value); setError(''); }} />
        </fieldset>
        {error && <p className="note" role="alert">{error}</p>}
        <div className="row"><button type="button" className="btn" onClick={onClose}>취소</button><button className="btn accent" disabled={busy}>가져오기</button></div>
      </form>
    </dialog>
  );
}
// 채팅의 문답 하나 또는 채팅 전체 삭제 확인
export function DropDialog({ title, note, ok = '삭제', tone = 'danger', error = ERR_DEL, onDrop, onClose }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onDrop(); } catch { setFailed(true); }
  };
  return (
    <dialog className="dlg" id="dropDlg" aria-labelledby="dropTitle" ref={(el) => { if (el && !el.open) { el.showModal(); el.querySelector('[type=button]').focus(); } }} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id="dropTitle">{title}</h2>
        <p className="note">{note}</p>
        {failed && <div className="err" role="alert">{error}</div>}
        <div className="row"><button type="button" className="btn" onClick={onClose}>취소</button><button className={`btn ${tone}`} disabled={busy}>{ok}</button></div>
      </form>
    </dialog>
  );
}
