import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useStored, TREE_DRAG, bookIcon, GEAR } from './shared';
import { membersOf, subsOf } from './graph';

// 지도 왼쪽의 그룹 트리: 하위 그룹 → 그 그룹의 지식 순, 그룹 없는 지식은 맨 아래. 상위가 같은 그룹이면 들여쓴다
// mask: 제목을 가릴 지식(떠올리는 중). onPick이 없으면 누를 수 없다.
export function Tree({ nodes, up, colorOf, picked, mask, still, onPick, onOpen, onMenu, onMove, onPeek }) {
  const [shut, setShut] = useStored('treeShut', []); // 접은 그룹 이름
  const [over, setOver] = useState(null);
  useEffect(() => () => onPeek(null), []);
  const peeks = (g) => ({ onMouseEnter: () => onPeek(g), onMouseLeave: () => onPeek(null), onFocus: (e) => { if (e.target.matches(':focus-visible')) onPeek(g); }, onBlur: () => onPeek(null) });
  const by = new Map(nodes.map((n) => [n.id, n]));
  const target = (key, to) => (onMove ? {
    onDragOver: (e) => { if (!e.dataTransfer.types.includes(TREE_DRAG)) return; e.preventDefault(); e.stopPropagation(); setOver(key); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver((now) => (now === key ? null : now)); },
    onDrop: (e) => { const from = e.dataTransfer.getData(TREE_DRAG); if (!from) return; e.preventDefault(); e.stopPropagation(); setOver(null); onMove(from, to); },
  } : {});
  const row = (key, ic, text, to, tone = '', style) => (
    <button className={`tn${tone}${picked.includes(key) ? ' on' : ''}${over === key ? ' over' : ''}`} style={style} data-key={key} title={text} aria-pressed={picked.includes(key)} disabled={!onPick}
      {...(key[0] === 'g' && peeks(key.slice(2)))}
      draggable={!!onMove} onDragStart={(e) => { e.dataTransfer.setData(TREE_DRAG, key); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setOver(null)} {...target(key, to)}
      onClick={(e) => { if (!still) onPick(key, e); }} onDoubleClick={() => onOpen(key)} onContextMenu={(e) => { e.stopPropagation(); onMenu(key, e); }}>{ic}<span>{text}</span></button>);
  const list = (items) => items.length > 0 && <ul>{items}</ul>;
  const within = (n, g) => (n?.label || '') === g;
  const leaf = (n, dot) => <li key={n.id}>{row(`n:${n.id}`, <>{dot && <i />}{n.concept && bookIcon('개념 노드')}</>, mask(n.id) ? '?' : n.title, n.label || '', dot ? '' : ' n')}{list(nodes.filter((c) => c.parentId === n.id && within(c, n.label || '')).map((c) => leaf(c)))}</li>;
  const roots = (g) => nodes.filter((n) => within(n, g) && !(by.has(n.parentId) && within(by.get(n.parentId), g))).map((n) => leaf(n, !g));
  const group = (g) => {
    const open = !shut.includes(g), tip = `${g} ${open ? '접기' : '펴기'}`;
    return (<li key={`g:${g}`}>
      <div className="gr" style={{ '--g': colorOf(g) }}><button className="fold" aria-label={tip} title={tip} aria-expanded={open}
        onClick={() => setShut(open ? [...shut, g] : shut.filter((x) => x !== g))}><i /></button>{row(`g:${g}`, null, `${g} (${membersOf(nodes, up, g).length})`, g, ' g')}</div>
      {open && list(subsOf(up, g).map(group).concat(roots(g)))}</li>);
  };
  return (
    <div className={over === '' ? 'tbody over' : 'tbody'} {...target('', '')} onContextMenu={(e) => onMenu(null, e)}>
      {list(subsOf(up, '').map(group).concat(roots('')))}
    </div>
  );
}
export const RAIL = 68, CHAT_RAIL = 48, MAP_NEED = 360, MAP_MIN = 240, MAP_FLOOR = 96, PANEL_MIN = 280, PANEL_RAIL = 52, CHAT_MIN = 300, PEEK_MIN = 320, TREE_SQUEEZED = 120;
export function columns({ avail, mapOpen, peek, panelFolded, folded, wide, treeW, panelW, chatW }) {
  if (!mapOpen) {
    if (!peek) return { chat: avail, list: [avail] };
    if (panelFolded) return { chat: avail - PANEL_RAIL, list: [PANEL_RAIL, avail - PANEL_RAIL] };
    const chat = Math.max(CHAT_MIN, Math.min(chatW, avail - 1 - PEEK_MIN));
    return { chat, list: [Math.max(0, avail - 1 - chat), 1, chat] };
  }
  const d2 = folded ? 0 : 1, d4 = peek && !panelFolded ? 1 : 0, need = panelW ? MAP_MIN : MAP_NEED;
  let tree = treeW, panel = !peek ? 0 : panelFolded ? PANEL_RAIL : panelW ? Math.max(PANEL_MIN, panelW) : wide ? 400 : 340, chat = folded ? CHAT_RAIL : Math.max(CHAT_MIN, chatW);
  const rest = () => avail - tree - 5 - d4 - panel - d2 - chat;
  if (panel > PANEL_RAIL && rest() < need) panel = Math.max(PANEL_MIN, panel - (need - rest()));
  if (!folded && rest() < MAP_MIN) chat = Math.max(CHAT_MIN, chat - (MAP_MIN - rest()));
  if (rest() < MAP_FLOOR) tree -= Math.max(0, Math.min(MAP_FLOOR - rest(), tree - TREE_SQUEEZED));
  if (panel > PANEL_RAIL && rest() < MAP_FLOOR) panel = Math.max(PANEL_RAIL, panel - (MAP_FLOOR - rest()));
  const map = Math.max(0, rest());
  return { tree, map, panel, chat, list: [tree, 5, map, ...(d4 ? [d4] : []), ...(panel ? [panel] : []), ...(d2 ? [d2] : []), chat] };
}
export const NARROW = window.matchMedia('(max-width:760px)'); // app.css의 좁은 창 기준과 같다
export function ChatSets({ deps, now, children }) {
  const box = useRef(null), gear = useRef(null);
  const [tiny, setTiny] = useState(false);
  const [at, setAt] = useState(null);
  const spot = () => { const r = gear.current.getBoundingClientRect(); return { right: Math.max(8, Math.min(innerWidth - 238, innerWidth - r.right)), bottom: innerHeight - r.top + 6 }; };
  useLayoutEffect(() => {
    const el = box.current;
    const fit = () => {
      el.classList.remove('tiny');
      const next = [...el.querySelector('.sets').children].reduce((sum, c) => sum + c.offsetWidth + 8, -8) > el.clientWidth;
      el.classList.toggle('tiny', next);
      setTiny(next);
      if (!next || !el.clientWidth) setAt(null);
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, deps);
  useEffect(() => {
    if (!at) return undefined;
    const away = (e) => { if (!box.current.contains(e.target)) setAt(null); };
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setAt(null); gear.current.focus(); } };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); };
  }, [at]);
  const done = () => { if (at) { gear.current.focus(); setAt(null); } };
  return (
    <div className={tiny ? 'outside tiny' : 'outside'} ref={box}>
      {tiny && <small className="now">{now}</small>}
      {tiny && <button type="button" className="x" id="gear" ref={gear} aria-label="채팅 설정" title="채팅 설정" aria-haspopup="dialog" aria-expanded={!!at} onClick={() => setAt(at ? null : spot())}>{GEAR}</button>}
      <div className={at ? 'sets open' : 'sets'} style={at || undefined} role={tiny ? 'dialog' : undefined} aria-label={tiny ? '채팅 설정' : undefined}>{children(done)}</div>
    </div>
  );
}
