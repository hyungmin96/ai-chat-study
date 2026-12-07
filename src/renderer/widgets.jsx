import { flushSync } from 'react-dom';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import Md from './md';
import { reducedMotion, api, DOWN, CHECK, XI } from './shared';
import { Timeline } from './entries';

export function Typing({ text }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) return;
    if (reducedMotion()) { setN(text.length); return; }
    const id = requestAnimationFrame(() => setN((m) => Math.min(text.length, m + Math.ceil((text.length - m) / 8))));
    return () => cancelAnimationFrame(id);
  }, [text, n]);
  return <Md className="ai" text={text.slice(0, n)} asks />;
}
// 지식 창 맨 아래: 이 지식에 덧붙인 지식(이름 없는 연결선의 출발)의 버튼. 누르면 버튼 위에 그 문답을 펼친다(읽기만).
// 여러 개를 함께 펼치며 펼침은 저장하지 않는다
export function Attach({ items }) {
  const [open, setOpen] = useState([]);
  const row = useRef(null);
  const down = () => { const box = row.current.closest('.page, .cellBody, .pscroll'); box.scrollTop = box.scrollHeight; };
  const flip = (id) => { flushSync(() => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))); down(); };
  if (!items.length) return null;
  return (
    <div className="att">
      {items.filter((n) => open.includes(n.id)).map((n) => <AttachBox key={n.id} {...n} onLoad={down} />)}
      <div className="attBtns" ref={row}>{items.map((n) => <button key={n.id} title={n.title} aria-expanded={open.includes(n.id)} onClick={() => flip(n.id)}>{n.title}</button>)}</div>
    </div>
  );
}
function AttachBox({ id, title, onLoad }) {
  const entries = useTimeline(id);
  // 문답은 늦게 도착하므로 처음 채워질 때 한 번 더 맨 아래로
  useLayoutEffect(() => { if (entries.length) onLoad(); }, [entries.length > 0]);
  return <section className="attBox nowheel" aria-label={title}><h3>{title}</h3><Timeline entries={entries} /></section>;
}
// 한 지식의 문답. 지도가 바뀌면 다시 읽는다
function useTimeline(id) {
  const [entries, setEntries] = useState([]);
  useEffect(() => {
    const load = () => api.getTimeline(id).then(setEntries);
    load();
    return api.onMapChanged(load);
  }, [id]);
  return entries;
}
// 목록은 아래로 펼친다. 창 아래를 넘을 때만 위로.
export function Combo({ opts, value, onChange, label, field }) {
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const [up, setUp] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const list = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  useLayoutEffect(() => { if (open && list.current.getBoundingClientRect().bottom > window.innerHeight - 8) setUp(true); }, [open]);
  const show = () => { setAct(Math.max(0, opts.findIndex((o) => o.v === value))); setUp(false); setOpen(true); };
  const pick = (v) => { onChange(v); setOpen(false); btn.current.focus(); };
  const key = (e) => {
    const k = e.key;
    if (!open) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); show(); } return; }
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setAct((a) => (a + (k === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(opts[act].v); }
    else if (k === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (k === 'Tab') setOpen(false);
  };
  const cur = opts.find((o) => o.v === value) || opts[0];
  return (
    <div className={'cb' + (field ? ' field' : '') + (up ? ' up' : '')} ref={box}>
      <button type="button" ref={btn} className="cb-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}><span>{cur.t}</span>{DOWN}</button>
      {open && <ul className="cb-list" role="listbox" ref={list}>{opts.map((o, i) => (
        <li key={o.v} role="option" aria-selected={o.v === value} className={i === act ? 'act' : ''}
          ref={i === act ? (el) => { el?.scrollIntoView({ block: 'nearest' }); } : null}
          onMouseMove={() => setAct(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.v)}><span>{o.t}</span>{CHECK}</li>))}</ul>}
    </div>
  );
}
export async function saveAt(item) {
  return { mode: item.mode, id: await api.save(item) };
}
export const wikiProps = (go) => {
  const hit = (e) => {
    const el = e.target.closest?.('[data-wl]');
    if (!el || String(window.getSelection())) return;
    e.preventDefault();
    go(el.dataset.wl);
  };
  return { onClick: hit, onKeyDown: (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target.matches?.('span[data-wl]:not([contenteditable])') && !e.target.isContentEditable) hit(e); } };
};
export const titled = (nodes, title) => nodes.find((n) => n.title.trim() === title.trim());
// 화면 항목을 문답(내 질문부터 다음 질문 전까지) 단위로 묶는다
export const byTurn = (items) => items.reduce((all, x) => { if (x.t === 'me' || !all.length) all.push([]); all.at(-1).push(x); return all; }, []);
// 이름 있는 연결선으로 직접 이어진 지식(만든 순). 줄을 누르면 옆 칸에 더한다. base: 창의 기준 지식
export function Related({ id, base, nodes, links, cells, onAdd }) {
  const list = links.filter((l) => l.name && (l.source === id || l.target === id)).map((l) => {
    const out = l.source === id;
    return { id: out ? l.target : l.source, name: l.name, arrow: out ? '→' : '←' };
  });
  if (!list.length) return null;
  return (
    <section className="rel"><small>연관 지식 {list.length}</small>
      {list.map((n) => (
        <button key={n.id + n.arrow} className="btn" disabled={n.id === base} aria-pressed={n.id === base ? undefined : cells.includes(n.id)} onClick={() => onAdd(n.id)}>
          <span>{nodes.find((x) => x.id === n.id)?.title}</span>
          <span className="nm">{n.id === base ? '지금 보는 지식' : `${n.name} ${n.arrow}`}</span>
        </button>))}
    </section>
  );
}
// 옆 칸: 연관 지식 하나의 문답(읽기만)
export function Cell({ id, title, big, flash, onBig, onClose, after, children }) {
  const entries = useTimeline(id);
  return (
    <section className={`cell${big ? ' big' : ''}${flash ? ' flash' : ''}`} data-id={id}>
      <div className="ch" title="두 번 눌러 크게" onDoubleClick={onBig}><h2>{title}</h2>
        <button className="x" aria-label="옆 칸 닫기" onClick={onClose} onDoubleClick={(e) => e.stopPropagation()}>{XI}</button></div>
      <div className="cellBody">{children}<Timeline entries={entries} />{after}</div>
    </section>
  );
}
