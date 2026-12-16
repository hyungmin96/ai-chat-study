import { edgeSpot } from './mdshared.js';
import { createPortal } from 'react-dom';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { BaseEdge, EdgeLabelRenderer, Panel, Handle, Position, useReactFlow, useViewport, useViewportStore, useNodesStore, useInternalNode } from '@xyflow/react';
import { fitScale, headScale, dotScale, wantScale, smallScale, floorScale, hubWidth, ramp, NO_GROUP, MIN_ZOOM, D } from './graph';
import { noFocus, BOOK, useStored, clamp } from './shared';

// 두 점의 중심을 잇는 선을 점의 가장자리에서 끊는다(화살표가 점에 가리지 않게)
const HEAD = 'M-9-8L10 0L-9 8L-3 0Z';
const TRI = 'M-9-8L10 0L-9 8Z';
const FLOW_SPEED = 40;
function cutLine(a, b, { kind, aimed }, u, k, run) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const x1 = a.x + ux * a.r, y1 = a.y + uy * a.r;
  const x2 = b.x - ux * b.r, y2 = b.y - uy * b.r;
  const gap = Math.hypot(x2 - x1, y2 - y1) || 1;
  const turn = Math.atan2(dy, dx) * 180 / Math.PI;
  const along = (p) => [x1 + (x2 - x1) * p, y1 + (y2 - y1) * p];
  const cut = kind === 'tier' && aimed ? Math.min(.5, 10.8 * u / gap) : 0;
  const d = `M${along(cut)}L${along(1 - cut)}`;
  const [x, y] = along(.5);
  const arrows = gap / k < 120 ? 1 : gap / k < 320 ? 2 : 3, time = gap / k / FLOW_SPEED;
  const tips = kind === 'vs' ? (
    <g className="head vs" transform={`translate(${x} ${y}) scale(${u})`}><rect x="-9" y="-8" width="18" height="16" rx="8" /><path d="M-5-2H5L2.5-4.5M5 2H-5L-2.5 4.5" /></g>
  ) : kind === 'solve' ? (<>
    <g className="head chk" transform={`translate(${x} ${y}) scale(${u})`}><circle r="7" /><path d="M-3.5 0L-1 2.5L3.5-2.5" /></g>
    {aimed && <path className="head" d={HEAD} transform={`translate(${x2} ${y2}) rotate(${turn}) scale(${10.8 / 19 * u}) translate(-10 0)`} />}
  </>) : !aimed ? null : kind === 'tier' ? (<>
    <circle className="head ring" cx={x1 + ux * 3.5 * u} cy={y1 + uy * 3.5 * u} r={3.5 * u} strokeWidth={1.5 * u} />
    <path className="head" d={TRI} transform={`translate(${x2} ${y2}) rotate(${turn}) scale(${10.8 / 19 * u}) translate(-10 0)`} />
  </>) : Array.from({ length: arrows }, (_, i) => {
    const p = (i + .5) / arrows;
    return (
      <g key={`${i}:${!!run}`} className="head arrow" transform={run ? undefined : `translate(${along(p)}) rotate(${turn})`}>
        {run && <animateMotion path={d} dur={`${time}s`} begin={`${-p * time}s`} repeatCount="indefinite" rotate="auto" />}
        <path d={HEAD} transform={`scale(${.7 * 12.2 / 19 * u})`} />
      </g>
    );
  });
  return { d, x, y, tips, ux, uy, gap };
}
export function Sample({ kind }) {
  const line = cutLine({ x: 2, y: 11, r: 0 }, { x: 88, y: 11, r: 0 }, { kind, aimed: true }, 1, 1);
  return <svg className={`sample k-${kind}`} viewBox="0 0 90 22" aria-hidden="true"><path className="line" d={line.d} />{line.tips}</svg>;
}
function DotEdge({ source, target, data, label }) {
  const mid = (n) => ({ x: n.internals.positionAbsolute.x + n.measured.width / 2, y: n.internals.positionAbsolute.y + n.measured.height / 2 });
  const a = mid(useInternalNode(source)), b = mid(useInternalNode(target));
  const zoom = useViewportStore((s) => s.transform[2]), k = 1 / zoom;
  const end = ({ r, room, px, ...spot }, x, y) => ({ x, y, ...spot, r: px ? px * k : r * fitScale(1 / k, room) });
  const u = k * headScale(Math.max(zoom, 0.4), Math.min(data.from.room ?? 1e6, data.to.room ?? 1e6));
  const line = cutLine(end(data.from, a.x, a.y), end(data.to, b.x, b.y), data.look, u, k, data.run);
  return (<>
    <BaseEdge path={line.d} />
    {line.tips}
    {label && (Math.round(zoom * 100) > 25 || data.tone?.includes('strong')) && <EdgeLabelRenderer>
      <div className={`react-flow__edge-textwrapper edgeName ${data.tone}`} onContextMenu={data.menu} onClick={data.pick} data-ux={line.ux} data-uy={line.uy} data-room={line.gap / 2}
        style={{ transform: `translate(var(--sx,0px),var(--sy,0px)) translate(${line.x}px,${line.y - (data.look.kind === 'vs' || data.look.kind === 'solve' ? 20 : 13) * k}px) translate(-50%,-50%) scale(${k})` }}><span className="react-flow__edge-text">{label}</span></div>
    </EdgeLabelRenderer>}
  </>);
}
export const edgeTypes = { dot: DotEdge };
// 선을 긋는 동안 파란 점과 선의 시작이 끄는 방향의 점 가장자리를 따라간다
export function PullLine({ fromNode, toX, toY }) {
  const k = 1 / useViewport().zoom;
  const { x, y } = fromNode.internals.positionAbsolute;
  const cx = x + fromNode.measured.width / 2, cy = y + fromNode.measured.height / 2;
  const len = Math.hypot(toX - cx, toY - cy) || 1, d = fromNode.data.r * fitScale(1 / k, fromNode.data.room) + 8 * k;
  const px = cx + (toX - cx) * d / len, py = cy + (toY - cy) * d / len;
  return <><path className="react-flow__connection-path" fill="none" d={`M${px} ${py}L${toX} ${toY}`} /><circle className="pull" cx={px} cy={py} r={8 * k} /><path className="pull-plus" d={`M${px - 4 * k} ${py}h${8 * k}M${px} ${py - 4 * k}v${8 * k}`} strokeWidth={2 * k} /></>;
}
// 연관선의 이름과 점의 테두리·제목은 배율과 상관없는 크기를 쓰도록 --k를 지도에 둔다
export function Scale({ target, fade, keyFade }) {
  const { zoom } = useViewport();
  useEffect(() => {
    target.current?.style.setProperty('--k', 1 / zoom);
    target.current?.style.setProperty('--fx', (Math.min(5, Math.max(2, 3 - Math.log2(zoom))) - 1) / 9);
    target.current?.style.setProperty('--ds', dotScale(zoom));
    target.current?.style.setProperty('--want', wantScale(zoom));
    target.current?.style.setProperty('--low', smallScale(zoom));
    target.current?.style.setProperty('--floor', floorScale(zoom));
    target.current?.style.setProperty('--hub', hubWidth(zoom));
    target.current?.style.setProperty('--head', 0.4 * ramp(Math.max(zoom, 0.4), 0.3, 0.7));
    target.current?.classList.toggle('zmid', zoom >= 0.3 && zoom < 0.7);
    target.current?.classList.toggle('zfar', zoom < 0.3);
    target.current?.classList.toggle('faded', zoom * 100 < fade);
    target.current?.classList.toggle('keyfaded', zoom * 100 < Math.min(fade, keyFade));
  }, [zoom, fade, keyFade]);
  return null;
}
export function Covered() {
  const dom = document.getElementById('map');
  const zoom = useViewportStore((s) => s.transform[2]);
  useNodesStore((s) => s.nodes);
  useEffect(() => {
    if (!dom) return undefined;
    let frame;
    const check = () => {
      apartTitles(dom, zoom);
      const titles = [...dom.querySelectorAll('.node .lbl')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((el) => el.getBoundingClientRect());
      dom.querySelectorAll('.edgeName').forEach((el) => {
        const r = el.getBoundingClientRect(), ux = +el.dataset.ux, uy = +el.dataset.uy;
        const left = r.left - (parseFloat(el.style.getPropertyValue('--sx')) || 0) * zoom, top = r.top - (parseFloat(el.style.getPropertyValue('--sy')) || 0) * zoom;
        const free = (t) => { const a = { left: left + ux * t, top: top + uy * t }; a.right = a.left + r.width; a.bottom = a.top + r.height; return !titles.some((b) => overlaps(a, b)); };
        let t = null;
        for (let i = 0; t === null && i * 6 <= el.dataset.room * zoom; i++) t = free(i * 6) ? i * 6 : free(-i * 6) ? -i * 6 : null;
        el.style.setProperty('--sx', `${(ux * (t ?? 0)) / zoom}px`);
        el.style.setProperty('--sy', `${(uy * (t ?? 0)) / zoom}px`);
        el.toggleAttribute('data-covered', t === null);
      });
    };
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(check); };
    soon();
    dom.addEventListener('transitionend', soon);
    return () => { cancelAnimationFrame(frame); dom.removeEventListener('transitionend', soon); };
  });
  return null;
}
function apartTitles(dom, zoom) {
  const els = [...dom.querySelectorAll('.node .lbl')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const was = els.map((el) => [el.style.getPropertyValue('--lx'), el.style.getPropertyValue('--ly')]);
  els.forEach((el) => { el.style.transition = 'none'; el.style.setProperty('--lx', '0px'); el.style.setProperty('--ly', '0px'); });
  const boxes = els.map((el) => {
    const r = el.getBoundingClientRect();
    return { el, own: el.closest('.react-flow__node'), left: r.left, top: r.top, w: r.width, h: r.height, dx: 0, dy: 0 };
  });
  els.forEach((el, i) => { el.style.setProperty('--lx', was[i][0] || '0px'); el.style.setProperty('--ly', was[i][1] || '0px'); });
  dom.getBoundingClientRect();
  els.forEach((el) => { el.style.transition = ''; });
  const dots = [...dom.querySelectorAll('.react-flow__node, .gname')].map((n) => ({ n, r: n.getBoundingClientRect() }));
  const at = (b) => ({ left: b.left + b.dx, top: b.top + b.dy, right: b.left + b.dx + b.w, bottom: b.top + b.dy + b.h });
  const gap = (a, b) => ({ x: Math.min(a.right, b.right) - Math.max(a.left, b.left), y: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });
  for (let n = 0, hit = true; hit && n < 240; n++) {
    hit = false;
    const solid = n < 200 ? dots : [];
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j], A = at(a), B = at(b), g = gap(A, B);
        if (g.x <= 0.5 || g.y <= 0.5) continue;
        hit = true;
        if (g.x < g.y) { const s = (A.left + A.right < B.left + B.right ? -1 : 1) * (g.x + 2) / 2; a.dx += s; b.dx -= s; }
        else { const s = (A.top + A.bottom < B.top + B.bottom ? -1 : 1) * (g.y + 2) / 2; a.dy += s; b.dy -= s; }
      }
      for (const { n: node, r } of solid) {
        if (node === a.own) continue;
        const A = at(a), g = gap(A, r);
        if (g.x <= 0.5 || g.y <= 0.5) continue;
        hit = true;
        if (g.x < g.y) a.dx += (A.left + A.right < r.left + r.right ? -1 : 1) * (g.x + 2);
        else a.dy += (A.top + A.bottom < r.top + r.bottom ? -1 : 1) * (g.y + 2);
      }
    }
  }
  boxes.forEach((b) => { b.el.style.setProperty('--lx', `${b.dx / zoom}px`); b.el.style.setProperty('--ly', `${b.dy / zoom}px`); });
}
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
export function Folded({ balls, namedFrom, mood, onDown, onMove, onOpen }) {
  const zoom = useViewportStore((s) => s.transform[2]);
  const crowded = zoom * 100 < namedFrom, taken = [], shown = new Set();
  if (crowded) [...balls].sort((a, b) => b.count - a.count).forEach((b) => {
    const w = b.name.length * 13, x = b.x * zoom - w / 2, y = b.y * zoom + b.size / 2 + 4;
    if (taken.some((o) => x < o.x + o.w && o.x < x + w && Math.abs(y - o.y) < 18)) return;
    taken.push({ x, y, w }); shown.add(b.name);
  });
  return balls.map((b) => (
    <button key={b.name} data-ball={b.name} className={'ball nopan' + mood(b) + (shown.has(b.name) ? ' top' : '')} aria-label={`${b.name} 그룹 확대`}
      style={{ '--c': b.color, left: b.x, top: b.y, width: b.size / zoom, height: b.size / zoom }} onMouseDownCapture={noFocus}
      onPointerDown={(e) => onDown(e, b.name)} onPointerMove={onMove}
      onClick={(e) => onOpen(e, b.name)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <span className="lbl">{b.name}</span></button>
  ));
}
// 겹침 순서(뒤 → 앞). 순서를 정한 적 없는 새 노드는 맨 앞
export const stacked = (nodes) => [...nodes].sort((a, b) => (a.z ?? Infinity) - (b.z ?? Infinity) || 0);
export function Slide({ text, value, unit = '', onSlide, onDone, ...range }) {
  const [now, setNow] = useState(value);
  useEffect(() => setNow(value), [value]);
  return (
    <label>{text}<b>{now}{unit}</b><input type="range" {...range} value={now} ref={(el) => { if (el) el.onchange = () => onDone?.(+el.value); }}
      onChange={(e) => { setNow(+e.target.value); onSlide?.(+e.target.value); }} /></label>
  );
}
export const RELAID = '다시 배치';
const GRADES = [['know', '알았어'], ['unsure', '헷갈려']];
// data.live: 떠올리기 중, data.hid: 가린 지식, data.open: 제목을 펼쳐 채점할 수 있는 지식,
// data.r·color: 점의 반지름·색
function KNode({ id, data }) {
  const [tip, setTip] = useState(null);
  useEffect(() => setTip(null), [data.live, data.hid]);
  const show = (e) => setTip(e.currentTarget);
  const hover = { onMouseEnter: show, onMouseLeave: () => setTip(null), onFocus: show, onBlur: () => setTip(null) };
  const label = <span className="lbl">{data.hid ? <b>?</b> : <><b>{data.title}</b>{data.weak && <small className="mark">헷갈림</small>}</>}</span>;
  const cls = ['node', data.color === NO_GROUP && 'plain', data.hid && 'hid', data.open && 'open'].filter(Boolean).join(' ');
  const style = { '--d': `${data.r * 2}px`, '--c': data.color, '--room': data.room };
  const book = data.concept && !data.hid && <svg className="book" viewBox="-11 -11 22 22" role="img" aria-label="개념 노드"><path d={BOOK} /></svg>;
  return (<>
    {data.open
      ? <div className={cls} style={style} {...hover}><button className="t" aria-label={data.title} onMouseDownCapture={noFocus} />{label}{book}
        <div className="g">{GRADES.map(([result, text]) => <button key={result} className={'nodrag ' + result} aria-pressed={data.grade === result} onMouseDownCapture={noFocus}
          onClick={(e) => { e.stopPropagation(); data.onGrade(id, result); }}>{text}</button>)}</div></div>
      : <button className={cls} style={style} aria-label={data.hid ? '가린 지식' : undefined} {...hover} onMouseDownCapture={noFocus}>{label}{book}</button>}
    {tip && !data.live && data.summary && createPortal(<div className="tip"><p>{data.summary.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))}</p></div>, tip.closest('.react-flow'))}
    {/* c: 선이 닿는 중심, r: 끌어서 선을 긋는 점 */}
    <Handle id="c" type="source" position={Position.Top} />
    <div onClickCapture={(e) => { if (e.altKey) e.stopPropagation(); }} onClick={(e) => e.stopPropagation()}><Handle id="r" type="source" position={Position.Right} /></div>
  </>);
}
export const nodeTypes = { k: KNode };
export function SelBar({ at, ids, frame, count, children }) {
  const el = useRef(null);
  useLayoutEffect(() => {
    const bar = el.current, map = frame.current.getBoundingClientRect();
    const rects = at ? [] : ids.map((id) => frame.current.querySelector(`.react-flow__node[data-id="${id}"]`)?.getBoundingClientRect()).filter(Boolean);
    const x = at ? at.x + 8 : rects.length ? (Math.min(...rects.map((r) => r.left)) + Math.max(...rects.map((r) => r.right)) - bar.offsetWidth) / 2 : map.left;
    const y = at ? at.y + 8 : rects.length ? Math.min(...rects.map((r) => r.top)) - bar.offsetHeight - 8 : map.top;
    bar.style.left = `${Math.max(8, Math.min(map.width - bar.offsetWidth - 8, x - map.left))}px`;
    bar.style.top = `${Math.max(48, Math.min(map.height - bar.offsetHeight - 8, y - map.top))}px`;
  }, [at, ids.join()]);
  return <div className="selbox" id="selBar" role="status" ref={el}><span>{count}</span><div>{children}</div></div>;
}
export function Zoom({ onAll }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const pct = Math.round(zoom * 100);
  const to = (p) => rf.zoomTo(p / 100); // 5~200% 제한은 ReactFlow의 minZoom·maxZoom
  const step = (d) => to(d > 0 && rf.getZoom() < 0.1 ? 10 : Math.round(rf.getZoom() * 10 + d) * 10);
  return (
    <div className="zoom" id="zoom">
      <button id="zOut" aria-label="축소" onClick={() => step(-1)}>−</button>
      <input id="zRange" type="range" min={MIN_ZOOM * 100} max="200" value={pct} aria-label="지도 배율" onChange={(e) => to(Number(e.target.value))} />
      <button id="zIn" aria-label="확대" onClick={() => step(1)}>+</button>
      <button id="zPct" aria-label={`배율 ${pct}%, 100%로`} title="100%로" onClick={() => to(100)}>{pct}%</button>
      <button id="zAll" onClick={onAll}>전체 보기</button>
    </div>
  );
}
export function Arrows({ spots }) {
  const { x, y, zoom } = useViewport();
  const w = useViewportStore((s) => s.width), h = useViewportStore((s) => s.height);
  return spots.map(({ id, ...p }) => {
    const at = edgeSpot({ x: p.x * zoom + x, y: p.y * zoom + y }, w, h);
    return at && <div key={id} className="newAt" role="img" aria-label="화면 밖의 새 노드" style={{ left: at.x, top: at.y }}><i style={{ rotate: `${at.deg}deg` }}>➜</i></div>;
  });
}
export function Mini({ dots }) {
  const rf = useReactFlow();
  const { x, y, zoom } = useViewport();
  const pw = useViewportStore((s) => s.width), ph = useViewportStore((s) => s.height);
  const [size, setSize] = useStored('miniSize', { w: 160, h: 110 });
  const grab = useRef(null); // 끄는 동안의 시작값: 보는 중심, 포인터, 화면 1px의 지도 거리
  const from = useRef(null); // 상자 크기를 바꾸는 동안의 시작값
  const [held, setHeld] = useState(null);
  const v = { x: -x / zoom, y: -y / zoom, w: pw / zoom, h: ph / zoom };
  const spots = [{ x: v.x, y: v.y }, { x: v.x + v.w, y: v.y + v.h }, ...dots];
  const xs = spots.map((p) => p.x), ys = spots.map((p) => p.y);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), pad = 0.04 * Math.max(r - l, b - t);
  const range = held || { left: l - pad, top: t - pad, W: r - l + 2 * pad, H: b - t + 2 * pad };
  const { left, top, W, H } = range;
  const far = 10 * Math.max(W, H); // 상자 비율이 달라 남는 가장자리까지 어둡게
  const move = (c) => rf.setViewport({ x: pw / 2 - c.x * zoom, y: ph / 2 - c.y * zoom, zoom });
  const down = (e) => {
    const m = e.currentTarget.getScreenCTM();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const inside = p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h;
    const c = inside ? { x: v.x + v.w / 2, y: v.y + v.h / 2 } : p;
    grab.current = { ...c, px: e.clientX, py: e.clientY, k: 1 / m.a };
    e.currentTarget.setPointerCapture(e.pointerId);
    setHeld(range);
    if (!inside) move(c);
  };
  const resize = (w, h) => setSize({ w: clamp(w, 120, 420), h: clamp(h, 80, 300) });
  const shown = { w: Math.min(size.w, pw - 28), h: Math.min(size.h, ph - 110) };
  const px = Math.max(W / shown.w, H / shown.h);
  return (
    <Panel position="bottom-left" className="mini" style={{ width: shown.w, height: shown.h, bottom: pw < 270 ? 125 : pw < shown.w + 360 ? 56 : 0 }}>
      <svg viewBox={`${left} ${top} ${W} ${H}`} role="img" aria-label="지도 미니맵" onPointerDown={down}
        onPointerMove={(e) => { const g = grab.current; if (g) move({ x: g.x + (e.clientX - g.px) * g.k, y: g.y + (e.clientY - g.py) * g.k }); }}
        onLostPointerCapture={() => { grab.current = null; setHeld(null); }}>
        {dots.map((p, i) => <circle key={i} className="dot" cx={p.x} cy={p.y} r={Math.max(D / 2, 1.5 * px)} style={{ fill: p.fill }} />)}
        <path className="shade" d={`M${left - far} ${top - far}h${W + 2 * far}v${H + 2 * far}h${-W - 2 * far}zM${v.x} ${v.y}h${v.w}v${v.h}h${-v.w}z`} />
        <rect className="view-rect" x={v.x} y={v.y} width={v.w} height={v.h} />
      </svg>
      <button className="grip" aria-label="미니맵 크기 조절" title="끌어서 미니맵 크기 조절"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, ...shown }; }}
        onPointerMove={(e) => { const s = from.current; if (s) resize(s.w + e.clientX - s.x, s.h - e.clientY + s.y); }}
        onLostPointerCapture={() => { from.current = null; }}
        onKeyDown={(e) => {
          const d = { ArrowRight: [20, 0], ArrowLeft: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
          if (d) { e.preventDefault(); resize(shown.w + d[0], shown.h + d[1]); }
        }} />
    </Panel>
  );
}
// 끌기·←→로 폭을 바꾸는 구분선. dir: 오른쪽으로 갈 때 폭이 늘면 1
export function Divider({ id, label, dir, width, onWidth }) {
  const start = useRef(null);
  return (
    <div className="div" id={id} role="separator" tabIndex={0} aria-orientation="vertical" aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width() }; }}
      onPointerMove={(e) => { if (start.current) onWidth(start.current.w + dir * (e.clientX - start.current.x)); }}
      onLostPointerCapture={() => { start.current = null; }}
      onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); onWidth(width() + dir * (e.key === 'ArrowRight' ? 20 : -20)); }} />
  );
}
