import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { api, CHAT_PANEL, UP, NO_WIKI, LINE_KINDS, LOOP_ERR, XI, reducedMotion, ERR_PANEL, WINDOW, clamp } from './shared';
import { Related, Attach, wikiProps, titled, Cell } from './widgets';
import { Timeline, metaLine } from './entries';
import { PlainField, RichField, PanelEntry, Bubble } from './fields';

// 노드를 누르면 뜨는 별도 창(index.html?node=<id>)
export function NodePage({ id, practicing }) {
  const [data, setData] = useState(null);
  const [practice, setPractice] = useState(practicing); // '가리고 떠올리기' 중에 연 창
  const quiz = practicing; // 떠올리기로 연 창: 답을 숨기고 질문만
  const [missing, setMissing] = useState(0);
  useEffect(() => { if (!missing) return undefined; const t = setTimeout(() => setMissing(0), 4000); return () => clearTimeout(t); }, [missing]);
  useEffect(() => api.onPracticeEnd(() => setPractice(false)), []);
  const [cells, setCells] = useState([]); // 옆 칸의 지식 id(연 순)
  const [big, setBig] = useState(null); // 크게 보는 칸
  const [flash, setFlash] = useState(null); // 방금 누른 칸 {id}: 그 칸으로 스크롤하고 잠깐 강조
  const [side, setSide] = useState(null); // 창이 넓어진 모양 {base, cols}
  useEffect(() => { api.sidePane(cells.length).then(setSide); }, [cells.length]);
  useEffect(() => {
    if (!flash || !side) return undefined;
    document.querySelector(`.cell[data-id="${flash.id}"]`)?.scrollIntoView({ block: 'nearest' });
    const t = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(t);
  }, [flash, side]);
  // 크게 보는 칸은 오른쪽 영역의 처음 위치에 놓인다
  useLayoutEffect(() => { if (big) document.getElementById('kpCells')?.scrollTo(0, 0); }, [big]);
  const addCell = (n) => { setCells((c) => (c.includes(n) ? c : [...c, n])); setBig(null); setFlash({ id: n }); };
  const dropCell = (n) => { setCells((c) => c.filter((x) => x !== n)); setBig((b) => (b === n ? null : b)); };
  useEffect(() => {
    // Esc: 크게 보기 해제 → 마지막에 연 칸 → 창 닫기. 목록·확대 그림·입력 폼이 열려 있으면 그쪽이 먼저다
    const esc = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || document.querySelector('dialog[open], .page form')) return;
      if (big) setBig(null); else if (cells.length) dropCell(cells.at(-1)); else window.close();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [cells, big]);
  useEffect(() => {
    const undo = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.code !== 'KeyZ' || e.shiftKey || e.altKey || e.repeat || practice) return;
      if (document.querySelector('dialog[open], .pop') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      e.preventDefault(); api.undo();
    };
    window.addEventListener('keydown', undo);
    return () => window.removeEventListener('keydown', undo);
  }, [practice]);
  const [far, setFar] = useState(false); // 본문을 200px 넘게 내림: 맨 위로 버튼
  const [only, setOnly] = useState(null); // 헷갈린 것만: 켤 때 헷갈렸던 문답 id. '알았어'를 눌러도 다시 켜기 전까지 남는다
  const load = async () => {
    const [m, entries] = await Promise.all([api.listMap(), api.getTimeline(id)]);
    const title = m.nodes.find((n) => n.id === id)?.title;
    document.title = title;
    const subs = await descendants(m.nodes, id);
    setData({ title, entries, subs, nodes: m.nodes, links: m.links });
    // 삭제·덧대기로 없어진 지식의 칸은 닫는다
    const alive = (n) => m.nodes.some((x) => x.id === n);
    setCells((c) => (c.every(alive) ? c : c.filter(alive)));
    setBig((b) => (b && !alive(b) ? null : b));
  };
  useEffect(() => { load(); return api.onMapChanged(load); }, []);
  if (!data) return null;
  const subs = practice ? [] : data.subs; // 떠올리는 중에는 하위·연관 목록이 정답을 알려 준다
  const unsure = () => new Set([data, ...subs].flatMap((n) => n.entries).filter((e) => e.grade === 'unsure').map((e) => e.id));
  const wide = cells.length > 0 && side; // 옆 칸이 보이는 중
  // 떠올리는 중에는 연관 지식 목록이 없다
  const related = (of) => !practice && <Related id={of} base={id} nodes={data.nodes} links={data.links} cells={cells} onAdd={addCell} />;
  // 덧붙인 문답은 정답이 될 수 있어 떠올리는 중, 헷갈린 것만 볼 때는 숨긴다
  const attach = (of) => {
    if (practice || only) return null;
    return <Attach key={of} items={data.links.filter((l) => !l.name && l.target === of)
      .map((l) => ({ id: l.source, title: data.nodes.find((n) => n.id === l.source)?.title }))} />;
  };
  const wiki = wikiProps((title) => {
    const to = titled(data.nodes, title);
    if (to) api.openNode(to.id, practice); else setMissing(Date.now());
  });
  const toTop = (e) => {
    const page = e.currentTarget.closest('.page');
    page.focus({ preventScroll: true }); // 버튼이 사라져도 키보드 초점이 본문에 남게
    page.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return (
    <><div className="drag" /><main className="page" id="kp" tabIndex={-1} {...wiki} onScroll={(e) => setFar(e.currentTarget.scrollTop > 200)}
      style={wide ? { width: side.base, paddingInline: Math.max(20, (side.base - 880) / 2) } : undefined}>
      <header><h1 id="kpTitle">{data.title}</h1>
        {!practice && <button className="x" id="kpToPanel" aria-label="패널로 열기" title="패널로 열기" onClick={() => api.toPanel(id)}>{CHAT_PANEL}</button>}
        {quiz && <button className="btn" id="kpUnsure" aria-pressed={!!only} onClick={() => setOnly(only ? null : unsure())}>헷갈린 것만</button>}</header>
      {only && ![data, ...subs].some((n) => n.entries.some((e) => only.has(e.id))) && <p className="note" role="status">헷갈린 문답이 없어요</p>}
      {related(id)}
      <Timeline entries={data.entries} subs={subs} only={only} id="kpList" quiz={quiz}
        onGrade={async (entryId, result) => { await api.grade(entryId, result); await load(); }}
        editable={!quiz} />
      {attach(id)}
      {far && <button id="toTop" aria-label="맨 위로" title="맨 위로" style={wide ? { left: side.base - 60, right: 'auto' } : undefined} onClick={toTop}>{UP}</button>}
      {missing > 0 && <div className="toast err" id="toast" role="status">{NO_WIKI}</div>}
    </main>
    {wide && <aside id="kpSide" style={{ left: side.base }} {...wiki}>
      <div className="bar2"><span>옆 칸 {cells.length}개</span><button className="btn" id="kpCloseAll" onClick={() => { setCells([]); setBig(null); }}>옆 칸 모두 닫기</button></div>
      <div id="kpCells" className={`${cells.length > side.cols ? 'half' : ''}${big ? ' zoomed' : ''}`} style={{ gridTemplateColumns: `repeat(${side.cols},minmax(0,1fr))` }}>
        {cells.map((n) => <Cell key={n} id={n} title={data.nodes.find((x) => x.id === n)?.title} big={big === n} flash={flash?.id === n}
          onBig={() => setBig(big === n ? null : n)} onClose={() => dropCell(n)} after={attach(n)}>{related(n)}</Cell>)}
      </div>
    </aside>}</>
  );
}
const descendants = (nodes, id) => {
  const below = (p) => nodes.filter((n) => n.parentId === p).flatMap((n) => [n, ...below(n.id)]);
  return Promise.all(below(id).map(async (n) => ({ id: n.id, title: n.title, entries: await api.getTimeline(n.id) })));
};
export const isDraft = (id) => !!id?.startsWith('new:');
const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ').trim();
function draftValue({ title, answer }) {
  const first = answer.trim().split('\n')[0].replace(/^(#{1,6}|>|[-*+]|\d+\.)\s+/, '').slice(0, 40);
  const name = oneLine(title) || first || '새 노드';
  return { title: name, answer: answer.trim() ? answer : name };
}
const REC_KINDS = Object.fromEntries(LINE_KINDS);
export function RecCard({ id, onHint, onChanged, onClose }) {
  const [list, setList] = useState(null);
  const [state, setState] = useState({ text: '' });
  const gone = useRef(false);
  useEffect(() => {
    (async () => {
      try {
        const r = await api.recommend(id);
        if (gone.current) return;
        setList([...r].sort((a, b) => b.score - a.score));
        setState({ text: r.length ? '' : '추천할 지식이 없어요' });
      } catch { if (!gone.current) setState({ text: '추천하지 못했어요. 잠시 뒤 다시 시도해 주세요.', err: true }); }
    })();
    return () => { gone.current = true; api.cancelRec(); onHint(null); };
  }, []);
  useEffect(() => {
    let wait;
    const away = (e) => {
      if (e.target.closest?.('#recCard, .react-flow__edge.rec, .edgeName, [aria-label="연관추천"], dialog[open], #pbtn, #pwindow, [aria-label="패널로 접기"]')) return;
      clearTimeout(wait);
      if (e.target.closest?.('.react-flow__node')) wait = setTimeout(onClose, 400);
      else onClose();
    };
    const stay = () => clearTimeout(wait);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('dblclick', stay, true);
    return () => { clearTimeout(wait); document.removeEventListener('pointerdown', away, true); document.removeEventListener('dblclick', stay, true); };
  }, []);
  const busy = !list && !state.text;
  const join = async (r) => {
    if (r.done) return;
    try {
      await api.batch([['link', { source: id, target: r.id, sourceHandle: 'r', targetHandle: 'l', kind: r.kind }], ...(r.name ? [['nameLink', id, r.id, r.name]] : [])], '추천 잇기');
      setList((now) => now.map((x) => (x.id === r.id ? { ...x, done: true } : x)));
      await onChanged();
    } catch (e) { setState({ text: e.message.includes('순환') ? LOOP_ERR : '잇지 못했어요. 지도를 확인해 주세요.', err: true }); }
  };
  const undo = async (r) => {
    try {
      await api.batch([['unlink', id, r.id]], '추천 잇기 취소');
      setList((now) => now.map((x) => (x.id === r.id ? { ...x, done: false } : x)));
      await onChanged();
    } catch { setState({ text: '취소하지 못했어요. 지도를 확인해 주세요.', err: true }); }
  };
  const drop = (r) => { api.ignoreRec(id, r.id); setList((now) => now.filter((x) => x.id !== r.id)); };
  const [over, setOver] = useState(null);
  const lead = list?.find((r) => r.id === over && !r.done) || list?.find((r) => !r.done);
  useEffect(() => {
    if (!gone.current) onHint(lead ? { from: id, to: lead.id, kind: lead.kind, name: lead.name, pick: () => join(lead) } : null);
  }, [lead?.id, lead?.kind]);
  return (
    <section id="recCard" aria-label="연관 추천">
      <div className="recHead"><strong>연관 추천</strong>
        {busy ? <button className="btn" onClick={onClose}>취소</button> : <button className="x" aria-label="닫기" title="닫기" onClick={onClose}>{XI}</button>}</div>
      {busy && <><div className="recBar" role="progressbar" aria-label="연관관계 추천 검색중" /><p className="recStatus">연관관계 추천 검색중..</p></>}
      {state.text && <p className={state.err ? 'recStatus err' : 'recStatus'} aria-live="polite">{state.text}</p>}
      {list?.map((r) => (
        <div key={r.id} className={'recRow' + (r.done ? ' done' : '')} role="button" tabIndex={r.done ? -1 : 0} aria-disabled={r.done || undefined}
          onMouseEnter={() => setOver(r.id)} onMouseLeave={() => setOver(null)} onFocus={() => setOver(r.id)} onBlur={() => setOver(null)}
          onClick={() => join(r)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); join(r); } }}>
          <span className="name">{r.title}</span><span className="score">{r.score.toFixed(2)}{r.cos != null && ` (뜻 ${r.cos.toFixed(2)} · 단어 ${r.jac.toFixed(2)})`}</span>
          <span className="rel">관계: {[r.name, REC_KINDS[r.kind]].filter(Boolean).join(' · ')}</span>
          <p className="why">{r.why}</p>
          {r.done ? <span className="doneMsg">연결됨<i className="sep">|</i><button className="undo" onClick={(e) => { e.stopPropagation(); undo(r); }}>취소</button></span>
            : <div className="acts"><button className="btn" onClick={(e) => { e.stopPropagation(); drop(r); }}>무시</button></div>}
        </div>
      ))}
    </section>
  );
}
export function NodePanel({ id, map, leave, float, tabs, onPick, onCloseTab, onCloseAll, onDock, folded, onFold, onWiki, onWindow, onClose, onChanged, onSaved, onCreate, onCreateNow, onBorn }) {
  const draft = isDraft(id);
  const typed = useRef({ title: '', answer: '' }), made = useRef(null), making = useRef(null), gone = useRef(false);
  const filled = () => !!(typed.current.title.trim() || typed.current.answer.trim());
  const [data, setData] = useState(null);
  const [status, setStatus] = useState({ text: '' });
  const [view, setView] = useState(null);
  const [, setTick] = useState(0);
  const scroll = useRef(null);
  const [far, setFar] = useState(false);
  const watch = () => setFar(scroll.current.scrollTop > 200);
  useEffect(watch, [folded, data]);
  const toTop = () => {
    scroll.current.focus({ preventScroll: true });
    scroll.current.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const [ctx] = useState(() => ({
    fields: new Set(),
    tell: (text, err) => setStatus({ text: text === '저장했어요' ? '' : text, err }),
    blank: () => draft && !making.current,
    focus: setView,
    drop: (gone) => setView((now) => (now === gone ? null : now)),
    tick: () => setTick((n) => n + 1),
  }));
  const create = () => (making.current ||= (async () => {
    const newId = await onCreate(draftValue(typed.current));
    const [entry] = await api.getTimeline(newId);
    made.current = { id: newId, entry: entry.id };
    onBorn?.(newId);
    return made.current;
  })().catch((err) => { making.current = null; throw err; }));
  const put = async (key, text) => {
    typed.current[key] = text;
    if (gone.current) return;
    if (!making.current) {
      if (typed.current.title.trim() && typed.current.answer.trim()) await create();
      return;
    }
    const node = await making.current;
    if (key === 'title') await api.rename(node.id, oneLine(text));
    else await api.editEntry(node.entry, { question: '', answer: text });
    await onChanged();
  };
  const putNow = (key, text) => {
    typed.current[key] = text;
    const node = made.current;
    if (!node || gone.current) return true;
    return key === 'title' ? api.saveNow('rename', node.id, oneLine(text)) : api.saveNow('editEntry', node.entry, { question: '', answer: text });
  };
  const flushAll = async (leaving) => {
    if (!(await Promise.all([...ctx.fields].map((field) => field.flush()))).every(Boolean)) return false;
    if (!draft || !leaving || making.current || !filled()) return true;
    return create().then(() => true, () => { ctx.tell(ERR_PANEL, true); return false; });
  };
  useEffect(() => {
    leave.current = flushAll;
    const quit = (e) => {
      let ok = [...ctx.fields].map((field) => field.flushNow()).every(Boolean);
      if (ok && draft && !making.current && filled()) {
        ok = onCreateNow(draftValue(typed.current));
        if (ok) making.current = new Promise(() => {});
      }
      if (ok) return;
      e.preventDefault(); e.returnValue = false;
    };
    window.addEventListener('beforeunload', quit);
    return () => { leave.current = null; window.removeEventListener('beforeunload', quit); };
  }, []);
  useEffect(() => { if (draft) scroll.current.querySelector('[role=textbox]')?.focus(); }, []);
  useEffect(() => {
    const save = async (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.code !== 'KeyS') return;
      e.preventDefault();
      if (e.repeat) return;
      const fresh = draft && !making.current;
      if (await flushAll(true) && !fresh) onSaved();
    };
    window.addEventListener('keydown', save, true);
    return () => window.removeEventListener('keydown', save, true);
  }, []);
  useEffect(() => {
    if (!made.current || gone.current || map.nodes.some((n) => n.id === made.current.id)) return;
    gone.current = true;
    onClose();
  }, [map]);
  useEffect(() => {
    if (draft) return undefined;
    let stale = false;
    api.getTimeline(id).then((entries) => { if (!stale) setData({ entries }); });
    return () => { stale = true; };
  }, [id, map]);
  const titleOf = (n) => map.nodes.find((x) => x.id === n)?.title;
  const toggle = folded ? '패널 펴기' : '패널 접기';
  return (
    <aside className={`panel${float ? ' float' : ''}${folded ? ' fold' : ''}${draft ? ' draft' : ''}`} aria-label="지식 패널" {...wikiProps(onWiki)}>
      {!float && !folded && tabs?.length > 0 && <Tabs tabs={tabs} cur={id} map={map} onPick={onPick} onCloseTab={onCloseTab} onCloseAll={onCloseAll} />}
      <div className="ptools">
        {float
          ? <button className="x pbtn" aria-label="패널로 접기" title="패널로 접기" onClick={onDock}>{CHAT_PANEL}</button>
          : <button className="x pbtn" id="pbtn" aria-label={toggle} title={toggle} aria-expanded={!folded} onClick={onFold}>{CHAT_PANEL}</button>}
        {!folded && !draft && !float && <button className="x pbtn" id="pwindow" aria-label="작은 창으로 열기" title="작은 창으로 열기" onClick={onWindow}>{WINDOW}</button>}
        {!folded && !float && <button className="x pbtn" id="pclose" aria-label="패널 닫기" title="패널 닫기" onClick={onClose}>{XI}</button>}
      </div>
      <div className="pscroll" ref={scroll} tabIndex={-1} onScroll={watch}>
        {data?.entries[0] && metaLine(data.entries[0])}
        <div className="ph">
          <h1>{draft
            ? <PlainField label="제목" value="" ctx={ctx} save={(text) => put('title', text)} saveNow={(text) => putNow('title', text)} />
            : <PlainField label="제목" value={titleOf(id)} ctx={ctx}
              save={async (text) => { await api.rename(id, oneLine(text)); await onChanged(); }}
              saveNow={(text) => api.saveNow('rename', id, oneLine(text))} />}</h1>
        </div>
        <p className={status.err ? 'status err' : 'status'} role="status">{status.text}</p>
        {draft ? <ol className="tl"><li><RichField value="" ctx={ctx} save={(text) => put('answer', text)} saveNow={(text) => putNow('answer', text)} /></li></ol> : (<>
          {data?.entries[0] && <ol className="tl"><li key={data.entries[0].id}><PanelEntry e={data.entries[0]} ctx={ctx} /></li></ol>}
        </>)}
      </div>
      {far && !folded && <button className="x ptop" id={float ? undefined : 'panelTop'} aria-label="맨 위로" title="맨 위로" onClick={toTop}>{UP}</button>}
      {!folded && <Bubble view={view} ctx={ctx} />}
    </aside>
  );
}
const FILE = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>;
const DRAG = 'application/x-tab';
const ARR = (d) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
function Tabs({ tabs, cur, map, onPick, onCloseTab, onCloseAll, pane, onDropTab }) {
  const box = useRef(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const check = () => { const el = box.current; if (el) setEdge({ l: el.scrollLeft > 1, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }); };
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const ro = new ResizeObserver(check); ro.observe(el);
    const wheel = (e) => { if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener('wheel', wheel); };
  }, []);
  useEffect(() => { box.current?.querySelector('.ftab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); check(); }, [cur, tabs.length]);
  const slide = (d) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.7, behavior: 'smooth' });
  return (
    <div className="ftabs" role="tablist" onDragOver={onDropTab && ((e) => { if (e.dataTransfer.types.includes(DRAG)) e.preventDefault(); })}
      onDrop={onDropTab && ((e) => { const id = e.dataTransfer.getData(DRAG); if (id) { e.preventDefault(); onDropTab(id); } })}>
      {edge.l && <button type="button" className="tarr" aria-label="왼쪽 탭 보기" title="왼쪽 탭 보기" onClick={() => slide(-1)}>{ARR('M15 6l-6 6 6 6')}</button>}
      <div className="tscroll" ref={box} onScroll={check}>
        {tabs.map((t) => (
          <div key={t} role="tab" aria-selected={t === cur} className={'ftab' + (t === cur ? ' on' : '')} draggable={pane !== undefined}
            onDragStart={(e) => { if (e.target.closest('.tx')) { e.preventDefault(); return; } e.dataTransfer.setData(DRAG, t); e.dataTransfer.effectAllowed = 'move'; }}
            onClick={() => t !== cur && onPick(t)}>
            {FILE}<span className="tt">{map.nodes.find((n) => n.id === t)?.title}</span>
            <button type="button" className="tx" draggable={false} aria-label="탭 닫기" title="탭 닫기" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onCloseTab(t); }}>{XI}</button>
          </div>
        ))}
      </div>
      {edge.r && <button type="button" className="tarr" aria-label="오른쪽 탭 보기" title="오른쪽 탭 보기" onClick={() => slide(1)}>{ARR('M9 6l6 6-6 6')}</button>}
      {onCloseAll && <button type="button" className="tx fall" aria-label="모두 닫기" title="모두 닫기" onClick={onCloseAll}>{XI}</button>}
    </div>
  );
}
function Pane({ i, pane, last, map, onAct, onPick, onCloseTab, onCloseAll, onMove, onDock, ...rest }) {
  const leave = useRef(null);
  const steady = async (go) => { if (!leave.current || await leave.current()) go(); };
  return (
    <div className="fcol" onPointerDownCapture={() => onAct(i)}>
      <Tabs tabs={pane.tabs} cur={pane.cur} map={map} pane={i} onPick={(t) => steady(() => onPick(i, t))}
        onCloseTab={(t) => (t === pane.cur ? steady(() => onCloseTab(t)) : onCloseTab(t))}
        onCloseAll={last ? () => steady(onCloseAll) : undefined} onDropTab={(t) => !pane.tabs.includes(t) && steady(() => onMove(t, i))} />
      <NodePanel key={pane.cur} id={pane.cur} map={map} leave={leave} float onDock={() => steady(() => onDock(pane.cur))} {...rest} />
    </div>
  );
}
export function FloatWin({ at, z, onFront, panes, onAct, onPick, onCloseTab, onCloseAll, onMove, onDock, ...panel }) {
  const [size, setSize] = useState(() => ({ w: Math.min(960, innerWidth - 16), h: Math.min(600, innerHeight - 16) }));
  const [pos, setPos] = useState(() => ({ x: clamp(at.x, 8, innerWidth - 8 - size.w), y: clamp(at.y, 8, innerHeight - 8 - size.h) }));
  const [dragging, setDragging] = useState(false);
  const n = panes.length, canSplit = n < 4 && (n > 1 || panes[0].tabs.length > 1);
  const grab = (e) => {
    onFront();
    if (e.button !== 0 || !e.target.closest('.ptools, .ftabs') || e.target.closest('button, .ftab')) return;
    const el = e.currentTarget, from = { x: e.clientX - pos.x, y: e.clientY - pos.y }, x0 = e.clientX, y0 = e.clientY;
    const move = (m) => {
      if (!el.hasPointerCapture(e.pointerId)) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return; el.setPointerCapture(e.pointerId); }
      setPos({ x: clamp(m.clientX - from.x, 0, innerWidth - 80), y: clamp(m.clientY - from.y, 0, innerHeight - 40) });
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  };
  const pull = (side) => (e) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, p = pos, s = size, x0 = e.clientX, y0 = e.clientY;
    el.setPointerCapture(e.pointerId);
    const move = (m) => {
      const dx = m.clientX - x0, dy = m.clientY - y0, next = { ...p, ...s };
      if (side.includes('e')) next.w = clamp(s.w + dx, 300, Math.max(300, innerWidth - p.x));
      if (side.includes('s')) next.h = clamp(s.h + dy, 200, Math.max(200, innerHeight - p.y));
      if (side.includes('w')) { next.w = clamp(s.w - dx, 300, Math.max(300, p.x + s.w)); next.x = p.x + s.w - next.w; }
      if (side.includes('n')) { next.h = clamp(s.h - dy, 200, Math.max(200, p.y + s.h)); next.y = p.y + s.h - next.h; }
      setPos({ x: next.x, y: next.y }); setSize({ w: next.w, h: next.h });
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  };
  return (
    <div className="fwin" style={{ left: pos.x, top: pos.y, width: size.w, height: size.h, zIndex: z }} onPointerDown={grab}
      onDragStart={() => setDragging(true)} onDragEnd={() => setDragging(false)}>
      <div className={'fgrid' + (n === 4 ? ' quad' : '')} style={n === 4 ? undefined : { gridTemplateColumns: `repeat(${n},minmax(0,1fr))` }}>
        {panes.map((p, i) => <Pane key={i} i={i} pane={p} last={i === (n === 4 ? 1 : n - 1)} onAct={onAct} onPick={onPick} onCloseTab={onCloseTab}
          onCloseAll={onCloseAll} onMove={onMove} onDock={onDock} {...panel} />)}
      </div>
      {dragging && canSplit && <div className="fsplit" onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG)) e.preventDefault(); }}
        onDrop={(e) => { const t = e.dataTransfer.getData(DRAG); setDragging(false); if (t) { e.preventDefault(); onMove(t, n); } }}>오른쪽에 나눠 보기</div>}
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((side) => <div key={side} className={`rz ${side}`} onPointerDown={pull(side)} />)}
    </div>
  );
}
