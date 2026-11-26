import { createRoot } from 'react-dom/client';
import { useState, useEffect, useRef } from 'react';
import { ReactFlow, ReactFlowProvider, Handle, Position, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './app.css';

const api = window.api;
const EXAMPLES = ['몬스테라 물은 얼마나 자주 줘요?', '전기장판 켜 두고 자도 괜찮아요?', '김치찌개 신맛 줄이는 법은?'];
const ERR_ASK = '답을 받지 못했어요. Claude CLI 로그인 상태를 확인한 뒤 다시 보내 주세요.';
const ERR_CMP = '설명을 받지 못했어요. 닫고 다시 열어 주세요.';
const date = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };
const svg = (d, size = 16) => <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const CHEV = svg('M4 6l4 4 4-4');
const CHECK = svg('M3.5 8.5l3 3 6-7');
const ARROW = svg('M6 4l4 4-4 4');
const XI = svg('M4.5 4.5l9 9M13.5 4.5l-9 9', 18);

// 자동 트리 배치(시안과 같음): 잎은 230px 간격, 깊이마다 130px, 부모는 자식 가운데
function layout(nodes) {
  const kids = (p) => nodes.filter((n) => (n.parentId || null) === p);
  const pos = {};
  let x = 0;
  const place = (n, d) => {
    const c = kids(n.id);
    if (!c.length) { pos[n.id] = { x: x++ * 230, y: d * 130 }; return; }
    c.forEach((k) => place(k, d + 1));
    const xs = c.map((k) => pos[k.id].x);
    pos[n.id] = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: d * 130 };
  };
  kids(null).forEach((r) => place(r, 0));
  return pos;
}

function KNode({ data }) {
  return (<>
    <Handle type="target" position={Position.Top} />
    <button className={'node' + (data.pick ? ' pick' : '')}><b>{data.title}</b><span className="tag">{data.tag}</span></button>
    <Handle type="source" position={Position.Bottom} />
  </>);
}
const nodeTypes = { k: KNode };

function Combo({ opts, value, onChange, label }) {
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const box = useRef(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const show = () => { setAct(Math.max(0, opts.findIndex((o) => o.v === value))); setOpen(true); };
  const pick = (v) => { onChange(v); setOpen(false); btn.current.focus(); };
  const key = (e) => {
    const k = e.key;
    if (!open) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); show(); } return; }
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setAct((a) => (a + (k === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(opts[act].v); }
    else if (k === 'Escape' || k === 'Tab') setOpen(false);
  };
  const cur = opts.find((o) => o.v === value) || opts[0];
  return (
    <div className="cb" ref={box} data-open={open ? '' : undefined}>
      <button type="button" ref={btn} className="cb-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}><span>{cur.t}</span>{CHEV}</button>
      {open && <ul className="cb-list" role="listbox">{opts.map((o, i) => (
        <li key={o.v} role="option" aria-selected={o.v === value} className={i === act ? 'act' : ''}
          ref={i === act ? (el) => el?.scrollIntoView({ block: 'nearest' }) : null}
          onMouseMove={() => setAct(i)} onClick={() => pick(o.v)}><span>{o.t}</span>{CHECK}</li>))}</ul>}
    </div>
  );
}

function SaveCard({ item, nodes, onSaved, onSkip, onFail }) {
  const { r } = item;
  const opts = [{ v: 'new', t: '새 주제' }].concat(...nodes.map((n) => [
    { v: `branch:${n.id}`, t: `${n.title} 아래 새 가지` }, { v: `append:${n.id}`, t: `${n.title}에 덧붙임` }]));
  const [pl, setPl] = useState(r.placement.mode === 'new' ? 'new' : `${r.placement.mode}:${r.placement.targetId}`);
  const [title, setTitle] = useState(r.placement.title);
  const [sit, setSit] = useState(r.situation);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [mode, targetId = null] = pl.split(':');
  const save = async () => {
    if (busy.current) return; // 연타 시 중복 저장 막기
    busy.current = true; setSaving(true);
    const s = sit.trim() || '상황 없음';
    try {
      await api.save({ mode, targetId, title: title.trim() || '제목 없음', question: item.q, answer: r.answer, situation: s });
      onSaved(mode, s);
    } catch { onFail(); }
  };
  return (
    <div className="card">
      <h4>지도에 저장할까요?</h4>
      <div className="f"><label>붙일 곳</label><Combo opts={opts} value={pl} onChange={setPl} label="붙일 곳" /></div>
      <div className="f tf" hidden={mode === 'append'}><label>제목</label><input className="ti" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="f"><label>상황</label><input className="si" value={sit} onChange={(e) => setSit(e.target.value)} /></div>
      <div className="row"><button className="btn pri sv" disabled={saving} onClick={save}>저장</button><button className="btn no" disabled={saving} onClick={onSkip}>저장 안 함</button></div>
    </div>
  );
}

function App() {
  const rf = useReactFlow();
  const mapRef = useRef(null);
  const logRef = useRef(null);
  const qRef = useRef(null);
  const seq = useRef(0);
  const cmpTok = useRef(0);
  const [map, setMap] = useState(null);
  const [sel, setSel] = useState(null);
  const [pick, setPick] = useState([]);
  const [kp, setKp] = useState(null);
  const [cmp, setCmp] = useState(null);
  const [log, setLog] = useState([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [blank, setBlank] = useState(false);
  const [cmpMode, setCmpMode] = useState(false);

  const pos = map ? layout(map.nodes) : {};
  const titleOf = (id) => map.nodes.find((n) => n.id === id)?.title;
  const center = (p) => { const z = rf.getZoom(); const m = mapRef.current; rf.setViewport({ x: m.clientWidth / 2 - p.x * z, y: m.clientHeight / 2 - p.y * z, zoom: z }); };
  const refit = () => {
    const ps = Object.values(layout(map?.nodes || []));
    if (!ps.length) return;
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    center({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  };
  const load = async () => { setMap(await api.listMap()); };
  useEffect(() => { load(); }, []);
  useEffect(() => { refit(); const f = () => refit(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, [map]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = 1e6; }, [log]);
  // 입력창 높이를 내용에 맞춘다(최대 높이는 CSS)
  useEffect(() => { const el = qRef.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [q]);

  const add = (...items) => items.map((x) => ({ ...x, id: ++seq.current }));
  const swap = (id, items) => setLog((l) => l.flatMap((x) => (x.id === id ? items : [x])));

  async function send(e) {
    e.preventDefault();
    const text = q.trim();
    if (!text) { setBlank(true); return; }
    if (busy) return;
    setQ(''); setBusy(true);
    const [me, wait] = add({ t: 'me', text }, { t: 'wait' });
    setLog((l) => [...l, me, wait]);
    try {
      const r = await api.ask(text);
      swap(wait.id, add(...r.relatedIds.map((id) => ({ t: 'old', node: id, title: titleOf(id) })), { t: 'ai', text: r.answer }, { t: 'card', q: text, r }));
    } catch { swap(wait.id, add({ t: 'err' })); }
    setBusy(false);
  }

  async function openKp(id) {
    const entries = await api.getTimeline(id);
    setSel(id);
    setKp({ title: titleOf(id), entries });
  }

  function focusNode(id) { center(pos[id]); openKp(id); }

  function clickNode(e, n) {
    if (cmpMode) { setCmpMode(false); if (n.id !== pick[0]) { setPick([pick[0], n.id]); openCmp([pick[0], n.id]); } return; }
    if (e.shiftKey) { setPick((p) => (p.includes(n.id) ? p.filter((x) => x !== n.id) : p.concat(n.id).slice(-2))); return; }
    setPick([n.id]); openKp(n.id);
  }

  async function openCmp(ids = pick) {
    const tok = ++cmpTok.current;
    const [a, b] = ids;
    const cols = await Promise.all([a, b].map(async (id) => ({ title: titleOf(id), entries: await api.getTimeline(id) })));
    setCmp({ cols, state: 'wait' });
    try {
      const { explanation } = await api.compare(a, b);
      if (tok === cmpTok.current) setCmp((c) => c && { ...c, state: 'ok', diff: explanation });
    } catch { if (tok === cmpTok.current) setCmp((c) => c && { ...c, state: 'err' }); }
  }

  const has = map && map.nodes.length > 0;
  const rfNodes = (map?.nodes || []).map((n) => ({ id: n.id, type: 'k', position: pos[n.id], data: { title: n.title, tag: n.tag, pick: pick.includes(n.id) }, selected: sel === n.id }));
  const rfEdges = (map?.edges || []).map((e) => ({ id: `${e.source}>${e.target}`, source: e.source, target: e.target }));
  const Entry = ({ e, i }) => (<>
    <div className="meta"><span>{date(e.createdAt)}{i === undefined ? '' : i ? ' · 덧붙임' : ' · 첫 문답'}</span><span className="tag">{e.situation}</span></div>
    <p className="q">{e.question}</p><p className="a">{e.answer}</p>
  </>);

  function item(x) {
    switch (x.t) {
      case 'me': return <div className="me">{x.text}</div>;
      case 'wait': return <div className="ai wait">답을 기다리는 중…</div>;
      case 'ai': return <div className="ai">{x.text}</div>;
      case 'err': return <div className="ai err">{ERR_ASK}</div>;
      case 'old': return <div><button className="old" onClick={() => focusNode(x.node)}><span><small>예전에 물은 것</small>{x.title}</span>{ARROW}</button></div>;
      case 'done': return <div><p className={'done' + (x.muted ? ' muted' : '')}>{x.text}</p></div>;
      case 'card': return <div><SaveCard item={x} nodes={map.nodes}
        onSkip={() => swap(x.id, [{ ...x, t: 'done', muted: true, text: '저장하지 않았어요.' }])}
        onFail={() => swap(x.id, add({ t: 'err' }))}
        onSaved={(mode, s) => { swap(x.id, [{ ...x, t: 'done', text: `${mode === 'append' ? '덧붙였어요' : '지도에 저장했어요'} · ${s}` }]); setPick([]); load(); }} /></div>;
    }
  }

  return (
    <div className="body">
      <section className="map" id="map" ref={mapRef} aria-label="지식 지도">
        <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} nodeOrigin={[0.5, 0.5]} onNodeClick={clickNode}
          nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
          selectionKeyCode={null} multiSelectionKeyCode={null} deleteKeyCode={null}
          minZoom={0.4} maxZoom={2} proOptions={{ hideAttribution: true }} />
        {map && !has && (
          <div className="empty" id="empty">
            <h2>첫 질문을 해 보세요</h2>
            <p>물어본 것이 이 지도에 지식으로 쌓입니다.</p>
            <div className="ex" id="examples">{EXAMPLES.map((t) => <button key={t} className="chip" onClick={() => { setQ(t); qRef.current.focus(); }}>{t}</button>)}</div>
          </div>
        )}
        {has && <div className="mapbar" id="mapbar"><span className="hint" id="cmpHint">{cmpMode ? '비교할 지식을 하나 더 누르세요' : 'Shift+클릭으로 2개 고르기'}</span>{cmpMode ? <button className="btn" id="cmpCancel" onClick={() => setCmpMode(false)}>취소</button> : <button className="btn pri" id="cmpBtn" disabled={pick.length !== 2} onClick={() => openCmp()}>비교</button>}</div>}
        {kp && (
          <aside className="kp" id="kp" aria-label="지식 패널">
            <header><h2 id="kpTitle">{kp.title}</h2><button className="x" id="kpClose" aria-label="닫기" onClick={() => { setKp(null); setSel(null); setCmpMode(false); }}>{XI}</button></header>
            <div className="kpact"><button className="btn" id="kpCmp" disabled={map.nodes.length < 2} onClick={() => { setPick([sel]); setCmpMode(true); }}>다른 지식과 비교</button></div>
            <ol className="tl" id="kpList">{kp.entries.map((e, i) => <li key={i}><Entry e={e} i={i} /></li>)}</ol>
          </aside>
        )}
        {cmp && (
          <div className="cmp" id="cmp" role="dialog" aria-label="비교 화면">
            <div className="cmpbox">
              <header><h2>두 지식 비교</h2><button className="x" id="cmpClose" aria-label="닫기" onClick={() => { cmpTok.current++; setCmp(null); }}>{XI}</button></header>
              <div className="cols" id="cmpCols">{cmp.cols.map((c, i) => <div className="col" key={i}><h3>{c.title}</h3>{c.entries.map((e, j) => <Entry key={j} e={e} />)}</div>)}</div>
              <div className="diff"><h3>차이점과 이유</h3>
                <p id="cmpDiff" className={{ wait: 'wait', ok: '', err: 'err' }[cmp.state]}>{{ wait: '설명을 만드는 중…', ok: cmp.diff, err: ERR_CMP }[cmp.state]}</p></div>
            </div>
          </div>
        )}
      </section>
      <section className="chat" aria-label="채팅 패널">
        <header>질문하기</header>
        <div className="log" id="log" ref={logRef}>
          {log.length === 0 && <p className="none" id="logNone">궁금한 것을 물어보세요. 답을 받은 뒤 지도에 저장할 수 있어요.</p>}
          {log.map((x) => <div key={x.id} style={{ display: 'contents' }}>{item(x)}</div>)}
        </div>
        <form className="composer" id="composer" onSubmit={send}>
          <div className="cbox">
            <textarea id="q" ref={qRef} rows={1} placeholder="무엇이 궁금한가요?" aria-label="질문 입력" aria-describedby="qHint" autoComplete="off" value={q}
              onChange={(e) => { setQ(e.target.value); setBlank(false); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
            <button className="send" id="send" aria-label="보내기" title="보내기" disabled={busy}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 14V4M4.5 8.5L9 4l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
          <p className="qhint" id="qHint" role="status">{blank ? '질문을 입력해 주세요.' : ''}</p>
        </form>
      </section>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<ReactFlowProvider><App /></ReactFlowProvider>);
