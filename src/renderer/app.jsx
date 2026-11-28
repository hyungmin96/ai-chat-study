import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, Fragment, useId } from 'react';
import { BaseEdge, ReactFlow, ReactFlowProvider, NodeToolbar, Panel, Handle, Position, MarkerType, ConnectionMode, useNodesState, useReactFlow, ViewportPortal, useViewport, useViewportStore } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './app.css';
import MODELS from '../models';
import TEMPLATES from '../templates';
import EXAMPLE_ANSWERS from '../template-examples.json';
import Md from './md';
import Mic from './mic';

const api = window.api;
const MODEL_NAMES = Object.keys(MODELS);
const EXAMPLES = ['몬스테라 물은 얼마나 자주 줘요?', '김치는 왜 겨울에 더 천천히 익어요?', '커피는 왜 식으면 더 써요?'];
const ERR_ASK = '답을 받지 못했어요. 잠시 후 다시 보내 주세요.';
const ERR_MOVE = '옮기지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_COPY = '복사하지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_ADD = '추가하지 못했어요. 앱을 다시 켜고 확인해 주세요.';
const ERR_EDIT = '저장하지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_SAVE = '저장하지 못했어요. 카드를 다시 열어 주세요.';
const ERR_GRADE = '기록하지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_DEL = '지우지 못했어요. 앱을 다시 켜고 확인해 주세요.';
const ERR_SORT = '정렬하지 못했어요. 앱을 다시 켜고 확인해 주세요.';
const date = (iso) => new Date(iso).toLocaleDateString('ko-KR');
const today = () => new Date().toLocaleDateString('sv-SE'); // 컴퓨터 날짜 YYYY-MM-DD(저장소의 점검일과 같은 모양)
const icon = (children) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
const CHECK = icon(<path d="M5 12l5 5 9-10" />);
const DOWN = icon(<path d="M7 10l5 5 5-5" />);
const XI = icon(<path d="M6 6l12 12M18 6 6 18" />);
const FIND = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
const PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>);
const CHAT_PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>);
const CARD = icon(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 10h10M7 14h6" /></>);
const PLUS = icon(<path d="M12 5v14M5 12h14" />);
const EDIT = icon(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />);
const TRASH = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
const MORE = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" />);
const NODES = icon(<><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M11 7.3 6.2 15.8M13 7.3l4.8 8.5" /></>);
const FOLDER = icon(<path d="M3 19V6h6l2 2h9v3M3 19l3-8h16l-3 8z" />);
const FOLDER_SHUT = icon(<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />);
const REVIEW = icon(<><rect x="5" y="5" width="14" height="16" rx="2" /><path d="M9 5V3h6v2M9 13l2 2 4-5" /></>);
const FILTER = icon(<path d="M4 5h16l-6 7v6l-4 2v-8z" />);
const SORT = icon(<><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-4h12v4" /></>);
const LONELY = icon(<path d="M10 14a4 4 0 0 1 0-6l3-3a4 4 0 0 1 6 6l-1 1M14 10a4 4 0 0 1 0 6l-3 3a4 4 0 0 1-6-6l1-1M4 4l16 16" />);
// 덧붙인 문답의 아이콘 버튼: [종류, 이름, 마우스를 올리면 보이는 설명, 아이콘]
const ACTS = [
  ['copy', '복사', '복사: 여기에 남기고 다른 지식에도 덧붙여요', icon(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>)],
  ['move', '이동', '이동: 여기서 빼서 다른 지식에 붙여요', icon(<path d="M13 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7M10 12h10M16 8l4 4-4 4" />)],
  ['split', '분리', '분리: 새 연관 지식이나 새 주제로 나눠요', icon(<path d="M12 21v-7L6 8V4M12 14l6-6V4M3.5 6.5 6 4l2.5 2.5M15.5 6.5 18 4l2.5 2.5" />)],
];
// 마우스로 누른 버튼에 초점이 남으면 Shift를 누를 때 강조 테두리가 생긴다(키보드 초점은 그대로)
const noFocus = (e) => e.preventDefault();
const clamp = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));
// 받침 있는 한글로 끝나면 '을', 아니면 '를'
const eul = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; };

// 다시 켜도 남는 화면 설정(영역 폭·메뉴 접힘·모델)
function useStored(key, initial) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) ?? initial; } catch { return initial; } });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)); }, [v]);
  return [v, setV];
}

// <layout>
// 가운데에서 사방으로: 만든 순서대로 빈 자리를 잡아, 새 지식이 생겨도 같은 덩어리의 기존 지식은 움직이지 않는다
const D = 104; // 지식 원의 지름
const W = D + 26, H = D + 26, GAP = D + 120, RADIUS = D * 1.75;
const ROOT_DIRS = [200, 340, 90, 160, 20, 270, 230, 310, 130, 50];
const TURNS = [0, 40, -40, 80, -80];
const isMoved = (n) => n.x != null && n.y != null;
function layout(nodes) {
  const by = new Map(nodes.map((n) => [n.id, n]));
  const rel = new Map(); // 덩어리 안에서의 자리(직접 옮긴 위치는 보지 않는다)
  const place = (n) => {
    if (rel.has(n.id)) return rel.get(n.id);
    const p = by.get(n.parentId);
    if (!p) { rel.set(n.id, { x: 0, y: 0, root: n.id }); return rel.get(n.id); }
    const at = place(p);
    const g = rel.get(p.parentId);
    const dirs = g ? TURNS.map((t) => Math.atan2(at.y - g.y, at.x - g.x) + t * Math.PI / 180) : ROOT_DIRS.map((d) => d * Math.PI / 180);
    const taken = [...rel.values()].filter((o) => o.root === at.root);
    for (let ring = 1; ; ring++) for (const a of dirs) {
      const x = Math.round(at.x + Math.cos(a) * RADIUS * ring), y = Math.round(at.y + Math.sin(a) * RADIUS * ring);
      if (taken.some((o) => Math.abs(o.x - x) < W && Math.abs(o.y - y) < H)) continue;
      rel.set(n.id, { x, y, root: at.root });
      return rel.get(n.id);
    }
  };
  nodes.forEach(place);
  const pos = {};
  let edge = null;
  // 최상위 덩어리는 만든 순서로 가로로 나란히. 옮긴 최상위도 자기 자리는 비워 둬 다른 덩어리가 밀려오지 않는다
  nodes.filter((n) => !by.has(n.parentId)).forEach((r) => {
    const xs = [...rel.values()].filter((v) => v.root === r.id).map((v) => v.x);
    const x = edge == null ? 0 : edge + GAP - Math.min(...xs);
    edge = x + Math.max(...xs);
    pos[r.id] = isMoved(r) ? { x: r.x, y: r.y } : { x, y: 0 };
  });
  // 옮긴 지식은 그 자리, 나머지는 상위의 실제 위치를 따라간다
  const at = (n) => {
    if (pos[n.id]) return pos[n.id];
    if (isMoved(n)) return (pos[n.id] = { x: n.x, y: n.y });
    const p = by.get(n.parentId), a = at(p), v = rel.get(n.id), pv = rel.get(p.id);
    return (pos[n.id] = { x: a.x + v.x - pv.x, y: a.y + v.y - pv.y });
  };
  nodes.forEach(at);
  return pos;
}
// </layout>
// 상위를 끊은 지식(nodes)이 want 자리에 그대로 있도록 저장할 자리를 keep에 더해 돌려준다(자동 배치가 지식을 옮기지 않게)
function settle(nodes, want, keep) {
  for (;;) {
    const next = layout(nodes.map((n) => ({ ...n, ...keep.get(n.id) })));
    const off = nodes.filter((n) => next[n.id].x !== want[n.id].x || next[n.id].y !== want[n.id].y);
    if (!off.length) return keep;
    off.forEach((n) => keep.set(n.id, want[n.id]));
  }
}

// 지식들의 중심을 감싸는 상자
const bounds = (ids, pos, pad = 0) => {
  const xs = ids.map((i) => pos[i].x), ys = ids.map((i) => pos[i].y);
  return { l: Math.min(...xs) - pad, r: Math.max(...xs) + pad, t: Math.min(...ys) - pad, b: Math.max(...ys) + pad };
};
const FRAME = D / 2 + 20; // 그룹 테두리와 지식 중심의 거리
// 테두리(box) 안의 구성원(all)이 아닌 지식은 아래로 빼고 pinned에 더한다
function pushOut(nodes, pos, all, box, pinned) {
  nodes.filter((n) => !all.has(n.id)).forEach((n) => {
    const p = pos[n.id];
    if (p.x < box.l - D / 2 || p.x > box.r + D / 2 || p.y < box.t - D / 2 || p.y > box.b + D / 2) return;
    let next = { x: p.x, y: box.b + D / 2 + 30 };
    while (nodes.some((o) => o.id !== n.id && !all.has(o.id) && Math.hypot(pos[o.id].x - next.x, pos[o.id].y - next.y) < D + 16)) next = { x: next.x + D + 24, y: next.y };
    pos[n.id] = next;
    pinned.add(n.id);
  });
}
// 위치를 저장해야 하는 지식: 구성원과, 제자리에 남아야 하는 구성원의 하위
const pinWith = (nodes, all) => new Set([...all, ...nodes.filter((n) => !all.has(n.id) && all.has(n.parentId)).map((n) => n.id)]);
// 고른 지식(ids)을 한곳으로: 기존 구성원 old(없으면 가장 큰 가지)는 두고 나머지 가지를 오른쪽에 붙이며,
// 테두리 안의 구성원이 아닌 지식은 아래로 뺀다. pinned: 위치를 저장해야 하는 지식
function gather(nodes, start, ids, old) {
  const pos = { ...start };
  const by = new Map(nodes.map((n) => [n.id, n]));
  const all = new Set([...old, ...ids]);
  const pinned = pinWith(nodes, all);
  const under = (root) => [root, ...nodes.filter((n) => n.parentId === root && ids.includes(n.id)).flatMap((n) => under(n.id))];
  const clusters = ids.filter((i) => !all.has(by.get(i).parentId)).map(under).sort((a, b) => b.length - a.length);
  const placed = old.length ? [...old] : clusters.shift() || [];
  ids.filter((i) => !placed.includes(i) && !clusters.flat().includes(i)).forEach((i) => clusters.push([i])); // 기존 구성원의 하위
  clusters.forEach((c) => {
    const to = bounds(placed, pos), from = bounds(c, pos), dx = to.r + D + 30 - from.l, dy = to.t - from.t;
    c.forEach((i) => { pos[i] = { x: pos[i].x + dx, y: pos[i].y + dy }; });
    placed.push(...c);
  });
  pushOut(nodes, pos, all, bounds([...all], pos, FRAME), pinned);
  return { pos, pinned };
}

// 그룹 트리. up: 그룹 이름 → 상위 그룹 이름(가장 바깥은 '')
const subsOf = (up, name) => [...up.keys()].filter((g) => up.get(g) === name);
const membersOf = (nodes, up, name) => nodes.filter((n) => n.label === name).map((n) => n.id).concat(subsOf(up, name).flatMap((g) => membersOf(nodes, up, g)));
// 하위 그룹 테두리를 감쌀 때의 여백(위는 하위 그룹 이름 자리)
const grow = (f) => ({ l: f.l - 20, t: f.t - 44, r: f.r + 20, b: f.b + 20 });
// 그룹 테두리: 직속 지식과 하위 그룹 테두리를 감싼다. nodes에 구성원이 없으면 null
function frame(nodes, up, pos, name) {
  const rs = nodes.filter((n) => n.label === name).map((n) => bounds([n.id], pos, FRAME))
    .concat(subsOf(up, name).map((g) => { const f = frame(nodes, up, pos, g); return f && grow(f); }).filter(Boolean));
  return rs.length ? { l: Math.min(...rs.map((r) => r.l)), t: Math.min(...rs.map((r) => r.t)), r: Math.max(...rs.map((r) => r.r)), b: Math.max(...rs.map((r) => r.b)) } : null;
}
const area = ({ rect: r }) => (r.r - r.l) * (r.b - r.t);
// 놓은 지식이 새로 들어갈 그룹(frames: 끌기 시작 때의 테두리). 원래 그룹 안이거나 빈 곳이면 빠지고, 겹치면 가장 작은(안쪽) 그룹
const dropTargets = (list, frames, labelOf) => list.flatMap(({ id, position: { x, y } }) => {
  const from = labelOf(id) || '';
  const under = frames.filter(({ rect: r }) => x >= r.l && x <= r.r && y >= r.t && y <= r.b);
  if (!under.length || under.some((f) => f.name === from)) return [];
  return [{ id, from, to: under.sort((a, b) => area(a) - area(b))[0].name }];
});
// 묶는 그룹들(blocks: {ids, rect})을 첫 덩어리 오른쪽에 차례로 붙인다. 덩어리 안의 상대 위치는 그대로
// shortcut: 밀려나는 지식은 하나씩 아래로 빼서 그 지식의 그룹 테두리가 늘어날 수 있다. 거슬리면 그룹째 옮긴다.
function lineUp(nodes, start, blocks) {
  const pos = { ...start };
  const box = { ...blocks[0].rect };
  blocks.slice(1).forEach(({ ids, rect }) => {
    const dx = box.r + 30 - rect.l, dy = box.t - rect.t;
    ids.forEach((i) => { pos[i] = { x: pos[i].x + dx, y: pos[i].y + dy }; });
    box.r = rect.r + dx; box.b = Math.max(box.b, rect.b + dy);
  });
  const all = new Set(blocks.flatMap((b) => b.ids));
  const pinned = pinWith(nodes, all);
  pushOut(nodes, pos, all, grow(box), pinned);
  return { pos, pinned };
}

const MIN_ZOOM = 0.05;
// 점의 반지름: 이어진 지식(상하위·연결선)이 많을수록 크다
const dotRadius = (degree) => Math.min(36, 6 + 4.5 * degree);
const HUB = 4; // 이 수 이상 이어진 지식은 주황 점이고 가장 낮은 배율에서도 보인다
// 낮은 배율에서 숨길 순서: low(2개 미만) → mid(HUB 미만). max(가장 많은 연결 수)보다 높은 단계가 없으면 그 단계는 숨기지 않는다
const tierOf = (degree, max) => (degree >= HUB ? 'hub' : degree >= 2 ? (max >= HUB ? 'mid' : 'top') : max >= 2 ? 'low' : '');
const GROUP_COLORS = ['#8fbf9f', '#9db4d6', '#c3a6d8', '#d6c38f', '#8ecbcb', '#d6a0b6'];
// 그룹 색은 이름으로 정해 그룹이 늘거나 줄어도 바뀌지 않는다
const colorOf = (name) => (name ? GROUP_COLORS[[...name].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 9973, 0) % GROUP_COLORS.length] : '#b4b4b4');
// 지식에서 depth 단계 안에 이어진 지식. adj: id → 이웃 id 집합
function within(adj, id, depth) {
  const seen = new Set([id]);
  for (let d = 0, edge = [id]; d < depth; d++) {
    edge = edge.flatMap((i) => [...(adj.get(i) || [])]).filter((i) => !seen.has(i));
    edge.forEach((i) => seen.add(i));
  }
  return seen;
}
// 두 점의 중심을 잇는 선을 점의 가장자리에서 끊는다(화살표가 점에 가리지 않게)
function DotEdge({ sourceX, sourceY, targetX, targetY, data, label, markerEnd }) {
  const dx = targetX - sourceX, dy = targetY - sourceY, len = Math.hypot(dx, dy) || 1;
  const x1 = sourceX + dx * data.from / len, y1 = sourceY + dy * data.from / len;
  const x2 = targetX - dx * data.to / len, y2 = targetY - dy * data.to / len;
  return <BaseEdge path={`M${x1} ${y1}L${x2} ${y2}`} label={label} labelX={(x1 + x2) / 2} labelY={(y1 + y2) / 2} markerEnd={markerEnd} />;
}
const edgeTypes = { dot: DotEdge };
// 선을 긋는 동안 파란 점과 선의 시작이 끄는 방향의 점 가장자리를 따라간다
function PullLine({ fromNode, toX, toY }) {
  const k = 1 / useViewport().zoom;
  const { x, y } = fromNode.internals.positionAbsolute;
  const cx = x + fromNode.measured.width / 2, cy = y + fromNode.measured.height / 2;
  const len = Math.hypot(toX - cx, toY - cy) || 1, d = fromNode.data.r + 4.5 * k;
  const px = cx + (toX - cx) * d / len, py = cy + (toY - cy) * d / len;
  return <><path className="react-flow__connection-path" fill="none" d={`M${px} ${py}L${toX} ${toY}`} /><circle className="pull" cx={px} cy={py} r={4.5 * k} /></>;
}
// 연관선의 굵기·이름과 점의 테두리·제목은 배율과 상관없는 크기를 쓰도록 --k를 지도에 둔다. 제목은 45~75%에서 흐려진다
function Scale({ target }) {
  const { zoom } = useViewport();
  useEffect(() => {
    const fade = Math.min(1, Math.max(0, (zoom - 0.45) / 0.3)); // clamp()는 반올림해서 쓰지 않는다
    if (target.current) target.current.dataset.lod = zoom < 0.3 ? 2 : zoom < 0.6 ? 1 : 0;
    target.current?.style.setProperty('--k', 1 / zoom);
    target.current?.style.setProperty('--fade', fade);
    target.current?.style.setProperty('--pe', fade ? 'auto' : 'none'); // 안 보이는 제목은 눌리지 않는다
    target.current?.style.setProperty('--gfs', `${(7 + 11 * Math.sqrt(zoom)).toFixed(1)}px`); // 그룹 글자의 화면 크기: 9.5px(5%)~18px(100%)
  }, [zoom]);
  return null;
}
const LINK = '#6fb3d9'; // app.css의 --link와 같은 색(화살표 색은 속성으로만 줄 수 있다)
const MUTE = '#a0a0a0'; // --mute와 같은 색. 덧붙임(이름 없는 연결선)의 화살표

// 겹침 순서(뒤 → 앞). 순서를 정한 적 없는 새 노드는 맨 앞
const stacked = (nodes) => [...nodes].sort((a, b) => (a.z ?? Infinity) - (b.z ?? Infinity) || 0);

const GRADES = [['know', '알았어'], ['unsure', '헷갈려']];
// data.live: 떠올리기 중, data.hid: 가린 지식, data.open: 제목을 펼쳐 채점할 수 있는 지식, data.rest: 복습에 남은 대상,
// data.r·color: 점의 반지름·그룹 색, data.keep: 축소해도 제목을 남길 지식
// data.attach: 이 지식에 덧붙인 지식(이름 없는 연결선의 출발) [{ id, title }]
function KNode({ id, data }) {
  const [tip, setTip] = useState(false);
  useEffect(() => setTip(false), [data.live, data.hid, data.rest]); // 모양이 바뀌면 남은 풍선을 지운다
  const hover = { onMouseEnter: () => setTip(true), onMouseLeave: () => setTip(false), onFocus: () => setTip(true), onBlur: () => setTip(false) };
  const Label = data.attach ? 'div' : 'span';
  const label = <Label className="lbl">{data.hid ? <b>?</b> : <><b>{data.title}</b>{data.memo && <small>메모</small>}{data.weak && <small className="mark">헷갈림</small>}</>}{data.attach && <Attach items={data.attach} />}</Label>;
  const cls = ['node', data.hid && 'hid', data.open && 'open', data.keep && 'keep'].filter(Boolean).join(' ');
  const style = { '--d': `${data.r * 2}px`, '--c': data.color };
  return (<>
    {data.open
      ? <div className={cls} style={style} {...hover}><button className="t" aria-label={data.title} onMouseDownCapture={noFocus} />{label}
        <div className="g">{GRADES.map(([result, text]) => <button key={result} className={'nodrag ' + result} aria-pressed={data.grade === result} onMouseDownCapture={noFocus}
          onClick={(e) => { e.stopPropagation(); data.onGrade(id, result); }}>{text}</button>)}</div></div>
      : data.attach // 버튼 안에는 버튼을 넣을 수 없어 점을 덮는 버튼을 따로 둔다
      ? <div className={cls} style={style}><button className="t" aria-label={data.title} {...hover} onMouseDownCapture={noFocus} />{label}</div>
      : <button className={cls} style={style} aria-label={data.hid ? '가린 지식' : undefined} {...hover} onMouseDownCapture={noFocus}>{label}</button>}
    {/* NodeToolbar는 지도 배율과 상관없이 같은 크기로 보인다 */}
    <NodeToolbar isVisible={tip && !data.live && !data.rest && !!data.summary} position={Position.Top} className="tip"><p>{data.summary}</p></NodeToolbar>
    {/* c: 선이 닿는 중심, r: 끌어서 선을 긋는 점 */}
    <Handle id="c" type="source" position={Position.Top} />
    <Handle id="r" type="source" position={Position.Right} />
  </>);
}
const nodeTypes = { k: KNode };

// 덧붙인 지식의 버튼. 누르면 그 문답을 아래에 펼친다(읽기만). 여러 개를 함께 펼치며 펼침은 저장하지 않는다
function Attach({ items }) {
  const [open, setOpen] = useState([]);
  const flip = (id) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const stop = (e) => e.stopPropagation(); // 지식 창 열기·노드 메뉴로 번지지 않게
  return (
    <div className="att nodrag nopan" onClick={stop} onDoubleClick={stop} onContextMenu={stop}>
      <div className="attBtns">{items.map((n) => <button key={n.id} title={n.title} aria-expanded={open.includes(n.id)} onClick={() => flip(n.id)}>{n.title}</button>)}</div>
      {items.filter((n) => open.includes(n.id)).map((n) => <AttachBox key={n.id} {...n} />)}
    </div>
  );
}
function AttachBox({ id, title }) {
  const entries = useTimeline(id);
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
function Combo({ opts, value, onChange, label, field }) {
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

// 저장하고, 어디에 저장했는지와 아래로 모은 지식(children 순서)을 돌려준다
async function saveAt(item) {
  const id = await api.save(item);
  // 저장은 끝났으므로 지도를 못 읽어도 실패로 알리지 않는다
  const nodes = item.mode === 'append' ? [] : await api.listMap().then((m) => m.nodes, () => []);
  const moved = [...new Set(item.children)].filter((c) => nodes.find((n) => n.id === c)?.parentId === id);
  // 방금 붙인 문답(마지막). '바꾸기'가 이 문답을 옮긴다
  const entryId = await api.getTimeline(id).then((l) => l.at(-1)?.id, () => undefined);
  return { mode: item.mode, id, entryId, moved };
}

function SaveCard({ item, nodes, onSaved, onSkip, onFail }) {
  const { r } = item;
  const opts = [{ v: 'new', t: '새 주제' }].concat(...nodes.map((n) => [
    { v: `branch:${n.id}`, t: `${n.title} 연관 새 지식` }, { v: `append:${n.id}`, t: `${n.title}에 덧붙임` }]));
  const [chosen, setPl] = useState(r.placement.mode === 'new' ? 'new' : `${r.placement.mode}:${r.placement.targetId}`);
  const pl = opts.some((o) => o.v === chosen) ? chosen : 'new'; // 고른 지식이 덧대기로 사라졌으면 새 주제
  const [title, setTitle] = useState(r.placement.title || item.q.slice(0, 40));
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [mode, targetId = null] = pl.split(':');
  const save = async () => {
    if (busy.current) return; // 연타 시 중복 저장 막기
    busy.current = true; setSaving(true);
    try {
      onSaved(await saveAt({ mode, targetId, title: title.trim() || '제목 없음', question: item.q, answer: r.answer, situation: r.situation, children: r.placement.children }));
    } catch { onFail(); }
  };
  return (
    <div className="card">
      <h4>지도에 저장할까요?</h4>
      <div className="f">붙일 곳<Combo opts={opts} value={pl} onChange={setPl} label="붙일 곳" field /></div>
      <label className="f" hidden={mode === 'append'}>제목<input className="ti" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="row"><button className="btn pri sv" disabled={saving} onClick={save}>저장</button><button className="btn no" disabled={saving} onClick={onSkip}>닫기</button></div>
    </div>
  );
}

function Zoom() {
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
      <output id="zPct">{pct}%</output>
    </div>
  );
}

// 미니맵. 보는 영역을 가운데 두고 그 3배 범위를 그려, 배율에 따라 노드와 간격이 함께 커지고 작아진다.
function Mini({ pos }) {
  const rf = useReactFlow();
  const { x, y, zoom } = useViewport();
  const pw = useViewportStore((s) => s.width), ph = useViewportStore((s) => s.height);
  const [size, setSize] = useStored('miniSize', { w: 160, h: 110 });
  const grab = useRef(null); // 끄는 동안의 시작값: 보는 중심, 포인터, 화면 1px의 지도 거리
  const from = useRef(null); // 상자 크기를 바꾸는 동안의 시작값
  const ps = Object.values(pos);
  const v = { x: -x / zoom, y: -y / zoom, w: pw / zoom, h: ph / zoom };
  const W = v.w * 3, H = v.h * 3;
  const left = v.x + v.w / 2 - W / 2, top = v.y + v.h / 2 - H / 2;
  const far = 10 * Math.max(W, H); // 상자 비율이 달라 남는 가장자리까지 어둡게
  const move = (c) => rf.setViewport({ x: pw / 2 - c.x * zoom, y: ph / 2 - c.y * zoom, zoom });
  // 범위가 보는 영역을 따라 움직이므로, 끌기는 시작점에서 움직인 거리로 계산한다
  const down = (e) => {
    const m = e.currentTarget.getScreenCTM();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const inside = p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h;
    const c = inside ? { x: v.x + v.w / 2, y: v.y + v.h / 2 } : p;
    grab.current = { ...c, px: e.clientX, py: e.clientY, k: 1 / m.a };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!inside) move(c);
  };
  const resize = (w, h) => setSize({ w: clamp(w, 120, 420), h: clamp(h, 80, 300) });
  const shown = { w: Math.min(size.w, pw - 28), h: Math.min(size.h, ph - 110) };
  return (
    <Panel position="bottom-left" className="mini" style={{ width: shown.w, height: shown.h, bottom: pw < shown.w + 280 ? 56 : 0 }}>
      <svg viewBox={`${left} ${top} ${W} ${H}`} role="img" aria-label="지도 미니맵" onPointerDown={down}
        onPointerMove={(e) => { const g = grab.current; if (g) move({ x: g.x + (e.clientX - g.px) * g.k, y: g.y + (e.clientY - g.py) * g.k }); }}
        onLostPointerCapture={() => { grab.current = null; }}>
        {ps.map((p, i) => <circle key={i} className="dot" cx={p.x} cy={p.y} r={D / 2} />)}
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
function Divider({ id, label, dir, width, onWidth }) {
  const start = useRef(null);
  return (
    <div className="div" id={id} role="separator" tabIndex={0} aria-orientation="vertical" aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width() }; }}
      onPointerMove={(e) => { if (start.current) onWidth(start.current.w + dir * (e.clientX - start.current.x)); }}
      onLostPointerCapture={() => { start.current = null; }}
      onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); onWidth(width() + dir * (e.key === 'ArrowRight' ? 20 : -20)); }} />
  );
}

// onEdit가 있으면(지식 창) 문답마다 수정 버튼, onSplit이 있으면 덧붙인 문답에 복사·이동·분리 버튼도 둔다
// subs: 자손 지식들. 제목 줄을 눌러 펴고 접는다(처음에는 접힘). 자손 문답에는 나누기·옮기기 버튼을 두지 않는다
// only: '헷갈린 것만'에서 보일 문답 id. 대상이 없는 묶음은 머리도 빼고, 있는 묶음은 펴 둔다
const Timeline = ({ entries, subs = [], only, others, onSplit, onTransfer, onGrade, onEdit, quiz, ...rest }) => {
  const [open, setOpen] = useState(() => new Set());
  const flip = (id) => setOpen((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const shown = (e) => !only || only.has(e.id);
  const row = (e, i, mine) => {
    const meta = <small className="meta">{i > 0 && <><b className="badge">덧붙임 {i}</b> · </>}{date(e.createdAt)}{e.from && ` · 「${e.from}」에서 옮김`}{e.grade === 'unsure' && <b className="unsure-meta"> · 헷갈림</b>}</small>;
    return (
      <li key={e.id} className={i ? 'added' : ''}>
        <Entry e={e} meta={meta} others={others} onEdit={onEdit}
          onSplit={mine && onSplit && i > 0 ? (mode, title) => onSplit(e.id, mode, title) : undefined} onTransfer={(to, copy) => onTransfer(e.id, to, copy)}
          body={quiz ? <Hidden text={e.answer} grade={e.grade} onGrade={(result) => onGrade(e.id, result)} /> : <Md className="a" text={e.answer} />} />
      </li>);
  };
  return (
    <ol className="tl" {...rest}>
      {entries.map((e, i) => shown(e) && row(e, i, true))}
      {subs.map((n) => {
        if (only && !n.entries.some(shown)) return null;
        const on = !!only || open.has(n.id);
        return (<Fragment key={n.id}>
          <li className="subhead"><h2 className="sub"><button aria-expanded={on} disabled={!!only} onClick={() => flip(n.id)}><i aria-hidden="true">{on ? '▾' : '▸'}</i><span>{n.title}</span><small>문답 {n.entries.length}</small></button></h2></li>
          {on && n.entries.map((e, i) => shown(e) && row(e, i, false))}
        </Fragment>);
      })}
    </ol>
  );
};

// 점검 중에는 답 대신 '답 보기'. 점검을 끄면 이 컴포넌트가 사라져 펼친 상태도 남지 않는다
function Hidden({ text, grade, onGrade }) {
  const [open, setOpen] = useState(false);
  const [fail, setFail] = useState(false);
  const mark = (result) => { setFail(false); onGrade(result).catch(() => setFail(true)); };
  if (!open) return <button className="btn reveal" onClick={() => setOpen(true)}>답 보기</button>;
  return (<>
    <Md className="a" text={text} />
    <div className="grade">
      <button className="btn know" aria-pressed={grade === 'know'} onClick={() => mark('know')}>알았어</button>
      <button className="btn unsure" aria-pressed={grade === 'unsure'} onClick={() => mark('unsure')}>헷갈려</button>
      {fail && <span className="err" role="alert">{ERR_GRADE}</span>}
    </div>
  </>);
}

// 노드 추가·문답 수정의 입력 폼. fields: [이름, 라벨, 태그, class]. 빈 칸은 그 칸 아래에 알리고 입력한 글은 남긴다
const F_TITLE = ['title', '제목', 'input'];
const F_QUESTION = ['question', '질문', 'textarea'];
const F_ANSWER = ['answer', '답', 'textarea', 'tall'];
const F_MEMO = ['answer', '메모 내용', 'textarea', 'tall'];
function NoteForm({ fields, initial = {}, ok, fail, onSubmit, onClose, onDraft }) {
  const [v, setV] = useState(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const base = useId();
  useEffect(() => { onDraft?.(v); }, [v]);
  const submit = async (e) => {
    e.preventDefault();
    const empty = fields.find(([k]) => !v[k]?.trim());
    setTried(true);
    if (empty) { e.currentTarget.elements.namedItem(empty[0]).focus(); return; }
    setBusy(true); setFailed(false);
    try { await onSubmit(v); } catch { setFailed(true); setBusy(false); }
  };
  return (
    <form className="nf" onSubmit={submit}>
      {fields.map(([k, label, Tag, cls], i) => {
        const id = base + k, bad = tried && !v[k]?.trim();
        return (
          <div className="fld" key={k}><label htmlFor={id}>{label}</label>
            <Tag id={id} name={k} className={cls} value={v[k] || ''} autoFocus={!i} autoComplete="off" maxLength={Tag === 'input' ? 60 : undefined}
              aria-invalid={bad} aria-describedby={bad ? `${id}e` : undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
            {bad && <p className="err" id={`${id}e`} role="alert">{label} 칸을 채워 주세요.</p>}</div>);
      })}
      {failed && <p className="err" role="alert">{fail}</p>}
      <div className="foot"><button className="btn pri" disabled={busy}>{ok}</button><button type="button" className="btn" disabled={busy} onClick={onClose}>취소</button></div>
    </form>
  );
}

// 직접 만드는 노드. memo면 질문 없이 제목·내용만
function AddDialog({ memo, onAdd, onClose }) {
  const title = memo ? '메모 노드 추가' : '문답 노드 추가';
  return (
    <dialog className="dlg noteDlg" id="addDlg" aria-label={title} ref={(el) => { if (el && !el.open) el.showModal(); }} onClose={onClose}>
      <h2>{title}</h2>
      <NoteForm fields={memo ? [F_TITLE, F_MEMO] : [F_TITLE, F_QUESTION, F_ANSWER]} ok="추가" fail={ERR_ADD} onSubmit={onAdd} onClose={onClose} />
    </dialog>
  );
}

// 고치는 중인 글은 창이 다시 읽히거나 다른 지식을 보고 와도 남게 sessionStorage에 둔다(창을 닫으면 사라진다)
const draftKey = (id) => `draft:${id}`;
function EditEntry({ e, onEdit, onClose }) {
  const key = draftKey(e.id);
  const [initial] = useState(() => JSON.parse(sessionStorage.getItem(key)) || { question: e.question, answer: e.answer });
  const close = () => { sessionStorage.removeItem(key); onClose(); };
  return <NoteForm fields={e.question ? [F_QUESTION, F_ANSWER] : [F_MEMO]} initial={initial} ok="저장" fail={ERR_EDIT} onClose={close}
    onDraft={(v) => sessionStorage.setItem(key, JSON.stringify(v))} onSubmit={async (v) => { await onEdit(e.id, v); close(); }} />;
}

// 문답 하나: 질문 • 날짜 줄과 답(body). .q와 .meta는 li의 바로 아래 자식이다
function Entry({ e, meta, body, others, onSplit, onTransfer, onEdit }) {
  const [open, setOpen] = useState(() => (onEdit && sessionStorage.getItem(draftKey(e.id)) ? 'edit' : null)); // 열린 폼: edit | copy | move | split
  const [done, setDone] = useState(''); // 복사는 이 창이 안 바뀌어서 결과를 글로 알린다
  const close = () => setOpen(null);
  const toggle = (k) => { setDone(''); setOpen(open === k ? null : k); };
  if (open === 'edit' && onEdit) return <EditEntry e={e} onEdit={onEdit} onClose={close} />;
  const copy = open === 'copy';
  return (<>
    {(onEdit || onSplit) && <span className="tools">
      {onEdit && <button className="x edit" aria-label="수정" title="수정" onClick={() => toggle('edit')}>{EDIT}</button>}
      {onSplit && ACTS.map(([k, name, tip, ic]) => (
        <button key={k} className={'x ' + k} aria-label={name} title={tip} aria-expanded={open === k} disabled={k !== 'split' && !others.length} onClick={() => toggle(k)}>{ic}</button>))}
    </span>}
    <span className="q">{e.question || '메모'}</span> {meta}
    <hr />
    {open === 'split' && <Split onSplit={onSplit} onClose={close} />}
    {(copy || open === 'move') && <PickNode key={open} className="card entryForm" others={others}
      note={copy ? '여기에 남기고, 고른 지식 뒤에도 덧붙여요.' : '여기에서 빼서 고른 지식 뒤에 붙여요.'} ok={copy ? '복사' : '이동'} fail={copy ? ERR_COPY : ERR_MOVE} onClose={close}
      run={async (to) => {
        await onTransfer(to, copy);
        if (copy) setDone(`「${others.find((n) => n.id === to).title}」에 복사했어요`);
        close();
      }} />}
    {done && <p className="done" role="status">{done}</p>}
    {body}
  </>);
}

function Split({ onSplit, onClose }) {
  const [mode, setMode] = useState('branch');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setFailed(false);
    try { await onSplit(mode, title.trim()); } catch { setFailed(true); setBusy(false); }
  };
  return (
    <form className="card entryForm splitForm" onSubmit={submit}>
      <div className="f">나눌 위치<Combo opts={[{ v: 'branch', t: '연관 지식' }, { v: 'new', t: '새 주제' }]} value={mode} onChange={setMode} label="나눌 위치" field /></div>
      <label className="f">제목<input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {failed && <div className="err" role="alert">{ERR_MOVE}</div>}
      <div className="row"><button className="btn pri" disabled={busy || !title.trim()}>분리</button><button type="button" className="btn" disabled={busy} onClick={onClose}>취소</button></div>
    </form>
  );
}

// 붙일 지식을 고르는 폼(덧대기·복사·이동·상위 바꾸기). top이 있으면 지식을 고르지 않는 버튼(run(null))을 더한다
function PickNode({ others, note, ok, fail, top, run, onClose, ...rest }) {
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
function Pop({ x, y, onClose, children, ...rest }) {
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

function DeleteDialog({ node, onDelete, onClose }) {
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
function ChoiceDialog({ title, note, options, done }) {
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
function TemplateBox({ value, onPick, onClose }) {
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
function SearchBox({ text, onSearch, onClose }) {
  const [none, setNone] = useState(false);
  return (
    <dialog className="spot" id="searchDlg" aria-label="지식 검색" ref={(el) => { if (el && !el.open) el.showModal(); }} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <label>{FIND}<input id="mapSearch" aria-label="지식 검색" placeholder="지식 제목 검색" autoComplete="off" defaultValue={text}
        onFocus={(e) => e.target.select()} onChange={() => setNone(false)}
        onKeyDown={async (e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!await onSearch(e.currentTarget.value)) setNone(true);
        }} /></label>
      {none && <p role="status">제목에 맞는 지식이 없어요.</p>}
    </dialog>
  );
}

// 채팅의 문답 하나 또는 채팅 전체 삭제 확인. 지도 전체 새로 정렬 확인에도 쓴다
function DropDialog({ title, note, ok = '삭제', tone = 'danger', error = ERR_DEL, onDrop, onClose }) {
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

// 화면 항목을 문답(내 질문부터 다음 질문 전까지) 단위로 묶는다
const byTurn = (items) => items.reduce((all, x) => { if (x.t === 'me' || !all.length) all.push([]); all.at(-1).push(x); return all; }, []);

// 연결선으로 직접 이어진 지식(만든 순). 줄을 누르면 옆 칸에 더한다. base: 창의 기준 지식
function Related({ id, base, nodes, links, cells, onAdd }) {
  const list = links.filter((l) => l.source === id || l.target === id).map((l) => {
    const out = l.source === id;
    return { id: out ? l.target : l.source, name: l.name, arrow: out ? '→' : '←' };
  });
  if (!list.length) return null;
  return (
    <section className="rel"><small>연관 지식 {list.length}</small>
      {list.map((n) => (
        <button key={n.id + n.arrow} className="btn" disabled={n.id === base} aria-pressed={n.id === base ? undefined : cells.includes(n.id)} onClick={() => onAdd(n.id)}>
          <span>{nodes.find((x) => x.id === n.id)?.title}</span>
          <span className="nm">{n.id === base ? '지금 보는 지식' : [n.name, n.arrow].filter(Boolean).join(' ')}</span>
        </button>))}
    </section>
  );
}

// 옆 칸: 연관 지식 하나의 문답(읽기만)
function Cell({ id, title, big, flash, onBig, onClose, children }) {
  const entries = useTimeline(id);
  return (
    <section className={`cell${big ? ' big' : ''}${flash ? ' flash' : ''}`} data-id={id}>
      <div className="ch" title="두 번 눌러 크게" onDoubleClick={onBig}><h2>{title}</h2>
        <button className="x" aria-label="옆 칸 닫기" onClick={onClose} onDoubleClick={(e) => e.stopPropagation()}>{XI}</button></div>
      <div className="cellBody">{children}<Timeline entries={entries} /></div>
    </section>
  );
}

// 노드를 누르면 뜨는 별도 창(index.html?node=<id>)
function NodePage({ id, practicing, reviewing }) {
  const [data, setData] = useState(null);
  const [practice, setPractice] = useState(practicing); // '가리고 떠올리기' 중에 연 창
  const quiz = practicing || reviewing; // 떠올리기·복습으로 연 창: 답을 숨기고 질문만
  const [turn, setTurn] = useState(null); // 오늘 복습의 남은 대상. 이 지식이 지금 차례면 `다음`
  useEffect(() => { api.getReview().then(setTurn); return api.onReview(setTurn); }, []);
  // 복습으로 열 때 제목의 마지막 점검이 헷갈려였으면 제목 줄을 둔다: {mark: 오늘 누른 결과, fail}
  const [titleRow, setTitleRow] = useState(null);
  const gradeTitle = async (result) => {
    try { await api.gradeNode(id, result); setTitleRow({ mark: result }); await load(); } catch { setTitleRow((t) => ({ ...t, fail: true })); }
  };
  const opened = useRef(false);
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
  const [only, setOnly] = useState(null); // 헷갈린 것만: 켤 때 헷갈렸던 문답 id. '알았어'를 눌러도 다시 켜기 전까지 남는다
  const load = async () => {
    const [m, entries] = await Promise.all([api.listMap(), api.getTimeline(id)]);
    const me = m.nodes.find((n) => n.id === id);
    const title = me?.title;
    document.title = title;
    if (!opened.current && reviewing && me?.titleUnsure) setTitleRow({ mark: me.titleUnsure === today() ? 'unsure' : null });
    opened.current = true;
    // 자손은 깊이 우선, 형제는 만든 순
    const below = (p) => m.nodes.filter((n) => n.parentId === p).flatMap((n) => [n, ...below(n.id)]);
    const subs = await Promise.all(below(id).map(async (n) => ({ id: n.id, title: n.title, entries: await api.getTimeline(n.id) })));
    setData({ title, entries, subs, others: m.nodes.filter((n) => n.id !== id), nodes: m.nodes, links: m.links });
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
  return (
    <><div className="drag" /><main className={turn?.ids[0] === id ? 'page turn-now' : 'page'} id="kp"
      style={wide ? { width: side.base, paddingInline: Math.max(20, (side.base - 880) / 2) } : undefined}>
      <header><h1 id="kpTitle">{data.title}</h1>
        {quiz && <button className="btn" id="kpUnsure" aria-pressed={!!only} onClick={() => setOnly(only ? null : unsure())}>헷갈린 것만</button>}</header>
      {only && ![data, ...subs].some((n) => n.entries.some((e) => only.has(e.id))) && <p className="note" role="status">헷갈린 문답이 없어요</p>}
      {titleRow && <div className="grade" id="titleRow"><span>제목이 헷갈렸어요</span>
        {GRADES.map(([result, text]) => <button key={result} className={'btn ' + result} aria-pressed={titleRow.mark === result} onClick={() => gradeTitle(result)}>{text}</button>)}
        {titleRow.fail && <span className="err" role="alert">{ERR_GRADE}</span>}</div>}
      {related(id)}
      <Timeline entries={data.entries} subs={subs} only={only} others={data.others} id="kpList" quiz={quiz}
        onGrade={async (entryId, result) => { await api.grade(entryId, result); await load(); }}
        onSplit={async (entryId, mode, title) => { await api.split({ nodeId: id, entryId, mode, title }); await load(); }}
        onTransfer={async (entryId, to, copy) => { await api.transfer({ nodeId: id, entryId, to, copy }); await load(); }}
        onEdit={quiz ? undefined : async (entryId, value) => { await api.editEntry(entryId, value); await load(); }} />
      {turn?.ids[0] === id && <div className="reviewFoot" style={wide ? { right: 'auto', width: side.base } : undefined}><button className="btn on" id="reviewNext" onClick={() => api.reviewNext(id)}>다음 ({turn.step})</button></div>}
    </main>
    {wide && <aside id="kpSide" style={{ left: side.base }}>
      <div className="bar2"><span>옆 칸 {cells.length}개</span><button className="btn" id="kpCloseAll" onClick={() => { setCells([]); setBig(null); }}>옆 칸 모두 닫기</button></div>
      <div id="kpCells" className={`${cells.length > side.cols ? 'half' : ''}${big ? ' zoomed' : ''}`} style={{ gridTemplateColumns: `repeat(${side.cols},minmax(0,1fr))` }}>
        {cells.map((n) => <Cell key={n} id={n} title={data.nodes.find((x) => x.id === n)?.title} big={big === n} flash={flash?.id === n}
          onBig={() => setBig(big === n ? null : n)} onClose={() => dropCell(n)}>{related(n)}</Cell>)}
      </div>
    </aside>}</>
  );
}

// 지도 왼쪽의 그룹 트리: 하위 그룹 → 그 그룹의 지식 순, 그룹 없는 지식은 맨 아래. 상위가 같은 그룹이면 들여쓴다
// mask: 제목을 가릴 지식(떠올리는 중). onPick이 없으면 누를 수 없다
function Tree({ nodes, up, picked, mask, onPick }) {
  const [shut, setShut] = useStored('treeShut', []); // 접은 그룹 이름
  const by = new Map(nodes.map((n) => [n.id, n]));
  const row = (key, ic, text, tone = '', style) => (
    <button className={`tn${tone}${picked === key ? ' on' : ''}`} style={style} data-key={key} title={text} aria-pressed={picked === key} disabled={!onPick} onClick={() => onPick(key)}>{ic}<span>{text}</span></button>);
  const list = (items) => items.length > 0 && <ul>{items}</ul>;
  const within = (n, g) => (n?.label || '') === g;
  const leaf = (n) => <li key={n.id}>{row(`n:${n.id}`, NODES, mask(n.id) ? '?' : n.title, ' n')}{list(nodes.filter((c) => c.parentId === n.id && within(c, n.label || '')).map(leaf))}</li>;
  const roots = (g) => nodes.filter((n) => within(n, g) && !(by.has(n.parentId) && within(by.get(n.parentId), g))).map(leaf);
  const group = (g) => {
    const open = !shut.includes(g), tip = `${g} ${open ? '접기' : '펴기'}`;
    return (<li key={`g:${g}`}>
      <div className="gr" style={{ '--g': colorOf(g) }}><button className="fold" aria-label={tip} title={tip} aria-expanded={open}
        onClick={() => setShut(open ? [...shut, g] : shut.filter((x) => x !== g))}>{open ? FOLDER : FOLDER_SHUT}</button>{row(`g:${g}`, null, g, ' g')}</div>
      {open && list(subsOf(up, g).map(group).concat(roots(g)))}</li>);
  };
  return list(subsOf(up, '').map(group).concat(roots('')));
}

const NO_FILTER = { q: '', weak: false, lone: false, hide: false };
const NARROW = window.matchMedia('(max-width:760px)'); // app.css의 좁은 창 기준과 같다

function App() {
  const rf = useReactFlow();
  const mapRef = useRef(null);
  const mainRef = useRef(null);
  const sideRef = useRef(null);
  const chatRef = useRef(null);
  const logRef = useRef(null);
  const stick = useRef(true); // 채팅이 맨 아래를 보고 있을 때만 새 글을 따라 내린다
  const qRef = useRef(null);
  const seq = useRef(0);
  const focus = useRef(null); // 지도가 열리면 가운데로 옮길 노드
  const chatIds = useRef({}); // 화면의 대화(view) → 대화 파일 id
  const [map, setMap] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [chatMin, setChatMin] = useState(false);
  const folded = mapOpen && chatMin; // 채팅은 지도가 열린 동안에만 접힌다
  const [run, setRun] = useState(null); // 가리고 떠올리기: {root, ids, shown, grade: {id: 결과}, ended, fail}
  const live = !!run && !run.ended && run.ids.some((id) => !run.grade[id]); // 모두 채점하면 저절로 끝난다
  const hidden = (id) => live && run.ids.includes(id) && !run.shown.includes(id);
  useEffect(() => { api.practice(live); }, [live]);
  const [review, setReview] = useState(null); // 오늘 복습: {label, ids, i, seen, ended}
  const reviewing = !!review && !review.ended;
  const rest = reviewing ? review.ids.slice(review.i) : []; // 남은 대상. 첫 것이 지금 차례
  const sendReview = (r) => api.review(r && !r.ended ? { ids: r.ids.slice(r.i), step: `${r.i + 1}/${r.ids.length}` } : null);
  useEffect(() => { sendReview(review); }, [review]);
  const [choosing, setChoosing] = useState(false); // 복습 개수 선택
  const [count, setCount] = useStored('reviewCount', 10); // 마지막에 고른 개수. 0 = 전부
  const [day, setDay] = useState(today);
  useEffect(() => { const t = setInterval(() => setDay(today()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!mapOpen) { if (reviewing) api.closeNode(); setReview(null); setChoosing(false); setChatMin(false); setRun(null); setPick(null); setPicked([]); setFilter(NO_FILTER); setFilterOpen(false); setLocal(null); setGsel([]); setEdgeSel(null); setTreeSel(null); } }, [mapOpen]);
  const showChat = () => flushSync(() => setChatMin(false)); // 숨은 입력란에는 초점이 가지 않아 먼저 펴 그린다
  const [recent, setRecent] = useState([]);
  const [views, setViews] = useState({}); // view → 문답 목록(저장 카드 상태를 지키려고 모두 그려 두고 숨긴다)
  const [view, setView] = useState(null); // null = 빈 새 대화
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [noQ, setNoQ] = useState(false);
  const [voice, setVoice] = useState({ text: '' }); // 음성 입력 안내: {text, err}
  const [min, setMin] = useStored('menuMin', false);
  const [sideW, setSideW] = useStored('sideW', 260);
  const [chatW, setChatW] = useStored('chatW', 380);
  const [storedModel, setModel] = useStored('model', MODEL_NAMES[0]);
  const model = MODEL_NAMES.includes(storedModel) ? storedModel : MODEL_NAMES[0];
  const [auto, setAuto] = useStored('autoSort', true); // 답을 받으면 AI가 제안한 곳에 바로 저장
  const [storedTpl, setTpl] = useStored('template', TEMPLATES[0].id);
  const tpl = TEMPLATES.find((t) => t.id === storedTpl) || TEMPLATES[0];
  const [tplOpen, setTplOpen] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState([]); // 끌기·선택은 React Flow가 바꾸고, 내용은 map에서 맞춘다
  const [menu, setMenu] = useState(null); // 우클릭 메뉴: {x, y, node} 또는 {x, y, link}
  const [group, setGroup] = useState(null); // 끌어서 고른 노드의 카테고리 입력: {x, y, ids, text}
  const [del, setDel] = useState(null); // 지우려는 지식
  const [sorting, setSorting] = useState(false); // 전체 새로 정렬 확인창
  const [backup, setBackup] = useStored('placesBackup', null); // 직전 정렬이 비운 위치. null = 되돌릴 것 없음
  const recenter = useRef(false); // 정렬·되돌리기 뒤에만 지도를 다시 가운데로
  const [moving, setMoving] = useState(null); // 상위를 바꿀 지식: {x, y, node}
  const [drop, setDrop] = useState(null); // 지우려는 문답: {v, id, at}
  const [picked, setPicked] = useState([]); // 선택 줄에 올린 지식(⌘A·영역 선택)
  const [pick, setPick] = useState(null); // 저장 위치 바꾸기: {v, item, nodeId, entryId, whole, q, label}
  const [pickAt, setPickAt] = useState(null); // 붙일 지식을 눌렀을 때의 두 갈래: {x, y, target}
  const [titling, setTitling] = useState(null); // 새 지식 제목 묻기: {x, y, target}
  const [filter, setFilter] = useState(NO_FILTER); // 필터: 제목에 든 말·헷갈림만·연결 없음만, hide면 안 맞는 지식을 숨긴다
  const [filterOpen, setFilterOpen] = useState(false);
  const [local, setLocal] = useState(null); // 주변만 보기: {id, depth}
  const [naming, setNaming] = useState(null); // 선 이름 입력: {x, y, source, target, name}
  const [adding, setAdding] = useState(null); // 직접 만드는 노드: {memo}
  const clip = useRef([]); // 복사한 지식 [{id, x, y}]. 내용은 붙여넣을 때 읽는다
  const mouseAt = useRef(null); // 지도 위의 마우스(화면 좌표). 밖이면 null
  const stay = useRef(false); // 직접 만들거나 붙여넣은 뒤에는 화면을 옮기지 않는다
  const selectNext = useRef(null); // 다음에 지도를 읽으면 선택할 지식
  const [choice, setChoice] = useState(null);
  const [dropping, setDropping] = useState(false); // 선택 삭제 확인창
  const dragFrames = useRef(null); // 점을 끄는 동안 멈춰 두는 시작 때의 그룹 테두리
  const [onto, setOnto] = useState([]); // 끌고 있는 점이 들어갈 그룹
  const relocated = useRef([]); // `바꾸기`마다 그 전의 채팅 저장 위치(되돌리면 다시 놓는다)
  const [toast, setToast] = useState(null);
  const say = (text) => setToast({ text, at: Date.now() });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const dropAt = useRef({ x: 0, y: 0 }); // 선을 놓은 곳
  const frameDrag = useRef(null);
  const closePickAt = useCallback(() => setPickAt(null), []);
  const closeTitling = useCallback(() => setTitling(null), []);
  const closeNaming = useCallback(() => setNaming(null), []);
  const [box, setBox] = useState(null); // 오른쪽 끌기로 고르는 영역(화면 좌표)
  const boxFrom = useRef(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeGroup = useCallback(() => setGroup(null), []);
  const closeMoving = useCallback(() => setMoving(null), []);
  const [find, setFind] = useState(''); // 지도 검색어
  const [searching, setSearching] = useState(false); // 검색 상자가 열려 있는가
  const [treeSel, setTreeSel] = useState(null); // 트리에서 고른 항목: 'n:지식 id' | 'g:그룹 이름'
  const [treeW, setTreeW] = useStored('treeW', 200);
  const [treeMin, setTreeMin] = useStored('treeMin', false);
  const treeRef = useRef(null);
  const [narrow, setNarrow] = useState(NARROW.matches); // 좁은 창에는 트리 대신 지도 위에 검색 버튼
  useEffect(() => { const on = () => setNarrow(NARROW.matches); NARROW.addEventListener('change', on); return () => NARROW.removeEventListener('change', on); }, []);
  const treeCol = treeMin ? 48 : treeW;
  const [gsel, setGsel] = useState([]); // 이름을 눌러 고른 그룹
  const [edgeSel, setEdgeSel] = useState(null); // 고른 선의 id
  // 선이 아닌 곳을 누르면 선 고르기를 푼다(다른 곳의 Delete가 선을 지우지 않게)
  useEffect(() => {
    if (!edgeSel) return undefined;
    const away = (e) => { if (!e.target.closest?.('.react-flow__edge, .cut')) setEdgeSel(null); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [edgeSel]);
  const [hits, setHits] = useState(null); // 검색에 맞는 지식 id. null = 검색 안 함
  useEffect(() => {
    let stale = false; // 늦게 온 이전 검색 결과는 버린다
    if (!find.trim()) setHits(null);
    else api.search(find).then((ids) => { if (!stale) setHits(ids); });
    return () => { stale = true; };
  }, [find, map]);
  // 노드 표시: 점검에서 헷갈린 지식(weak), 검색 결과(hit·miss)
  const gradeNode = async (id, result) => {
    try {
      await api.gradeNode(id, result);
      setRun((r) => r && { ...r, fail: false, grade: { ...r.grade, [id]: result } });
      await load();
    } catch { setRun((r) => r && { ...r, fail: true }); }
  };
  const family = (id) => [id, ...map.nodes.filter((n) => n.parentId === id).flatMap((n) => family(n.id))]; // 자기와 자손
  const adj = useMemo(() => {
    const out = new Map();
    const tie = (a, b) => out.set(a, (out.get(a) || new Set()).add(b));
    (map ? [...map.edges, ...map.links] : []).forEach((e) => { tie(e.source, e.target); tie(e.target, e.source); });
    return out;
  }, [map]);
  // 상위·하위·연결선이 모두 없는 지식
  const lone = useMemo(() => (map ? map.nodes.filter((n) => !adj.has(n.id)).map((n) => n.id) : []), [map, adj]);
  useEffect(() => { if (!lone.length) setFilter((f) => (f.lone ? { ...f, lone: false } : f)); }, [lone]);
  const banned = pick && map ? new Set(pick.whole ? family(pick.nodeId) : [pick.nodeId]) : null; // 붙일 수 없는 지식
  const [hover, setHover] = useState(null); // 마우스를 올린 지식
  const up = useMemo(() => new Map((map?.groups || []).map((g) => [g.name, g.parent])), [map]);
  const byId = useMemo(() => new Map((map?.nodes || []).map((n) => [n.id, n])), [map]);
  const word = filter.q.trim().toLowerCase();
  const matched = map && (word || filter.weak || filter.lone) // 필터에 맞는 지식. null = 필터 안 함
    ? map.nodes.filter((n) => (!word || n.title.toLowerCase().includes(word)) && (!filter.weak || n.weak) && (!filter.lone || !adj.has(n.id))).map((n) => n.id) : null;
  const around = local && within(adj, local.id, local.depth);
  const shows = (id) => (!around || around.has(id)) && !(filter.hide && matched && !matched.includes(id));
  const sel = treeSel?.slice(2);
  const treeHits = !treeSel || !map ? [] : treeSel[0] === 'n' ? (byId.has(sel) ? [sel] : []) : membersOf(map.nodes, up, sel);
  const found = matched || (treeHits.length ? treeHits : hits); // 강조할 지식. null = 강조 없음
  // 마우스를 올린 지식과 이어진 지식만 밝게. 떠올리기·바꾸기·끌기 중에는 하지 않는다
  const near = hover && !live && !pick && byId.has(hover) && shows(hover) && !nodes.some((n) => n.dragging) ? new Set([hover, ...(adj.get(hover) || [])]) : null;
  const radiusOf = (id) => dotRadius(adj.get(id)?.size || 0);
  const maxDegree = Math.max(0, ...[...adj.values()].map((s) => s.size));
  const lodOf = (id) => { // 배율이 낮으면 숨길 수 있는 단계. 고르거나 강조한 지식과 떠올리기·바꾸기 중에는 숨기지 않는다
    const held = live || pick || near?.has(id) || around || rest.includes(id) || found?.includes(id) || nodes.some((n) => n.id === id && n.selected);
    const tier = tierOf(adj.get(id)?.size || 0, maxDegree);
    return !tier || (held && (tier === 'low' || tier === 'mid')) ? '' : `lod-${tier}`;
  };
  const marked = useMemo(() => nodes.map((n) => {
    const hid = hidden(n.id), info = byId.get(n.id), open = live && !hid && run.ids.includes(n.id);
    const shade = banned ? banned.has(n.id) && 'miss' : near ? !near.has(n.id) && 'far' : found && (found.includes(n.id) ? 'hit' : 'miss');
    const keep = !!(near?.has(n.id) || n.selected || shade === 'hit' || rest[0] === n.id || hid || open || around || (info && !info.parentId && adj.has(n.id)));
    // 떠올리는 중이거나 복습에 남은 대상이면 문답이 정답을 알려 주므로 버튼을 숨긴다
    const attach = live || rest.includes(n.id) ? [] : (map?.links || []).filter((l) => !l.name && l.target === n.id && !rest.includes(l.source))
      .map((l) => ({ id: l.source, title: byId.get(l.source)?.title }));
    return { ...n, hidden: !shows(n.id), className: [n.data.weak && !hid && 'weak', shade, rest[0] === n.id && 'cur', lodOf(n.id)].filter(Boolean).join(' '),
      data: { ...n.data, live, hid, open, keep, r: radiusOf(n.id), color: (adj.get(n.id)?.size || 0) >= HUB ? 'var(--accent)' : colorOf(info?.label), rest: rest.includes(n.id), grade: run?.grade[n.id], onGrade: gradeNode, attach: attach.length ? attach : undefined } };
  }), [nodes, hits, run, pick, adj, byId, hover, review, treeSel, filter, local]);

  const freed = min ? sideW + 5 - 68 : 0; // 메뉴를 접어 생긴 폭은 채팅이 가져간다
  const pos = useMemo(() => (map ? layout(map.nodes) : {}), [map]);
  const titleOf = (id) => map.nodes.find((n) => n.id === id)?.title;
  const load = async () => { setMap(await api.listMap()); };
  const loadRecent = async () => { setRecent(await api.listChats()); };
  useEffect(() => { load(); loadRecent(); }, []);

  // 고른 지식(하나 또는 여럿)이 있으면 그 가운데로, 없으면 트리 전체를 가운데로. fit이면 모두 보이게 줄인다
  const place = (fit) => {
    const el = mapRef.current;
    if (!el || !map?.nodes.length) return;
    const wanted = [].concat(focus.current ?? []).filter((id) => pos[id]);
    focus.current = null;
    const b = bounds(wanted.length ? wanted : Object.keys(pos), pos, FRAME);
    const z = fit === true ? Math.max(0.4, Math.min(1, (el.clientWidth - 40) / (b.r - b.l), (el.clientHeight - 130) / (b.b - b.t))) : rf.getZoom();
    rf.setViewport({ x: el.clientWidth / 2 - (b.l + b.r) / 2 * z, y: el.clientHeight / 2 - (b.t + b.b) / 2 * z, zoom: z });
  };
  // 지식이 늘거나 줄 때만 가운데로 다시 맞춘다(끌기·라벨·선 변경에는 화면을 움직이지 않는다)
  useEffect(() => { setLocal(null); if (!recenter.current && !stay.current) place(); stay.current = false; }, [map?.nodes.map((n) => n.id).join()]);
  useEffect(() => { const on = () => place(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, [map]);
  useEffect(() => {
    if (!map) return;
    dragFrames.current = null;
    const made = selectNext.current;
    selectNext.current = null;
    setNodes((old) => stacked(map.nodes).map((n, z) => {
      const was = old.find((o) => o.id === n.id);
      // zIndex 1부터: 0이면 다른 그룹의 테두리·이름이 점 위에 깔려 끌기를 가로챈다
      return { ...was, id: n.id, type: 'k', position: pos[n.id], zIndex: z + 1, data: { title: n.title, summary: n.summary, weak: n.weak, memo: n.memo }, ...(made && { selected: made.includes(n.id) }) };
    }));
    if (recenter.current) { recenter.current = false; place(); }
  }, [map]);
  const select = (...ids) => setNodes((old) => old.map((n) => ({ ...n, selected: ids.includes(n.id) })));
  // 선택 줄에 올릴 지식을 고른다(빈 목록이면 해제)
  const choose = (ids) => {
    setPicked(ids); select(...ids); setGsel([]); setTreeSel(null);
    if (ids.length) { setFilter((f) => ({ ...f, lone: false })); setRun((r) => (r?.ended ? null : r)); }
  };
  // 연습 중 채팅 삭제 등으로 사라진 지식은 연습에서 뺀다
  useEffect(() => {
    if (!map) return;
    const has = (id) => map.nodes.some((n) => n.id === id);
    setRun((r) => (!r || (has(r.root) && r.ids.every(has)) ? r : has(r.root) ? { ...r, ids: r.ids.filter(has) } : null));
    // 삭제·합치기로 없어진 대상은 복습에서 빼고 N을 줄인다
    setReview((r) => {
      if (!r || (r.ids.every(has) && r.seen.every(has))) return r;
      const ids = r.ids.filter(has), i = r.ids.slice(0, r.i).filter(has).length;
      return { ...r, ids, i, seen: r.seen.filter(has), ended: r.ended || i >= ids.length };
    });
  }, [map]);
  const begin = (root, ids) => {
    select(); setFind(''); setSearching(false); setPicked([]); setPick(null); resetView(); setReview(null); setChoosing(false); setGsel([]); setTreeSel(null);
    setRun({ root, ids, shown: [], grade: {} });
  };
  useEffect(() => { stick.current = true; }, [view]);
  useEffect(() => { if (logRef.current && stick.current) logRef.current.scrollTop = 1e6; }, [views, view, folded]);
  // 입력창 높이를 내용에 맞춘다(최대 높이는 CSS)
  useEffect(() => { const el = qRef.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [q, mapOpen, chatW, folded]);

  const add = (...items) => items.map((x) => ({ ...x, id: ++seq.current }));
  const push = (v, items) => setViews((s) => ({ ...s, [v]: [...(s[v] || []), ...items] }));
  const swap = (v, id, items) => setViews((s) => (s[v] ? { ...s, [v]: s[v].flatMap((x) => (x.id === id ? items : [x])) } : s)); // 지워진 대화는 건너뛴다
  const patch = (v, id, p) => setViews((s) => (s[v] ? { ...s, [v]: s[v].map((x) => (x.id === id ? { ...x, ...p } : x)) } : s));

  async function send(e) {
    e.preventDefault();
    const text = q.trim();
    if (busy) return;
    if (!text) { setNoQ(true); return; }
    setQ(''); setBusy(true);
    const v = view ?? `new:${++seq.current}`;
    const used = model;
    const [me, wait] = add({ t: 'me', text }, { t: 'wait' });
    setView(v);
    stick.current = true;
    push(v, [me, wait]);
    const off = api.onAskText((reqId, part) => { if (reqId === wait.id) swap(v, wait.id, [{ ...wait, model: used, text: part }]); });
    try {
      const r = await api.ask(text, used, chatIds.current[v] || null, wait.id, tpl.id);
      chatIds.current[v] = r.chatId;
      // 저장까지 끝낸 뒤 답을 확정해 카드 버튼으로 두 번 저장되지 않게 한다. 실패하면 카드로 다시 저장할 수 있다
      const wanted = auto && r.knowledge; // 퀴즈·채점·잡담은 자동으로 넣지 않는다(카드로는 저장 가능)
      const place = wanted && await saveAt({ ...r.placement, question: text, answer: r.answer, situation: r.situation }).catch(() => false);
      const kept = !!place;
      if (kept) await load();
      swap(v, wait.id, add(...r.relatedIds.map((id) => ({ t: 'old', node: id })), { t: 'ai', model: used, text: r.answer, q: text, at: r.at, tokens: r.tokens, r, saved: kept, place, fail: wanted && !kept }));
      loadRecent();
    } catch { swap(v, wait.id, add({ t: 'err' })); }
    off();
    setBusy(false);
  }

  async function openChat(id) {
    setChatMin(false);
    const open = Object.keys(views).find((v) => chatIds.current[v] === id);
    if (open) { setView(open); return; }
    const turns = await api.readChat(id);
    chatIds.current[id] = id;
    // 저장 제안이 없는 예전 대화는 새 주제·질문 제목으로 카드를 시작한다
    const items = turns.flatMap((t) => add({ t: 'me', text: t.question }, { t: 'ai', model: t.model, text: t.answer, q: t.question, saved: t.saved, at: t.at, tokens: t.tokens,
      r: { answer: t.answer, situation: t.situation || '', placement: t.placement || { mode: 'new', title: '' } } }));
    setViews((s) => (s[id] ? s : { ...s, [id]: items }));
    setView(id);
  }

  function openNode(id) {
    if (hidden(id)) return; // 가린 지식은 창을 열지 않는다
    setPicked([]); select(id);
    api.openNode(id, live);
  }
  // 바꾸기 중에는 붙일 곳을 묻고, 가린 지식의 첫 클릭은 제목만 펼친다
  const clickNode = (id, e) => {
    if (pick) return banned.has(id) ? say('자기 자신과 딸린 연관 지식에는 붙일 수 없어요') : setPickAt({ x: e.clientX, y: e.clientY, target: id });
    if (hidden(id)) setRun((r) => ({ ...r, shown: [...r.shown, id] }));
    else if (!e.detail) openNode(id); // 키보드(Enter)는 연다
    else { window.getSelection().removeAllRanges(); setPicked([]); } // 마우스 클릭은 선택만(React Flow가 한다)
  };

  function beginPick(v, x) {
    const { id, entryId, mode } = x.place;
    choose([]); resetView(); setFind(''); setRun((r) => (r?.ended ? null : r));
    setPick({ v, item: x.id, nodeId: id, entryId, whole: mode !== 'append', q: x.q, label: mode !== 'append' ? titleOf(id) : x.q });
    focus.current = id;
    if (mapOpen) place(); else setMapOpen(true);
  }
  async function relocate(mode, targetId, title) {
    const { v, item, nodeId, entryId, whole } = pick;
    setPickAt(null); setTitling(null);
    let id;
    try { id = await api.relocate({ nodeId, entryId, whole, mode, targetId, title }); } catch { say('옮기지 못했어요. 지도를 확인해 주세요.'); return; }
    const to = mode === 'append' ? 'append' : targetId ? 'branch' : 'new';
    // 지식째 합쳤으면 그 지식에 저장했던 다른 답도 합친 곳을 가리킨다
    const follow = (key, x) => {
      if (key === v && x.id === item) return { ...x, place: { mode: to, id, entryId, moved: [] } };
      return whole && mode === 'append' && x.place?.id === nodeId ? { ...x, place: { ...x.place, mode: 'append', id, moved: [] } } : x;
    };
    relocated.current.push(new Map(Object.entries(views).flatMap(([key, items]) => items.filter((x) => follow(key, x) !== x).map((x) => [`${key}/${x.id}`, x.place]))));
    setViews((s) => Object.fromEntries(Object.entries(s).map(([key, items]) => [key, items.map((x) => follow(key, x))])));
    setPick(null);
    focus.current = id; recenter.current = true;
    await load();
    say('옮겼어요');
  }

  const askChoice = (props) => new Promise((done) => setChoice({ ...props, done: (x) => { setChoice(null); done(x); } }));
  // 하위가 있으면 자식까지/이 지식만을 묻는다. 취소면 null
  const withKids = async (ids, extra, title) => {
    if (!extra.length) return ids;
    const v = await askChoice({ title, options: [['all', `연관 지식까지 (${ids.length + extra.length}개)`, 'pri'], ['one', `이 지식만 (${ids.length}개)`]] });
    return v && (v === 'all' ? [...ids, ...extra] : ids);
  };
  async function regroup(chosen, name) {
    const by = new Map(map.nodes.map((n) => [n.id, n]));
    let ids = chosen, moved = { pos, pinned: new Set() };
    if (name) {
      const extra = [...new Set(ids.flatMap(family))].filter((i) => !ids.includes(i) && !by.get(i).label);
      ids = await withKids(ids, extra, `딸린 연관 지식 ${extra.length}개도 함께 넣을까요?`);
      if (!ids) return;
      moved = gather(map.nodes, pos, ids, membersOf(map.nodes, up, name).filter((i) => !ids.includes(i)));
    }
    const changed = [...new Set([...ids, ...moved.pinned])].map((id) => by.get(id));
    await api.batch([['arrange', changed.map(({ id, x, y, label }) => ({ id, ...(moved.pinned.has(id) ? moved.pos[id] : { x, y }), label: ids.includes(id) ? name : label }))]],
      name ? `「${name}」 그룹으로 모으기` : '그룹에서 빼기');
    choose([]);
    if (name) { focus.current = [...new Set([...membersOf(map.nodes, up, name), ...ids])]; recenter.current = true; }
    await load();
    say(name ? `「${name}」 그룹으로 모았어요` : '그룹에서 뺐어요');
  }
  // 고른 그룹들을 name 그룹 안으로 묶고 한곳으로 모은다
  async function nestGroups(names, name) {
    const to = name.trim().slice(0, 30);
    if (!to) return say('그룹 이름을 적어 주세요');
    if (up.has(to)) {
      for (let g = to; g; g = up.get(g)) if (names.includes(g)) return say('자기 자신이나 하위 그룹에는 넣을 수 없어요');
    } else if (names.some((g) => up.get(g) !== up.get(names[0]))) return say('같은 상위에 있는 그룹끼리만 묶을 수 있어요');
    const level = (g) => (g ? 1 + level(up.get(g)) : 0);
    const taken = new Set();
    const block = (g) => {
      const ids = membersOf(map.nodes, up, g).filter((i) => !taken.has(i));
      ids.forEach((i) => taken.add(i));
      return ids.length > 0 && { ids, rect: frame(map.nodes.filter((n) => ids.includes(n.id)), up, pos, g) };
    };
    // 깊은 그룹부터 자기 몫을 가져가고, 남은 것이 대상 그룹의 기존 구성원
    const moving = [...names].sort((a, b) => level(b) - level(a)).map(block).filter(Boolean).sort((a, b) => a.rect.l - b.rect.l);
    const moved = lineUp(map.nodes, pos, [up.has(to) && block(to), ...moving].filter(Boolean));
    const changed = map.nodes.filter((n) => moved.pinned.has(n.id));
    try {
      await api.batch([['nest', names, to], ['arrange', changed.map(({ id, label }) => ({ id, label, ...moved.pos[id] }))]], `「${to}」 그룹으로 묶기`);
    } catch { return say('묶지 못했어요. 지도를 확인해 주세요.'); }
    setGsel([]); focus.current = [...taken]; recenter.current = true;
    await load();
    say(`「${to}」 그룹으로 묶었어요`);
  }
  async function ungroup(name) {
    try { await api.ungroup(name); } catch { return say('그룹을 풀지 못했어요. 지도를 확인해 주세요.'); }
    setGsel([]); setTreeSel(null);
    await load();
    say(`「${name}」 그룹을 풀었어요`);
  }
  // 선 지우기(확인 없이). 상위-하위 선이면 아래 지식이 최상위가 되는데, 자동 배치가 지식을 옮기지 않게 지금 자리를 저장한다
  async function cut({ id, source, target }) {
    setEdgeSel(null);
    try {
      if (id.startsWith('link:')) await api.unlink(source, target);
      else {
        const keep = settle(map.nodes.map((n) => (n.id === target ? { ...n, parentId: null } : n)), pos, new Map([[target, pos[target]]]));
        await api.batch([['place', [...keep].map(([i, p]) => ({ id: i, ...p }))], ['setParent', target, null]], '선 삭제');
      }
      say('선을 지웠어요 · ⌘Z로 되돌리기');
    } catch { say('선을 지우지 못했어요. 지도를 확인해 주세요.'); }
    await load();
  }
  // 새로 놓을 지식들의 가운데를 화면의 점(없으면 지도 가운데)에 맞춘다. 있는 지식과 겹치면 오른쪽으로 민다
  const landing = (items, client) => {
    const r = mapRef.current.getBoundingClientRect();
    const to = rf.screenToFlowPosition(client || { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const xs = items.map((i) => i.x), ys = items.map((i) => i.y);
    const dx = to.x - (Math.min(...xs) + Math.max(...xs)) / 2, dy = to.y - (Math.min(...ys) + Math.max(...ys)) / 2;
    let moved = items.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy }));
    while (moved.some((m) => map.nodes.some((o) => Math.hypot(pos[o.id].x - m.x, pos[o.id].y - m.y) < D + 16))) moved = moved.map((m) => ({ ...m, x: m.x + D + 24 }));
    return moved;
  };
  const showMade = async (ids, text) => {
    stay.current = true; selectNext.current = ids; setPicked([]); setTreeSel(null); resetView();
    await load();
    say(text);
  };
  const addNote = async (memo, value) => {
    const [at] = landing([{ x: 0, y: 0 }]);
    const id = await api.addNode({ ...value, ...at, memo });
    setAdding(null);
    await showMade([id], '노드를 추가했어요');
  };
  // 복사 대상: 지도에서 선택한 지식, 없으면 트리에서 고른 지식
  const selection = () => {
    const ids = nodes.filter((n) => n.selected).map((n) => n.id);
    return ids.length || treeSel?.[0] !== 'n' ? ids : treeHits;
  };
  const copyNodes = (ids) => { clip.current = ids.map((id) => ({ id, ...at(id) })); say(`${ids.length}개를 복사했어요. ⌘/Ctrl+V로 붙여넣기`); };
  const pasteNodes = async () => {
    const items = clip.current.filter((c) => byId.has(c.id));
    if (!items.length) return say('복사한 노드가 지워졌어요');
    try { await showMade(await api.copyNodes(landing(items, mouseAt.current)), `${items.length}개를 붙여넣었어요`); }
    catch { say('붙여넣지 못했어요. 지도를 확인해 주세요.'); }
  };
  // 필터와 주변만 보기를 모두 푼다
  function resetView() { setFilter(NO_FILTER); setFilterOpen(false); setLocal(null); }
  const refine = (part) => { setFind(''); setTreeSel(null); setFilter((f) => ({ ...f, ...part })); };
  const showLocal = (id, depth) => {
    choose([]); setFind(''); setFilter(NO_FILTER); setFilterOpen(false); setRun((r) => (r?.ended ? null : r)); setLocal({ id, depth });
    focus.current = [...within(adj, id, depth)]; place(true);
  };
  const exitLocal = () => { setLocal(null); place(true); };
  function showLonely() {
    const on = !filter.lone;
    choose([]); setFind(''); setLocal(null); setFilter((f) => ({ ...f, lone: on }));
    if (on) { focus.current = lone; place(true); }
  }
  // 오늘 복습: 예정일이 된 지식(헷갈림, 오래된 예정일, 만든 순). 없으면 점검한 적 없는 지식(만든 순)
  const quizzable = (map?.nodes || []).filter((n) => !n.memo); // 메모는 질문이 없어 복습에서 뺀다
  const due = quizzable.filter((n) => n.due && n.due <= day).sort((a, b) => b.weak - a.weak || a.due.localeCompare(b.due));
  const fresh = quizzable.filter((n) => !n.checked);
  const pool = (due.length ? due : fresh).map((n) => n.id);
  const reviewLabel = !due.length && fresh.length ? '새 지식 점검' : '오늘 복습';
  // 지금 차례를 가운데에 두고 지식 창을 연다. 끝났으면 창을 닫는다. 창이 열리기 전에 남은 대상을 먼저 알린다
  const goReview = (r) => {
    setReview(r); sendReview(r);
    if (r.ended) { api.closeNode(); return; }
    focus.current = r.ids[r.i]; place(); openNode(r.ids[r.i]);
  };
  const startReview = (ids) => {
    setChoosing(false); setRun(null); setPick(null); resetView(); setFind(''); setGsel([]); setTreeSel(null);
    goReview({ label: reviewLabel, ids, i: 0, seen: [], ended: false });
  };
  const nextReview = (id) => {
    if (!reviewing || review.ids[review.i] !== id) return;
    const i = review.i + 1;
    goReview({ ...review, i, seen: [...review.seen, id], ended: i >= review.ids.length });
  };
  useEffect(() => api.onReviewNext(nextReview));
  // 지도 단축키. 창·상자가 떠 있으면 그쪽이 먼저라 캡처 단계에서 확인한다
  useEffect(() => {
    if (!mapOpen) return undefined;
    const key = (e) => {
      if (document.querySelector('dialog[open], .pop')) return;
      if (e.key === 'Escape' && choosing) { setChoosing(false); return; }
      if (e.key === 'Escape') { setPick(null); resetView(); setEdgeSel(null); setGsel([]); setTreeSel(null); setPicked([]); select(); if (local) place(true); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && cutting && !e.target.closest?.('input, textarea, select, [contenteditable]')) { e.preventDefault(); cut(cutting); return; }
      if (!(e.metaKey || e.ctrlKey) || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.code === 'KeyA') {
        e.preventDefault();
        if (!live && !pick && map) choose(map.nodes.map((n) => n.id).filter(shows)); // 보이는 점만
        return;
      }
      if (e.shiftKey || e.altKey || e.repeat || live || pick || !map) return;
      if (e.code === 'KeyZ') { e.preventDefault(); api.undo(); }
      if (e.code === 'KeyC') {
        const ids = selection();
        if (!ids.length || String(window.getSelection())) return; // 글을 골랐으면 원래의 글 복사
        e.preventDefault(); copyNodes(ids);
      }
      if (e.code === 'KeyV' && clip.current.length) { e.preventDefault(); pasteNodes(); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  // ⌘Z(어느 창에서든) 뒤: 화면은 옮기지 않고 지도와 채팅의 저장 표시를 다시 읽는다
  const undone = async (r) => {
    if (!r) return say('되돌릴 것이 없어요');
    const places = r.op === 'relocate' ? relocated.current.pop() : null;
    if (r.failed) return say(`그 뒤에 더한 문답·점검이 있어 되돌릴 수 없어요: ${r.label}`);
    const next = await api.listMap();
    const turns = (await Promise.all(Object.keys(views).map((v) => chatIds.current[v]).filter(Boolean).map((id) => api.readChat(id)))).flat();
    const saved = new Map(turns.map((t) => [JSON.stringify([t.question, t.answer]), t.saved]));
    setViews((s) => Object.fromEntries(Object.entries(s).map(([v, items]) => [v, items.map((x) => {
      const k = x.t === 'ai' && JSON.stringify([x.q, x.text]), at = `${v}/${x.id}`;
      return saved.has(k) || places?.has(at) ? { ...x, ...(saved.has(k) && { saved: saved.get(k) }), ...(places?.has(at) && { place: places.get(at) }) } : x;
    })])));
    stay.current = next.nodes.map((n) => n.id).join() !== map?.nodes.map((n) => n.id).join();
    setEdgeSel(null); choose([]); setMap(next); loadRecent();
    say(`되돌렸어요: ${r.label}`);
  };
  useEffect(() => api.onUndone(undone));

  // 지식 창에서 나누기·덧대기를 하면 지도를 다시 읽고 고른 상태를 비운다
  useEffect(() => api.onMapChanged((keep) => { if (!keep) select(); load(); }), []);

  // 결과가 없으면 false(상자를 열어 둔다). 빈 검색어는 강조를 지운다.
  async function runSearch(text) {
    const ids = await api.search(text);
    if (text.trim() && !ids.length) return false;
    setSearching(false); resetView(); setTreeSel(null);
    setFind(text);
    if (ids.length) focusNode(ids[0], ids);
    return true;
  }

  function focusNode(id, shown = hits) {
    if (shown && !shown.includes(id)) setFind(''); // 가려는 지식이 흐리게 남지 않게
    focus.current = id; resetView(); setTreeSel(null);
    openNode(id);
    if (mapOpen) place(); else setMapOpen(true); // 닫혀 있으면 onInit에서 옮긴다
  }

  // 지운 문답을 화면의 대화에도 반영한다: 채팅까지 지웠으면 문답을 빼고, 아니면 저장됨 표시만 맞춘다
  async function removeNode(opts) {
    const r = await api.remove(opts);
    const key = (q, a) => JSON.stringify([q, a]);
    const saved = new Map(r.turns.map((t) => [key(t.question, t.answer), t.saved]));
    const mark = (x) => {
      const k = x.t === 'ai' && key(x.q, x.text);
      return saved.has(k) ? { ...x, saved: saved.get(k), open: false } : x;
    };
    const scrub = (items) => {
      if (!opts.chats) return items.map(mark);
      return byTurn(items).filter((t) => !t.some((x) => x.t === 'ai' && saved.has(key(x.q, x.text)))).flat();
    };
    // 파일까지 사라진 대화는 화면에서도 닫는다(답을 받는 중이면 남긴다)
    const dead = Object.keys(views).filter((v) => r.chats.includes(chatIds.current[v]) && !views[v].some((x) => x.t === 'wait'));
    dead.forEach((v) => delete chatIds.current[v]);
    setViews((s) => Object.fromEntries(Object.entries(s).filter(([v]) => !dead.includes(v)).map(([v, items]) => [v, scrub(items)])));
    setView((v) => (dead.includes(v) ? null : v));
    select(); setDel(null); setPicked([]);
    say('지식을 지웠어요 · ⌘Z로 되돌리기');
    load(); loadRecent();
  }

  async function removePicked() {
    const turns = await api.removeMany(picked);
    const saved = new Map(turns.map((t) => [JSON.stringify([t.question, t.answer]), t.saved]));
    setViews((s) => Object.fromEntries(Object.entries(s).map(([v, items]) => [v, items.map((x) => {
      const k = x.t === 'ai' && JSON.stringify([x.q, x.text]);
      return saved.has(k) ? { ...x, saved: saved.get(k), open: false } : x;
    })])));
    choose([]); setDropping(false);
    say(`지식 ${picked.length}개를 지웠어요 · ⌘Z로 되돌리기`);
    load(); loadRecent();
  }

  async function removeTurn({ v, id, at }) {
    const gone = await api.removeTurn(chatIds.current[v], at);
    // 파일까지 사라진 대화는 화면에서도 닫는다(답을 받는 중이면 남긴다)
    if (gone && !views[v].some((x) => x.t === 'wait')) {
      delete chatIds.current[v];
      setViews(({ [v]: _, ...rest }) => rest);
      setView((now) => (now === v ? null : now));
    } else {
      setViews((s) => ({ ...s, [v]: byTurn(s[v]).filter((t) => !t.some((x) => x.id === id)).flat() }));
    }
    setDrop(null); load(); loadRecent();
  }

  async function removeChat(id) {
    await api.removeChat(id);
    const dead = Object.keys(views).filter((v) => chatIds.current[v] === id);
    dead.forEach((v) => delete chatIds.current[v]);
    setViews((s) => Object.fromEntries(Object.entries(s).filter(([v]) => !dead.includes(v))));
    setView((v) => (dead.includes(v) ? null : v));
    setDrop(null); load(); loadRecent();
  }
  // 답을 받는 중인 채팅은 지우지 않는다(답이 오면 대화 파일이 다시 생긴다)
  const waiting = (id) => Object.entries(views).some(([v, items]) => chatIds.current[v] === id && items.some((x) => x.t === 'wait'));

  const savePlaces = async (items, text) => { await api.batch([['place', items]], text); await load(); };
  // 끌 때 따라오지 않고 제자리에 남는 하위: 지식을 끌면 다른 그룹의 하위, 테두리를 끌면(frame) 구성원이 아닌 하위 모두
  const held = (moving, frame, label = new Map(map.nodes.map((n) => [n.id, n.label]))) =>
    map.nodes.filter((n) => !moving.has(n.id) && moving.has(n.parentId) && (frame || (label.get(n.id) && label.get(n.id) !== label.get(n.parentId))))
      .map((n) => [n.id, pos[n.id]]);
  // 끄는 동안 옮긴 적 없는 자식이 상위를 따라온다(저장은 끈 노드와 남는 하위)
  const shift = (now, frame) => {
    const fixed = new Map([...held(now, frame), ...now]);
    const at = layout(map.nodes.map((n) => ({ ...n, ...fixed.get(n.id) })));
    setNodes((old) => old.map((n) => ({ ...n, position: at[n.id] })));
    return [...fixed].map(([id, p]) => ({ id, ...p }));
  };
  const dragged = (list) => new Map(list.map((n) => [n.id, n.position]));
  const dragStop = async (list) => {
    const now = dragged(list);
    const moves = dragFrames.current ? dropTargets(list, dragFrames.current, (id) => byId.get(id)?.label) : [];
    dragFrames.current = null; setOnto([]);
    const items = shift(now);
    if (moves.length) await dropInto(now, moves);
    else await savePlaces(items, list.length > 1 ? `지식 ${list.length}개 이동` : `「${titleOf(list[0].id)}」 이동`);
  };
  // 다른 그룹에 놓은 지식(moves: {id, from, to})의 그룹을 바꾼다. 있던 그룹이 있으면 선을 어떻게 할지 묻는다
  const dropInto = async (now, moves) => {
    const label = new Map(map.nodes.map((n) => [n.id, n.label]));
    const next = new Map([...label, ...moves.map((m) => [m.id, m.to])]);
    const relabeled = map.nodes.map((n) => ({ ...n, label: next.get(n.id) }));
    const asked = moves.filter((m) => m.from);
    // 새 그룹(하위 그룹 포함) 밖과 이어진 선
    const outside = ({ source, target }) => asked.some((m) => {
      const other = source === m.id ? target : target === m.id ? source : null;
      return other && !membersOf(relabeled, up, m.to).includes(other);
    });
    const links = map.links.filter(outside), tree = map.edges.filter(outside), lines = links.length + tree.length;
    const targets = [...new Set(moves.map((m) => m.to))];
    let how = 'keep';
    if (asked.length) {
      const to = [...new Set(asked.map((m) => m.to))], g = to.length === 1 ? `「${to[0]}」` : '';
      how = await askChoice({
        title: asked.length === 1 ? `「${titleOf(asked[0].id)}」${eul(titleOf(asked[0].id))} ${g} 그룹으로 옮길까요?` : g ? `지식 ${asked.length}개를 ${g} 그룹으로 옮길까요?` : `지식 ${asked.length}개의 그룹을 바꿀까요?`,
        note: `지금은 ${[...new Set(asked.map((m) => `「${m.from}」`))].join('·')} 그룹에 있어요.`,
        options: [['keep', '연관관계 유지', '', '그룹만 바꾸고 선은 그대로 둬요'],
          ['cut', '연관관계 삭제', 'danger', lines ? `새 그룹 밖과 이어진 연결선 ${links.length}개, 가지 선 ${tree.length}개를 지워요` : '지울 선이 없어요', !lines],
          ['copy', `${g || '놓은 그룹'}에 노드 복사`, '', '원본은 제자리에 두고, 선 없는 복사본을 만들어요']],
      });
      if (!how) { setNodes((old) => old.map((n) => ({ ...n, position: pos[n.id] }))); say('원래 자리로 돌렸어요'); return; }
    }
    const copied = how === 'copy' ? asked : [];
    const rest = new Map([...now].filter(([id]) => !copied.some((m) => m.id === id)));
    const after = new Map([...next, ...copied.map((m) => [m.id, label.get(m.id)])]);
    // 바꾸기 전이나 후에 상위와 그룹이 다른 하위는 따라오지 않고 제자리에
    const keep = new Map([...held(rest), ...held(rest, false, after), ...rest]);
    if (how === 'cut') {
      const off = new Set(tree.map((e) => e.target));
      const want = layout(map.nodes.map((n) => ({ ...n, ...keep.get(n.id) })));
      off.forEach((id) => keep.set(id, want[id]));
      settle(map.nodes.map((n) => (off.has(n.id) ? { ...n, parentId: null } : n)), want, keep);
    }
    const calls = [['arrange', [...keep].map(([id, p]) => ({ id, x: p.x, y: p.y, label: after.get(id) }))]];
    if (how === 'cut') calls.push(...links.map((l) => ['unlink', l.source, l.target]), ...tree.map((e) => ['setParent', e.target, null]));
    if (copied.length) calls.push(['copyNodes', copied.map((m) => ({ id: m.id, ...now.get(m.id), label: m.to }))]);
    const one = moves.length === 1 && moves[0], single = targets.length === 1 && targets[0];
    const name = copied.length ? '노드 복사' : one ? `「${titleOf(one.id)}」 ${one.from ? '그룹 변경' : '그룹에 넣기'}` : `지식 ${moves.length}개 그룹 변경`;
    try { await api.batch(calls, name); } catch { await load(); say('옮기지 못했어요. 지도를 확인해 주세요.'); return; }
    stay.current = copied.length > 0; // 복사본이 생겨도 화면은 그대로
    await load();
    say(copied.length ? (single ? `「${single}」에 복사했어요` : `지식 ${copied.length}개를 복사했어요`)
      : !asked.length && single ? `「${single}」 그룹에 넣었어요`
      : (one ? `「${one.from}」 → 「${one.to}」` : `지식 ${moves.length}개의 그룹을 바꿨어요`) + (how === 'cut' ? ` · 선 ${lines}개 삭제` : ''));
  };
  // 그룹 테두리를 끌면 안의 지식(ids)만 상대 위치를 지키며 함께 간다. 끌지 않고 놓으면 onClick
  const dragProps = (ids, name, onClick) => ({
    onPointerDown: (e) => {
      if (e.button !== 0 || (pick && !onClick)) return;
      e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
      frameDrag.current = { x: e.clientX, y: e.clientY, from: ids.map((id) => [id, spot.get(id) || pos[id]]) };
    },
    onPointerMove: (e) => {
      const g = frameDrag.current;
      if (!g || (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4)) return;
      g.moved = true;
      if (pick) return;
      const z = rf.getZoom(), dx = (e.clientX - g.x) / z, dy = (e.clientY - g.y) / z;
      g.items = shift(new Map(g.from.map(([id, p]) => [id, { x: p.x + dx, y: p.y + dy }])), true);
    },
    onPointerUp: () => { const g = frameDrag.current; if (g && !g.moved && onClick) { frameDrag.current = null; onClick(); } },
    onLostPointerCapture: () => { const g = frameDrag.current; frameDrag.current = null; if (g?.items) savePlaces(g.items, `「${name}」 그룹 이동`); },
  });
  const center = (b) => {
    const el = mapRef.current, zoom = rf.getZoom();
    rf.setViewport({ x: el.clientWidth / 2 - (b.l + b.r) / 2 * zoom, y: el.clientHeight / 2 - (b.t + b.b) / 2 * zoom, zoom });
  };
  // 트리 항목: 검색 결과처럼 강조하고 가운데에 둔다. 다시 누르면 해제
  const pickTree = (key) => {
    if (treeSel === key) { setTreeSel(null); return; }
    const name = key.slice(2), one = key[0] === 'n' && byId.get(name);
    const b = one ? bounds([name], pos) : frame(map.nodes, up, pos, name);
    choose([]); setFind(''); resetView(); setRun((r) => (r?.ended ? null : r)); setTreeSel(key);
    center(b);
  };
  // 옮긴 위치를 모두 비우고 items만 다시 놓는다. 성공한 뒤에만 백업을 바꾼다
  const resetPlaces = async (items, nextBackup) => {
    await api.resetPlaces(items);
    setBackup(nextBackup);
    recenter.current = true;
    await load();
  };
  const connect = async (c) => {
    if (c.source === c.target) return;
    const ends = [c.source, c.target];
    if (map.links.some((l) => ends.includes(l.source) && ends.includes(l.target))) { say('이미 이어진 지식이에요'); return; }
    await api.link({ source: c.source, target: c.target, sourceHandle: 'r', targetHandle: 'l' }); await load(); // 변은 표시에 쓰지 않는다
    setNaming({ ...dropAt.current, source: c.source, target: c.target, name: '' }); // 긋자마자 관계 이름을 묻는다
  };
  const menuAt = (e, what) => { e.preventDefault(); setGroup(null); setMenu({ x: e.clientX, y: e.clientY, ...what }); };
  // 바탕 오른쪽 끌기: 영역에 걸린 노드를 고르고 카테고리 입력창을 띄운다(React Flow의 영역 선택은 왼쪽 버튼 전용)
  const area = (a, e) => ({ left: Math.min(a.x, e.clientX), top: Math.min(a.y, e.clientY), right: Math.max(a.x, e.clientX), bottom: Math.max(a.y, e.clientY) });
  const boxDown = (e) => {
    // 그룹 이름의 오른쪽 누르기는 그룹 메뉴
    if (e.button !== 2 || !(e.target.classList.contains('react-flow__pane') || (e.target.closest('.grp') && !e.target.closest('.name')))) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    boxFrom.current = { x: e.clientX, y: e.clientY };
  };
  const boxMove = (e) => {
    const a = boxFrom.current;
    if (a && (box || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 4)) setBox(area(a, e));
  };
  const boxEnd = () => { boxFrom.current = null; setBox(null); };
  const boxUp = (e) => {
    const a = boxFrom.current;
    if (!a || e.button !== 2) return;
    boxEnd();
    if (!box) return; // 끌지 않은 오른쪽 누르기
    const r = area(a, e);
    const ids = [...mapRef.current.querySelectorAll('.react-flow__node')].filter((el) => {
      const n = el.getBoundingClientRect();
      return n.left < r.right && n.right > r.left && n.top < r.bottom && n.bottom > r.top;
    }).map((el) => el.dataset.id);
    if (live || pick) select(...ids); else choose(ids); // 떠올리는 중에는 선택 줄을 띄우지 않는다
  };
  const askGroup = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const labels = new Set(picked.map((id) => map.nodes.find((n) => n.id === id)?.label || ''));
    setGroup({ x: r.left, y: r.bottom + 6, ids: picked, text: labels.size === 1 ? [...labels][0] : '' });
  };

  const has = map && map.nodes.length > 0;
  const groups = [...up.keys()];
  const pinned = map?.nodes.filter(isMoved) || []; // 직접 옮긴 지식
  const spot = new Map(nodes.map((n) => [n.id, n.position])); // 끄는 동안에도 선의 변이 따라 바뀌게 화면 위치를 본다
  const linked = (map?.links || []).filter((l) => !hidden(l.source) && !hidden(l.target));
  const chosen = new Set([hover, ...nodes.filter((n) => n.selected).map((n) => n.id)]); // 연관선을 진하게 할 지식
  const both = (e) => shows(e.source) && shows(e.target);
  const edgeProps = (e, id, base) => ({ id, source: e.source, target: e.target, type: 'dot', sourceHandle: 'c', targetHandle: 'c',
    data: { from: radiusOf(e.source), to: radiusOf(e.target) },
    className: [base, ...[e.source, e.target].map(lodOf).filter((c) => c === 'lod-low' || c === 'lod-mid'), id === edgeSel && 'sel', near && (e.source === hover || e.target === hover ? 'on' : 'far')].filter(Boolean).join(' ') || undefined });
  const rfEdges = (map?.edges || []).filter(both).map((e) => edgeProps(e, `${e.source}>${e.target}`))
    .concat(linked.filter(both).map((l) => { const id = `link:${l.source}>${l.target}`; return { ...l,
      ...edgeProps(l, id, ['link', !l.name && 'attach', (chosen.has(l.source) || chosen.has(l.target)) && 'strong'].filter(Boolean).join(' ')), label: id === edgeSel ? undefined : l.name || undefined,
      markerEnd: { type: MarkerType.ArrowClosed, color: l.name ? LINK : MUTE, width: 27, height: 27, markerUnits: 'userSpaceOnUse' } }; }));
  const cutting = live || pick ? null : rfEdges.find((e) => e.id === edgeSel);
  const at = (id) => spot.get(id) || pos[id];
  const gpicked = gsel.filter((g) => up.has(g));
  const toggleGroup = (name) => {
    const next = gpicked.includes(name) ? gpicked.filter((g) => g !== name) : [...gpicked, name];
    choose([]); setGsel(next);
  };
  const groupMenu = (name) => (e) => { if (pick || live) e.preventDefault(); else menuAt(e, { group: name }); };
  // 그룹 테두리. 주변만 보기·숨기기에서는 보이는 지식만 감싼다
  const frames = [];
  if (map) {
    const where = Object.fromEntries(map.nodes.map((n) => [n.id, at(n.id)]));
    const visible = map.nodes.filter((n) => shows(n.id));
    const walk = (name) => {
      const rect = frame(visible, up, where, name);
      if (rect) frames.push({ name, rect, ids: membersOf(map.nodes, up, name) });
      subsOf(up, name).forEach(walk);
    };
    subsOf(up, '').forEach(walk);
  }

  // 저장한 답이 지도 어디에 있는지. 그 지식이 지워졌으면 글을 감춘다
  // shortcut: 이번에 연 화면에서 저장한 답만 안다. 지난 대화에도 보이려면 대화 파일에 지식 id를 남긴다.
  const placeText = ({ mode, id, moved = [] }) => {
    const node = map?.nodes.find((n) => n.id === id);
    if (!node) return null;
    if (mode === 'append') return `「${node.title}」에 덧붙임`;
    const where = mode === 'branch' && node.parentId ? `「${titleOf(node.parentId)}」 연관 새 지식` : '새 주제';
    // 그 뒤에 다른 곳으로 옮겼거나 지운 지식은 뺀다
    const under = moved.map((c) => map.nodes.find((n) => n.id === c)).filter((n) => n?.parentId === id);
    if (!under.length) return where;
    return `${where} · 「${under[0].title}」${under.length > 1 ? ` 등 ${under.length}개를` : '을'} 연관으로 모음`;
  };

  function item(v, x) {
    switch (x.t) {
      case 'me': return <div className="me">{x.text}</div>;
      case 'wait': if (!x.text) return <div className="wait">답을 기다리는 중…</div>; // 글이 오기 시작하면 답으로 그린다
      case 'ai': return <div><div className="who">{x.model}</div><Md className="ai" text={x.text} />
        {x.t === 'ai' && (<>
          <div className="cardrow">
            {x.fail && <div className="err" role="alert">{ERR_SAVE}</div>}
            {x.tokens > 0 && <small className="tok">{x.tokens.toLocaleString('ko-KR')} 토큰</small>}
            {x.saved && x.place && placeText(x.place) && <button className="savedAt" title="지도에서 보기" onClick={() => focusNode(x.place.id)}>{placeText(x.place)}</button>}
            {x.saved && x.place?.entryId && placeText(x.place) && <button className="moveBtn" disabled={live} title={live ? '떠올리는 중에는 바꿀 수 없어요' : '저장 위치 바꾸기'} onClick={() => beginPick(v, x)}>바꾸기</button>}
            <button className="x cardBtn" aria-label={x.saved ? '저장됨' : '카드로 저장'} title={x.saved ? '저장됨' : '카드로 저장'} aria-expanded={!!x.open} disabled={x.saved}
              onClick={() => patch(v, x.id, { open: !x.open, fail: false })}>{x.saved ? CHECK : CARD}</button>
            <button className="x dropBtn" aria-label="문답 삭제" title="삭제" onClick={() => setDrop({ v, id: x.id, at: x.at })}>{TRASH}</button>
          </div>
          {x.open && <SaveCard item={x} nodes={map?.nodes || []}
            onSkip={() => patch(v, x.id, { open: false })}
            onFail={() => patch(v, x.id, { open: false, fail: true })}
            onSaved={(place) => { patch(v, x.id, { open: false, saved: true, place }); load(); }} />}
        </>)}</div>;
      case 'err': return <div className="err">{ERR_ASK}</div>;
      case 'old': return map && !titleOf(x.node) ? null : <button className="old" onClick={() => focusNode(x.node)}><span><small>예전에 물은 것</small>{map && titleOf(x.node)}</span><span aria-hidden="true">→</span></button>;
    }
  }

  const width = (ref) => ref.current.getBoundingClientRect().width;
  const searchBtn = has && <button className="x" id="searchOpen" aria-label="지식 검색" title={live ? '떠올리는 중에는 검색할 수 없어요' : '지식 검색'} disabled={live} onClick={() => setSearching(true)}>{FIND}</button>;

  return (
    <div className={'app' + (min ? ' min' : '')} style={{ '--side-w': `${sideW}px`, '--chat-w': `${chatW}px`, '--freed': `${freed}px`, '--tree-w': `${treeCol}px` }}>
      <div className="drag" />
      <nav className="side" ref={sideRef} aria-label="메뉴">
        <div className="shead"><button className="x" id="collapse" aria-label={min ? '메뉴 펴기' : '메뉴 접기'} aria-expanded={!min} onClick={() => setMin(!min)}>{PANEL}</button></div>
        <button className="item" id="newChat" aria-label="새 채팅" title={min ? '새 채팅' : undefined} onClick={() => { showChat(); setView(null); qRef.current.focus(); }}>{PLUS}<span>새 채팅</span></button>
        <button className="item" id="mapToggle" aria-label="map" title={min ? 'map' : undefined} aria-pressed={mapOpen} onMouseDown={noFocus} onClick={() => setMapOpen(!mapOpen)}>
          {NODES}<span>map</span></button>
        <div className="cap">최근 대화</div>
        <div id="recent">{recent.map((c) => (
          <div className="rec" key={c.id}>
            <button className={'item' + (chatIds.current[view] === c.id ? ' on' : '')} title={c.title} onClick={() => openChat(c.id)}><span>{c.title}</span></button>
            <button className="x more" aria-label={`${c.title} 메뉴`} title="메뉴" aria-haspopup="menu" onMouseDown={noFocus}
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setGroup(null); setMenu({ x: r.left, y: r.bottom + 4, chat: c }); }}>{MORE}</button>
          </div>))}</div>
      </nav>
      <Divider id="d1" label="메뉴 폭 조절" dir={1} width={() => width(sideRef)} onWidth={(w) => setSideW(clamp(w, 200, 360))} />
      <div className={'main' + (mapOpen ? ' open' : '') + (folded ? ' folded' : '')} id="main" ref={mainRef}>
        {mapOpen && (<>
          {!narrow && (<>
            <aside className={'tree' + (treeMin ? ' min' : '')} id="tree" ref={treeRef} aria-label="지식 트리">
              <div className="thead"><button className="x" id="treeFold" aria-label={treeMin ? '트리 메뉴 펴기' : '트리 메뉴 접기'} title={treeMin ? '트리 메뉴 펴기' : '트리 메뉴 접기'} aria-expanded={!treeMin} onClick={() => setTreeMin(!treeMin)}>{PANEL}</button>{searchBtn}</div>
              {!treeMin && map && <div className="tbody"><Tree nodes={map.nodes} up={up} picked={treeSel} mask={hidden} onPick={live || pick ? null : pickTree} /></div>}
            </aside>
            <Divider id="d3" label="트리 메뉴 폭 조절" dir={1} width={() => width(treeRef)} onWidth={(w) => setTreeW(clamp(w, 200, 420))} />
          </>)}
          {/* 지도를 누르면 입력란 초점을 풀어 Space+끌기가 되게 한다 */}
          <section className="map" id="map" ref={mapRef} aria-label="map"
            onPointerDown={boxDown} onPointerMove={boxMove} onPointerUp={boxUp} onPointerCancel={boxEnd}
            onPointerMoveCapture={(e) => { mouseAt.current = { x: e.clientX, y: e.clientY }; }} onPointerLeave={() => { mouseAt.current = null; }}
            onPointerDownCapture={(e) => { if (e.target.closest('.react-flow__renderer') && document.activeElement?.tagName === 'TEXTAREA') document.activeElement.blur(); }}>
            <ReactFlow nodes={marked} edges={rfEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} nodeOrigin={[0.5, 0.5]} connectionRadius={32} onNodesChange={onNodesChange} onNodeClick={(e, n) => clickNode(n.id, e)} onInit={() => place()}
              onNodeDoubleClick={(e, n) => { if (!pick && !hidden(n.id) && !e.target.closest('.g')) openNode(n.id); }}
              /* 바탕 왼쪽·휠 버튼 끌기는 이동, 오른쪽 끌기는 여러 노드 고르기(boxDown) */
              panOnDrag={[0, 1]} selectNodesOnDrag={false} elevateNodesOnSelect={false}
              nodeDragThreshold={4}
              onNodeDragStart={(_e, n) => { if (picked.length && !picked.includes(n.id)) setPicked([]); dragFrames.current = live || pick ? null : frames; }}
              onNodeDrag={(_e, _n, list) => { shift(dragged(list)); if (dragFrames.current) setOnto(dropTargets(list, dragFrames.current, (id) => byId.get(id)?.label).map((m) => m.to)); }}
              onNodeDragStop={(_e, _n, list) => dragStop(list)}
              connectionLineComponent={PullLine}
              nodesConnectable={!pick} connectionMode={ConnectionMode.Loose} onConnect={connect} isValidConnection={(c) => c.source !== c.target}
              onConnectEnd={(e) => { dropAt.current = { x: e.clientX, y: e.clientY }; }}
              onNodeContextMenu={(e, n) => { if (pick) e.preventDefault(); else menuAt(e, { node: n.id }); }}
              onEdgeContextMenu={(e, edge) => { if (edge.className?.startsWith('link') && !pick) menuAt(e, { link: edge }); else e.preventDefault(); }}
              onNodeMouseEnter={(_e, n) => setHover(n.id)} onNodeMouseLeave={() => setHover(null)}
              selectionKeyCode={null} multiSelectionKeyCode={null} deleteKeyCode={null}
              onPaneClick={() => { setFind(''); setPicked([]); setGsel([]); setTreeSel(null); }}
              onEdgeClick={(_e, edge) => { if (!live && !pick) { choose([]); setEdgeSel(edge.id); } }}
              minZoom={MIN_ZOOM} maxZoom={2} proOptions={{ hideAttribution: true }}>
              <Scale target={mapRef} />
              <ViewportPortal>{(dragFrames.current || frames).map(({ name, rect, ids }) => {
                const on = gpicked.includes(name) ? ' on' : '';
                return (
                  <div className={'grp' + on + (near ? ' far' : '') + (onto.includes(name) ? ' target' : '')} key={name} data-group={name} style={{ '--g': colorOf(name), left: rect.l, top: rect.t, width: rect.r - rect.l, height: rect.b - rect.t }}>
                    {['t', 'b', 'l', 'r'].map((side) => <i key={side} className={`${side} nopan`} {...dragProps(ids, name)} />)}
                    {/* 이름을 끌면 안의 지식이 함께 가고, 누르면 묶을 그룹으로 고른다 */}
                    <i className={'name nopan' + on} {...dragProps(ids, name, pick || live ? undefined : () => toggleGroup(name))} onContextMenu={groupMenu(name)}>{name}</i>
                  </div>);
              })}
                {cutting && <button className="cut nopan" aria-label="선 삭제" title="선 삭제" onClick={() => cut(cutting)}
                  style={{ left: (at(cutting.source).x + at(cutting.target).x) / 2, top: (at(cutting.source).y + at(cutting.target).y) / 2 }}>{XI}</button>}
              </ViewportPortal>
              {has && <Mini pos={Object.fromEntries(Object.entries(pos).filter(([id]) => shows(id)))} />}
            </ReactFlow>
            {map && !has && (
              <div className="empty" id="empty">
                <h2>첫 질문을 해 보세요</h2>
                <p>질문하고 저장하면 여기에 지식이 가지로 쌓여요.</p>
                <div className="chips" id="examples">{EXAMPLES.map((t) => <button key={t} onClick={() => { showChat(); setQ(t); setNoQ(false); qRef.current.focus(); }}>{t}</button>)}</div>
              </div>
            )}
            <div className="bar" id="mapbar">
              {has && !reviewing && <button className="ib on" id="reviewStart" aria-label={`${reviewLabel} ${pool.length}`} data-tip={`${reviewLabel} ${pool.length}개`} disabled={!pool.length || live || !!pick} aria-expanded={choosing}
                onClick={() => { if (pool.length <= 5) startReview(pool); else setChoosing(!choosing); }}>{REVIEW}<b>{pool.length}</b></button>}
              {has && <button className="ib" id="sortAll" aria-label="전체 새로 정렬" data-tip="전체 새로 정렬: 직접 옮긴 자리를 비우고 다시 놓아요" disabled={!pinned.length} onClick={() => setSorting(true)}>{SORT}</button>}
              {has && backup && <button className="btn" id="sortUndo" onClick={() => resetPlaces(backup, null)}>되돌리기</button>}
              {has && <button className="ib" id="lonely" aria-label={`연결 없음 ${lone.length}`} data-tip={`연결 없음 ${lone.length}: 선이 하나도 없는 지식 강조`} aria-pressed={filter.lone} disabled={!lone.length || live || !!pick} onClick={showLonely}>{LONELY}<b>{lone.length}</b></button>}
              {has && <button className="ib" id="filterBtn" aria-label="필터" data-tip="필터" aria-expanded={filterOpen} aria-pressed={!!matched} disabled={live || !!pick}
                onClick={() => { setChoosing(false); setFilterOpen(!filterOpen); }}>{FILTER}</button>}
              {narrow && searchBtn}
              {map && <button className="ib" id="addNode" aria-label="노드 추가" data-tip="노드 추가" aria-haspopup="menu" disabled={live || !!pick}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setGroup(null); setMenu({ x: r.right - 150, y: r.bottom + 6, add: true }); }}>{PLUS}</button>}
              <button className="x" id="mapClose" aria-label="지도 닫기" title="지도 닫기" onClick={() => setMapOpen(false)}>{XI}</button>
            </div>
            <Zoom />
            {filterOpen && has && !live && !pick && <div className="filter" id="filterPanel" role="group" aria-label="필터">
              <input id="filterQ" aria-label="필터: 제목에 든 말" placeholder="제목에 든 말" autoComplete="off" value={filter.q} onChange={(e) => refine({ q: e.target.value })} />
              <div><button className="btn" aria-pressed={filter.weak} onClick={() => refine({ weak: !filter.weak })}>헷갈림만</button>
                <button className="btn" aria-pressed={filter.lone} disabled={!lone.length} onClick={() => refine({ lone: !filter.lone })}>연결 없음만</button></div>
              <div><span>안 맞는 것</span>{[['흐리게', false], ['숨기기', true]].map(([text, hide]) => <button key={text} className="btn" aria-pressed={filter.hide === hide} onClick={() => refine({ hide })}>{text}</button>)}</div>
              <output id="filterCount">{matched ? `맞는 지식 ${matched.length}개` : `전체 ${map.nodes.length}개`}</output>
              <button className="btn" onClick={() => refine(NO_FILTER)}>필터 지우기</button>
            </div>}
            {choosing && !live && !pick && !reviewing && <div className="choose" id="reviewChoose">
              {[5, 10].filter((k) => k < pool.length).concat(0).map((k) => <button key={k} className="btn" aria-pressed={count === k}
                onClick={() => { setCount(k); startReview(k ? pool.slice(0, k) : pool); }}>{k ? `${k}개` : `전부 ${pool.length}개`}</button>)}
            </div>}
            <div className="bars">
            {local && byId.has(local.id) && <div className="practice" id="localBar" role="status"><span>「{titleOf(local.id)}」 주변 · 깊이</span>
              {[1, 2, 3].map((d) => <button key={d} className="btn" aria-pressed={local.depth === d} onClick={() => showLocal(local.id, d)}>{d}</button>)}
              <button className="btn" onClick={exitLocal}>전체 보기</button></div>}
            {pick && <div className="practice" id="pickBar" role="status"><span>「{pick.label}」 붙일 지식을 누르세요</span>
              <button className="btn" onClick={(e) => { if (pick.whole) relocate('branch', null); else { const r = e.currentTarget.getBoundingClientRect(); setTitling({ x: r.left, y: r.bottom + 6, target: null }); } }}>연관 없이 두기</button>
              <button className="btn" onClick={() => setPick(null)}>취소 (Esc)</button></div>}
            {picked.length > 0 && !live && !pick && <div className="practice" id="selBar" role="status"><span>{picked.length}개 선택</span>
              <button className="btn pri" onClick={askGroup}>그룹으로 묶기</button><button className="btn danger" onClick={() => setDropping(true)}>삭제</button>
              <button className="btn" onClick={() => choose([])}>선택 해제</button></div>}
            {review && map && (() => {
              const known = review.seen.filter((id) => { const n = map.nodes.find((m) => m.id === id); return n && n.checked === day && !n.weak; }).length;
              return (
                <div className="practice" id="review" role="status">
                  {reviewing
                    ? <><span>{review.label} {review.i + 1}/{review.ids.length}</span><button className="btn" onClick={() => openNode(review.ids[review.i])}>이어서</button>
                      <button className="btn" onClick={() => goReview({ ...review, ended: true })}>끝내기</button></>
                    : <><span>본 지식 {review.seen.length}개 · 알았어 {known}개</span><button className="btn" onClick={() => setReview(null)}>닫기</button></>}
                </div>);
            })()}
            </div>
            {gpicked.length > 0 && !live && !pick && <form className="practice" id="groupBar" onSubmit={(e) => { e.preventDefault(); nestGroups(gpicked, e.currentTarget.elements.group.value); }}>
              <span>그룹 {gpicked.length}개 선택</span><input name="group" placeholder="상위 그룹 이름" aria-label="상위 그룹 이름" maxLength={30} autoComplete="off" />
              <button className="btn pri">그룹으로 묶기</button><button type="button" className="btn" onClick={() => setGsel([])}>선택 해제</button></form>}
            {toast && <div className="toast" id="toast" role="status">{toast.text}</div>}
            {run && map && (() => {
              const graded = run.ids.filter((id) => run.grade[id]).length;
              const unsure = run.ids.filter((id) => run.grade[id] === 'unsure');
              return (
                <div className="practice" id="practice" role="status">
                  {live
                    ? <><span>「{titleOf(run.root)}」 떠올리기 · 채점 {graded}/{run.ids.length}</span><button className="btn" onClick={() => setRun({ ...run, ended: true })}>끝내기</button></>
                    : <><span>{graded ? `채점한 ${graded}개 중 알았어 ${graded - unsure.length}개` : '채점한 지식이 없어요'}</span>
                      {unsure.length > 0 && <button className="btn" onClick={() => begin(run.root, unsure)}>헷갈린 것 다시</button>}
                      <button className="btn" onClick={() => setRun(null)}>닫기</button></>}
                  {run.fail && <span className="err" role="alert">{ERR_GRADE}</span>}
                </div>);
            })()}
            {box && <div className="marquee" style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} />}
          </section>
          {!folded && <Divider id="d2" label="지도와 채팅 폭 조절" dir={-1} width={() => width(chatRef) - freed}
            onWidth={(w) => setChatW(clamp(w, 320, Math.max(320, width(mainRef) - 365 - freed - (narrow ? 0 : treeCol + 5))))} />}
        </>)}
        <section className={'chat' + (view === null ? ' blank' : '')} id="chat" ref={chatRef} aria-label="채팅">
          <div className="log" id="log" ref={logRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
            {view === null && <h1 className="hello">무엇이 궁금한가요?</h1>}
            {Object.entries(views).map(([v, items]) => (
              <div className="view" key={v} hidden={v !== view}>{items.map((x) => <div key={x.id} className="turn">{item(v, x)}</div>)}</div>))}
          </div>
          <form className="composer" id="composer" onSubmit={send}>
            <div className="cbox">
              <textarea id="q" ref={qRef} rows={2} placeholder="무엇이 궁금한가요?" aria-label="질문" aria-describedby="qHint" autoComplete="off" value={q}
                onChange={(e) => { setQ(e.target.value); setNoQ(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
              <div className="under">
                <Mic onNote={(text, err) => { setNoQ(false); setVoice({ text, err }); }}
                  onText={(t) => { setQ((old) => (old.trim() ? `${old.trimEnd()} ${t}` : t)); qRef.current.focus(); }} />
                <button className="send" id="send" aria-label="보내기" title="보내기" disabled={busy}>{icon(<path d="M12 19V5M6 11l6-6 6 6" />)}</button></div>
            </div>
            <p className={'hint' + (!noQ && !voice.err ? ' info' : '')} id="qHint" role="status">{noQ ? '질문을 입력해 주세요.' : voice.text}</p>
            <div className="outside">
              <button type="button" className="switch" id="autoSort" role="switch" aria-checked={auto} onClick={() => setAuto(!auto)}
                title={auto ? '답을 받으면 AI가 분류해 지식 지도에 저장해요' : '답 아래 카드 버튼으로 직접 저장해요'}><span>자동 분류</span><i aria-hidden="true" /></button>
              <button type="button" className="tplBtn" id="tplBtn" aria-haspopup="dialog" onClick={() => setTplOpen(true)}><span>템플릿: {tpl.name}</span>{DOWN}</button>
              <Combo opts={MODEL_NAMES.map((m) => ({ v: m, t: m }))} value={model} onChange={setModel} label="모델" />
            </div>
          </form>
        </section>
        <div className="bar" id="chatbar">
          <button className="x" id="chatFold" aria-label={folded ? '채팅 펴기' : '채팅 접기'} title={folded ? '채팅 펴기' : '채팅 접기'} aria-expanded={!folded} onMouseDown={noFocus}
            onClick={() => { setChatMin(!folded); if (!folded) setMapOpen(true); }}>{CHAT_PANEL}</button>
        </div>
      </div>
      {tplOpen && <TemplateBox value={tpl.id} onPick={setTpl} onClose={() => setTplOpen(false)} />}
      {menu && (
        <Pop x={menu.x} y={menu.y} onClose={closeMenu} id="nodeMenu" role="menu">
          {menu.group
            ? <button role="menuitem" id="ungroup" onClick={async () => { const name = menu.group; setMenu(null); await ungroup(name); }}>그룹 풀기</button>
            : menu.add
            ? [['문답 노드', false], ['메모 노드', true]].map(([text, memo]) => <button key={text} role="menuitem" onClick={() => { setMenu(null); setAdding({ memo }); }}>{text}</button>)
            : menu.chat
            ? <button role="menuitem" className="danger" disabled={waiting(menu.chat.id)} onClick={() => { setDrop({ chat: menu.chat }); setMenu(null); }}>삭제하기</button>
            : menu.link
            ? (<>
              <button role="menuitem" onClick={() => { setNaming({ x: menu.x, y: menu.y, source: menu.link.source, target: menu.link.target, name: menu.link.name || '' }); setMenu(null); }}>이름 바꾸기</button>
              <button role="menuitem" onClick={async () => { setMenu(null); await api.unlink(menu.link.source, menu.link.target); await load(); }}>연결 끊기</button>
            </>)
            : (<>
              <button role="menuitem" id="localView" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => { showLocal(menu.node, 1); setMenu(null); }}>주변만 보기</button>
              <button role="menuitem" id="practiceStart" disabled={live || family(menu.node).length < 2} onClick={() => { begin(menu.node, family(menu.node).slice(1)); setMenu(null); }}>가리고 떠올리기</button>
              <button role="menuitem" disabled={hidden(menu.node)} onClick={() => { setGroup({ x: menu.x, y: menu.y, node: menu.node, text: titleOf(menu.node) }); setMenu(null); }}>주제 수정</button>
              <button role="menuitem" id="reparent" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => { setMoving({ x: menu.x, y: menu.y, node: menu.node }); setMenu(null); }}>연관 바꾸기</button>
              <button role="menuitem" id="copyNode" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => {
                const ids = selection().includes(menu.node) ? selection() : [menu.node];
                select(...ids); copyNodes(ids); setMenu(null);
              }}>복사<kbd>⌘C</kbd></button>
              <button role="menuitem" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => { setDel(map.nodes.find((n) => n.id === menu.node)); setMenu(null); }}>삭제</button>
            </>)}
        </Pop>
      )}
      {group && (
        <Pop x={group.x} y={group.y} onClose={closeGroup} id="groupBox">
          <form onSubmit={async (e) => {
            e.preventDefault(); const text = e.currentTarget.elements.text.value; setGroup(null);
            if (!group.node) { await regroup(group.ids, text.trim()); return; }
            await api.rename(group.node, text); await load();
          }}>
            {group.node
              ? <label className="f">주제<input name="text" defaultValue={group.text} required pattern=".*\S.*" autoComplete="off" /></label>
              : <label className="f">그룹 ({group.ids.length}개)<input name="text" defaultValue={group.text} placeholder="그룹 이름 (비우면 빼기)" maxLength={30} autoComplete="off" list="groupNames" /><datalist id="groupNames">{groups.map((g) => <option key={g} value={g} />)}</datalist></label>}
            <button className="btn pri">확인</button>
          </form>
        </Pop>
      )}
      {pickAt && pick && (() => {
        const title = titleOf(pickAt.target);
        return (
          <Pop x={pickAt.x} y={pickAt.y} onClose={closePickAt} id="pickMenu" role="menu">
            <button role="menuitem" onClick={() => { if (pick.whole) relocate('branch', pickAt.target); else { setTitling(pickAt); setPickAt(null); } }}>「{title}」 연관 새 지식</button>
            <button role="menuitem" onClick={() => relocate('append', pickAt.target)}>「{title}」에 덧붙임</button>
          </Pop>
        );
      })()}
      {titling && pick && (
        <Pop x={titling.x} y={titling.y} onClose={closeTitling}>
          <form id="titleForm" onSubmit={(e) => { e.preventDefault(); relocate('branch', titling.target, e.currentTarget.elements.title.value); }}>
            <label className="f">새 지식 제목<input name="title" defaultValue={pick.q.slice(0, 40)} required pattern=".*\S.*" autoComplete="off" /></label>
            <button className="btn pri">확인</button>
          </form>
        </Pop>
      )}
      {naming && (
        <Pop key={`${naming.source}>${naming.target}`} x={naming.x} y={naming.y} onClose={closeNaming} id="linkName">
          <form onSubmit={async (e) => { e.preventDefault(); const name = e.currentTarget.elements.name.value; setNaming(null); await api.nameLink(naming.source, naming.target, name); await load(); }}>
            <label className="f">관계 이름<input name="name" defaultValue={naming.name} placeholder="예: 같은 원리" maxLength={30} autoComplete="off" /></label>
            <div className="row"><button className="btn pri">확인</button><button type="button" className="btn" onClick={closeNaming}>{naming.name ? '취소' : '건너뛰기'}</button></div>
          </form>
        </Pop>
      )}
      {adding && <AddDialog memo={adding.memo} onAdd={(value) => addNote(adding.memo, value)} onClose={() => setAdding(null)} />}
      {choice && <ChoiceDialog {...choice} />}
      {dropping && <DropDialog title={`지식 ${picked.length}개를 삭제할까요?`} note="앱을 끄기 전까지 ⌘/Ctrl+Z로 되돌릴 수 있어요. 남는 연관 지식은 앞 지식에 이어져요. 채팅 내용은 남아요."
        onDrop={removePicked} onClose={() => setDropping(false)} />}
      {moving && (() => {
        const mine = new Set(family(moving.node));
        return (
          <Pop key={moving.node} x={moving.x} y={moving.y} onClose={closeMoving}>
            <PickNode id="reparentForm" others={map.nodes.filter((n) => !mine.has(n.id))} note="고른 지식의 연관 지식으로 옮겨요. 이 지식에 딸린 연관 지식도 함께 가요." ok="바꾸기" top="연관 없이 두기" fail={ERR_MOVE} onClose={closeMoving}
              run={async (to) => { await api.reparent(moving.node, to); closeMoving(); await load(); }} />
          </Pop>
        );
      })()}
      {searching && <SearchBox text={find} onSearch={runSearch} onClose={() => setSearching(false)} />}
      {sorting && <DropDialog title="전체를 새로 정렬할까요?" ok="정렬" tone="pri" error={ERR_SORT}
        note={`직접 옮긴 지식 ${pinned.length}개의 위치가 새 배치로 바뀌어요. 되돌리기를 누르면 정렬 전 배치로 돌아가요.${backup ? ' 이전 정렬의 되돌리기 기록은 사라져요.' : ''}`}
        onDrop={async () => { await resetPlaces([], pinned.map(({ id, x, y }) => ({ id, x, y }))); setSorting(false); }} onClose={() => setSorting(false)} />}
      {del && <DeleteDialog key={del.id} node={del} onDelete={removeNode} onClose={() => setDel(null)} />}
      {drop && (drop.chat
        ? <DropDialog key={drop.chat.id} title={`「${drop.chat.title}」 채팅을 지울까요?`}
            note="대화 기록을 지워요. 지도에 저장한 문답은 지식에서도 빼고, 문답이 남지 않은 지식은 지도에서 지워요. 되돌릴 수 없어요."
            onDrop={() => removeChat(drop.chat.id)} onClose={() => setDrop(null)} />
        : <DropDialog key={drop.id} title="이 질문과 답을 지울까요?"
            note="화면과 대화 기록에서 지워요. 지도에 저장한 문답이면 지식에서도 빼고, 문답이 남지 않은 지식은 지도에서 지워요. 되돌릴 수 없어요."
            onDrop={() => removeTurn(drop)} onClose={() => setDrop(null)} />)}
    </div>
  );
}

const params = new URLSearchParams(location.search);
const nodeId = params.get('node');
createRoot(document.getElementById('root')).render(nodeId ? <NodePage id={nodeId} practicing={params.has('practice')} reviewing={params.has('review')} /> : <ReactFlowProvider><App /></ReactFlowProvider>);
