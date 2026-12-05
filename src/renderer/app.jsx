import { createRoot } from 'react-dom/client';
import { edgeSpot, joinAsk, splitAsk } from './mdshared.js';
import { createPortal, flushSync } from 'react-dom';
import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, Fragment, useId } from 'react';
import { BaseEdge, EdgeLabelRenderer, ReactFlow, ReactFlowProvider, Panel, Handle, Position, ConnectionMode, useNodesState, useReactFlow, ViewportPortal, useViewport, useViewportStore, useConnectionStore, useInternalNode, useOptionsStore } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './app.css';
import MODELS from '../models';
import TEMPLATES from '../templates';
import EXAMPLE_ANSWERS from '../template-examples.json';
import Md from './md';
import { openEditor, TOOLS, activeTools, runTool, linkAt, setLink } from './editor';
import { TextSelection } from '@milkdown/prose/state';
import Mic from './mic';
import { useAttachments, blockReason, Atts, AttachButtons } from './attach';

const api = window.api;
const MODEL_NAMES = Object.keys(MODELS);
const EXAMPLES = ['몬스테라 물은 얼마나 자주 줘요?', '김치는 왜 겨울에 더 천천히 익어요?', '커피는 왜 식으면 더 써요?'];
const ERR_ASK = '답을 받지 못했어요. 잠시 후 다시 보내 주세요.';
const ERR_MOVE = '옮기지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_PANEL = '저장하지 못했어요. 쓴 글은 남겨 뒀어요. 그 칸을 눌렀다 벗어나면 다시 저장해요.';
const ERR_SAVE = '저장하지 못했어요. 질문을 다시 보내 주세요.';
const ERR_GRADE = '기록하지 못했어요. 창을 닫고 다시 열어 주세요.';
const ERR_DEL = '지우지 못했어요. 앱을 다시 켜고 확인해 주세요.';
const NO_WIKI = '그 제목의 지식이 없어요';
const TREE_DRAG = 'application/x-tree-key';
const date = (iso) => new Date(iso).toLocaleDateString('ko-KR');
const icon = (children) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
const CHECK = icon(<path d="M5 12l5 5 9-10" />);
const DOWN = icon(<path d="M7 10l5 5 5-5" />);
const XI = icon(<path d="M6 6l12 12M18 6 6 18" />);
const FIND = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
const PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>);
const WINDOW = icon(<><rect x="3" y="7" width="14" height="14" rx="2" /><path d="M13 11l8-8M15 3h6v6" /></>);
const CHAT_PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>);
const GEAR = icon(<><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4.4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4.4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" /></>);
const PLUS = icon(<path d="M12 5v14M5 12h14" />);
const UP = icon(<path d="M12 19V5M6 11l6-6 6 6" />);
const EDIT = icon(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />);
const TRASH = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
const MORE = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" />);
const NODES = icon(<><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M11 7.3 6.2 15.8M13 7.3l4.8 8.5" /></>);
const IMPORT = icon(<path d="M12 15V4M7 9l5-5 5 5M4 17v3h16v-3" />);
const FILTER = icon(<path d="M4 5h16l-6 7v6l-4 2v-8z" />);
const LEGEND = icon(<path d="M3 6h5M3 12h5M3 18h5M12 6h9M12 12h9M12 18h9" />);
const RELATE = icon(<><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" /></>);
const BOOK = 'M0-5C-2-7-5-7-7-6V5C-5 4-2 4 0 6C2 4 5 4 7 5V-6C5-7 2-7 0-5ZM0-5V6';
const bookIcon = (name) => <svg viewBox="-9 -9 18 18" role={name && 'img'} aria-label={name} aria-hidden={!name}><path d={BOOK} /></svg>;
const LINE_KINDS = [['tier', '상하위'], ['flow', '흐름'], ['rel', '연관'], ['vs', '대립'], ['solve', '해결']];
const LOOP_ERR = '순환이 되는 상하위 선은 만들 수 없어';
const UNFILTERED = { kinds: [], concept: false };
const LINK_ON = icon(<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />);
const LINK_OFF = icon(<path d="M9 7l1-1a4 4 0 0 1 6 6l-1 1M15 17l-1 1a4 4 0 0 1-6-6l1-1M4 4l16 16" />);
// 마우스로 누른 버튼에 초점이 남으면 Shift를 누를 때 강조 테두리가 생긴다(키보드 초점은 그대로)
const noFocus = (e) => e.preventDefault();
const clamp = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));
// 받침 있는 한글로 끝나면 '을', 아니면 '를'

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
// 그룹 트리. up: 그룹 이름 → 상위 그룹 이름(가장 바깥은 '')
const subsOf = (up, name) => [...up.keys()].filter((g) => up.get(g) === name);
const membersOf = (nodes, up, name) => nodes.filter((n) => n.label === name).map((n) => n.id).concat(subsOf(up, name).flatMap((g) => membersOf(nodes, up, g)));
// 하위 그룹 테두리를 감쌀 때의 여백(위는 하위 그룹 이름 자리)
const grow = (f) => ({ l: f.l - 20, t: f.t - 44, r: f.r + 20, b: f.b + 20 });
function frame(nodes, up, pos, name) {
  const rs = nodes.filter((n) => n.label === name).map((n) => bounds([n.id], pos, FRAME))
    .concat(subsOf(up, name).map((g) => { const f = frame(nodes, up, pos, g); return f && grow(f); }).filter(Boolean));
  return rs.length ? { l: Math.min(...rs.map((r) => r.l)), t: Math.min(...rs.map((r) => r.t)), r: Math.max(...rs.map((r) => r.r)), b: Math.max(...rs.map((r) => r.b)) } : null;
}
const groupsUnder = (up, name) => [name, ...subsOf(up, name).flatMap((g) => groupsUnder(up, g))];
const PUSH_GAP = 30, PUSH_REACH = 80;
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const overlap = (p, r, q, s) => {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
  return { depth: r + s - d, x: dx / d, y: dy / d };
};
function scatterSpots(nodes, pos, radius) {
  let seed = 29;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const placed = [];
  return [...new Set(nodes.map((n) => n.label || ''))].flatMap((group) => {
    const ids = nodes.filter((n) => (n.label || '') === group).map((n) => n.id);
    const b = bounds(ids, pos);
    const w = b.r - b.l + 220, h = b.b - b.t + 200, cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
    return ids.map((id) => {
      let best, room = -Infinity;
      for (let i = 0; i < 300 && room < 50; i++) {
        const p = { x: Math.round(cx + (rnd() - 0.5) * w), y: Math.round(cy + (rnd() - 0.5) * h) };
        const free = Math.min(1e6, ...placed.map((q) => apart(p, q) - q.r - radius(id)));
        if (free > room) { best = p; room = free; }
      }
      placed.push({ ...best, r: radius(id) });
      return { id, ...best };
    });
  });
}
function respread(dots, ties, ratio, repel, dist) {
  const cx = dots.reduce((sum, p) => sum + p.x, 0) / dots.length, cy = dots.reduce((sum, p) => sum + p.y, 0) / dots.length;
  const to = dots.map(({ id, r, x, y }) => ({ id, r, x: cx + (x - cx) * ratio, y: cy + (y - cy) * ratio }));
  const point = new Map(to.map((p) => [p.id, p]));
  const wired = ties.filter((e) => point.has(e.source) && point.has(e.target));
  for (let i = 0; i < 60; i++) {
    wired.forEach((e) => {
      const a = point.get(e.source), b = point.get(e.target), d = apart(a, b) || 1, f = (d - dist) / d * 0.15;
      a.x += (b.x - a.x) * f; a.y += (b.y - a.y) * f; b.x -= (b.x - a.x) * f; b.y -= (b.y - a.y) * f;
    });
    for (let m = 0; m < to.length; m++) for (let n = m + 1; n < to.length; n++) {
      const a = to[m], b = to[n], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, short = a.r + b.r + 50 * repel / 100 - d;
      if (short <= 0) continue;
      const f = short / d / 2;
      a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f;
    }
  }
  return to.map(({ id, x, y }) => ({ id, x: Math.round(x), y: Math.round(y) }));
}
const HUB_REACH = 120, DOT_SPACE = 48, CLUSTER_GAP = 120, CENTER_PULL = 0.03;
const meanSpot = (list) => ({ x: list.reduce((sum, p) => sum + p.x, 0) / list.length, y: list.reduce((sum, p) => sum + p.y, 0) / list.length });
function ringSpots(list) {
  const at = meanSpot(list), n = list.length, widest = Math.max(...list.map((p) => p.r));
  if (n === 1) return { ...at, size: widest, spots: [{ id: list[0].id, dx: 0, dy: 0 }] };
  const space = Math.max(DOT_SPACE, 2 * widest + 8), rings = [];
  for (let radius = HUB_REACH * Math.sqrt(Math.max(1, n / 10)), room = 0; room < n; radius += space) {
    const cap = Math.max(2, Math.floor(2 * Math.PI * radius / space));
    room += cap; rings.push({ radius, upTo: room });
  }
  const near = [...list].sort((a, b) => apart(a, at) - apart(b, at));
  const angle = (p) => Math.atan2(p.y - at.y, p.x - at.x), total = rings[rings.length - 1].upTo;
  const spots = rings.flatMap(({ radius, upTo }, i) => {
    const part = near.slice(Math.round(n * (rings[i - 1]?.upTo || 0) / total), Math.round(n * upTo / total)).sort((a, b) => angle(a) - angle(b));
    return part.map((p, j) => { const a = angle(part[0]) + 2 * Math.PI * j / part.length; return { id: p.id, dx: Math.cos(a) * radius, dy: Math.sin(a) * radius }; });
  });
  return { ...at, size: rings[rings.length - 1].radius + widest, spots };
}
function clusterSpots(dots, up) {
  const groups = new Map();
  dots.filter((p) => up.get(p.label)).forEach((p) => groups.set(p.label, [...(groups.get(p.label) || []), p]));
  const discs = [...groups.values()].map(ringSpots);
  const home = meanSpot(discs);
  const pack = (pull) => {
    let moved = false;
    discs.forEach((c) => { c.x += (home.x - c.x) * pull; c.y += (home.y - c.y) * pull; });
    for (let m = 0; m < discs.length; m++) for (let n = m + 1; n < discs.length; n++) {
      const a = discs[m], b = discs[n], d = apart(a, b), short = a.size + b.size + CLUSTER_GAP - d;
      if (short <= 0.5) continue;
      const ux = d ? (b.x - a.x) / d : Math.cos(m + n), uy = d ? (b.y - a.y) / d : Math.sin(m + n), f = short / 2;
      a.x -= ux * f; a.y -= uy * f; b.x += ux * f; b.y += uy * f;
      moved = true;
    }
    return moved;
  };
  for (let i = 0; i < 200; i++) pack(CENTER_PULL);
  for (let i = 0; i < 1000 && pack(0); i++);
  const out = new Map(discs.flatMap((c) => c.spots.map(({ id, dx, dy }) => [id, { x: c.x + dx, y: c.y + dy }])));
  const loose = dots.filter((p) => !out.has(p.id));
  const outside = (p, r) => discs.every((c) => apart(p, c) >= c.size + r + DOT_SPACE);
  const placed = loose.filter((p) => outside(p, p.r));
  placed.forEach((p) => out.set(p.id, p));
  loose.filter((p) => !out.has(p.id)).forEach((p) => {
    const free = (q) => outside(q, p.r) && placed.every((o) => apart(q, o) >= Math.max(DOT_SPACE, o.r + p.r + 8));
    let spot = null;
    for (let ring = 1; !spot; ring++) for (let k = 0; k < ring * 8 && !spot; k++) {
      const a = 2 * Math.PI * k / (ring * 8), q = { x: p.x + Math.cos(a) * ring * DOT_SPACE, y: p.y + Math.sin(a) * ring * DOT_SPACE };
      if (free(q)) spot = q;
    }
    placed.push({ ...spot, r: p.r }); out.set(p.id, spot);
  });
  return dots.map(({ id }) => ({ id, x: Math.round(out.get(id).x), y: Math.round(out.get(id).y) }));
}
function algoPairs(nodes) {
  const tagged = nodes.filter((n) => n.tags);
  return tagged.flatMap((a, i) => tagged.slice(i + 1).filter((b) => a.tags.filter((t) => b.tags.includes(t)).length >= 2).map((b) => ({ source: a.id, target: b.id })));
}
function neighbours(ties) {
  const out = new Map();
  const tie = (a, b) => out.set(a, (out.get(a) || new Set()).add(b));
  ties.forEach((e) => { tie(e.source, e.target); tie(e.target, e.source); });
  return out;
}
function spots(taken, n, x0, y0) {
  const out = [], cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  for (let i = 0; out.length < n; i++) {
    const p = { x: x0 + (i % cols) * (D + 40), y: y0 + Math.floor(i / cols) * (D + 40) };
    if (![...taken, ...out].some((q) => apart(p, q) < D + 16)) out.push(p);
  }
  return out;
}

const MIN_ZOOM = 0.05;
const dotRadius = (links) => 7.8 * (1 + Math.min(0.5, 0.05 * links));
const GROUP_COLORS = ['#a3d4b4', '#aac4ee', '#d3b8ee', '#ecd69c', '#9ddede', '#eeb3ca', '#f0bfa0', '#c6de9c', '#bcbcf2', '#e8a9a9'];
const NO_GROUP = '#dcdcdc';
function paint(saved, names) {
  const fresh = names.filter((name) => !Object.hasOwn(saved, `g:${name}`));
  if (!fresh.length) return saved;
  const next = { ...saved };
  for (const name of fresh) {
    const hash = [...name].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 9973, 0);
    const used = new Set(names.map((n) => next[`g:${n}`]));
    const turns = GROUP_COLORS.map((_, i) => (hash + i) % GROUP_COLORS.length);
    next[`g:${name}`] = turns.find((i) => !used.has(i)) ?? turns[0];
  }
  return next;
}
const pale = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.65 + 255 * 0.35).toString(16).padStart(2, '0')).join('');
const DOT_ZOOM = 0.8;
const dotScale = (zoom) => Math.sqrt(Math.max(1, DOT_ZOOM / zoom));
const wantScale = (zoom) => 1.2 * 1.4 * Math.max(dotScale(zoom), 2 * dotScale(0.2) * (0.2 / zoom) ** 0.79);
const BASE_D = 2 * dotRadius(0);
const ramp = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));
const smallScale = (zoom) => {
  if (zoom >= 0.7) return 1e6;
  const px = zoom >= 0.3 ? 10 + (BASE_D * wantScale(0.7) * 0.7 - 10) * ramp(zoom, 0.3, 0.7) : 8 + 2 * ramp(zoom, 0.1, 0.3);
  return px / (BASE_D * zoom);
};
const floorScale = (zoom) => (zoom >= 0.7 ? 0 : Math.min(smallScale(zoom), 10 / (BASE_D * zoom)));
const fitScale = (zoom, room) => Math.max(Math.min(smallScale(zoom), Math.max(dotScale(zoom), Math.min(wantScale(zoom), room))), floorScale(zoom));
const hubWidth = (zoom) => BASE_D * Math.min(wantScale(zoom), smallScale(zoom)) * (3 - 1.5 * ramp(zoom, 0.3, 0.7));
const headScale = (zoom, room) => Math.min(1, Math.max(dotScale(zoom) * zoom, Math.min(wantScale(zoom), room) * zoom / wantScale(1)));
const roomsOf = (dots) => {
  const out = new Map(dots.map((p) => [p.id, 1e6]));
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
    const a = dots[i], b = dots[j], room = apart(a, b) / (a.r + b.r);
    if (room < out.get(a.id)) out.set(a.id, room);
    if (room < out.get(b.id)) out.set(b.id, room);
  }
  return out;
};
const chain = (up, name) => { const out = []; for (let g = name; up.has(g); g = up.get(g)) out.unshift(g); return out; };
function unpile(circles) {
  const out = circles.map((c) => ({ ...c }));
  for (let n = 0, hit = true; hit && n < 200; n++) {
    hit = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j], d = Math.hypot(b.x - a.x, b.y - a.y), push = (a.r + b.r - d) / 2;
      if (push < 0.5) continue;
      const ux = d ? (b.x - a.x) / d : 1, uy = d ? (b.y - a.y) / d : 0;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      hit = true;
    }
  }
  return out;
}
function lineKinds(links) {
  const dirs = new Map(links.map((l, i) => [`${l.source}>${l.target}`, i]));
  const marked = links.map((l, i) => {
    const back = dirs.get(`${l.target}>${l.source}`);
    if (back === undefined) return { ...l, draw: l.kind };
    const named = !!(l.name || links[back].name);
    return { ...l, two: true, draw: named ? 'flow' : 'tier', ...(!named && i < back && { under: true }) };
  });
  const chain = marked.filter((l) => !l.two && l.kind === 'flow');
  const tails = new Set(chain.map((l) => l.source)), heads = new Set(chain.map((l) => l.target));
  return marked.map((l) => (!l.two && l.kind === 'flow' && !heads.has(l.source) && !tails.has(l.target) ? { ...l, draw: 'rel' } : l));
}
function lookOf(list, keyOf) {
  const top = list.filter((w) => !w.under);
  const kind = top.every((w) => w.draw === top[0].draw) ? top[0].draw : 'mix';
  const from = keyOf(top[0].source);
  const aimed = (kind === 'tier' || kind === 'flow' || kind === 'solve') && top.every((w) => keyOf(w.source) === from && !(kind === 'flow' && w.two));
  return { kind, aimed };
}
function merge(wires, keyOf) {
  const out = new Map();
  for (const wire of wires) {
    const a = keyOf(wire.source), b = keyOf(wire.target);
    if (a === b) continue;
    const key = JSON.stringify([[a, b].sort(), wire.link]);
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(wire);
  }
  return [...out.values()].map((list) => {
    return { first: list.find((w) => w.name) || list.find((w) => !w.under) || list[0], list };
  });
}
// 지식에서 depth 단계 안에 이어진 지식. adj: id → 이웃 id 집합
function within(adj, id, depth) {
  const seen = new Set([id]);
  for (let d = 0, edge = [id]; d < depth; d++) {
    edge = edge.flatMap((i) => [...(adj.get(i) || [])]).filter((i) => !seen.has(i));
    edge.forEach((i) => seen.add(i));
  }
  return seen;
}
const NEAR_STEP = 40, NEAR_GAP = 16;
const clearOf = (a) => (b) => a.r + NEAR_GAP <= b.l || b.r + NEAR_GAP <= a.l || a.b + NEAR_GAP <= b.t || b.b + NEAR_GAP <= a.t;
const middle = ({ l, r, t, b }) => ({ x: (l + r) / 2, y: (t + b) / 2 });
const shifted = ({ l, r, t, b }, dx, dy) => ({ l: l + dx, r: r + dx, t: t + dy, b: b + dy });
function nearest(rect, to, bound, free) {
  const from = middle(rect);
  let best = null;
  for (let k = 0; k * NEAR_STEP < (best ? best.d : bound); k++) {
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j += Math.abs(i) === k ? 1 : 2 * k) {
      const x = i * NEAR_STEP, y = j * NEAR_STEP, d = Math.hypot(x, y);
      if (d >= (best ? best.d : bound)) continue;
      const dx = to.x + x - from.x, dy = to.y + y - from.y;
      if (free(shifted(rect, dx, dy))) best = { d, dx, dy };
    }
  }
  return best;
}
function pullSpots(nodes, up, pos, links, id) {
  const by = new Map(nodes.map((n) => [n.id, n]));
  const home = by.get(id).label || '', around = chain(up, home);
  const stays = new Set(home ? membersOf(nodes, up, home) : [id]);
  const found = [...within(neighbours(links), id, nodes.length)].filter((i) => by.has(i) && !stays.has(i));
  const whole = (i) => { const g = by.get(i).label; return g && !around.includes(g) ? g : null; };
  const groups = [...new Set(found.map(whole).filter(Boolean))];
  const blocks = groups.filter((g) => !chain(up, g).slice(0, -1).some((h) => groups.includes(h)))
    .map((g) => ({ ids: membersOf(nodes, up, g), rect: frame(nodes, up, pos, g), owners: chain(up, g).slice(0, -1) }))
    .concat(found.filter((i) => !whole(i)).map((i) => ({ ids: [i], rect: bounds([i], pos, FRAME), owners: chain(up, by.get(i).label) })));
  const moving = new Set(blocks.flatMap((b) => b.ids));
  const rest = nodes.filter((n) => !moving.has(n.id));
  const dots = rest.map((n) => bounds([n.id], pos, FRAME));
  const frames = [...up.keys()].map((g) => [g, frame(rest, up, pos, g)]).filter(([, rect]) => rect);
  const center = middle(home ? frame(nodes, up, pos, home) : bounds([id], pos, FRAME));
  const far = (b) => apart(middle(b.rect), center);
  const placed = [];
  return blocks.sort((a, b) => far(a) - far(b)).flatMap(({ ids, rect, owners }) => {
    const taken = [...dots, ...frames.filter(([g]) => !owners.includes(g)).map(([, r]) => r), ...placed];
    const free = (r) => taken.every(clearOf(r));
    const to = nearest(rect, center, free(rect) ? far({ rect }) - NEAR_STEP : Infinity, free);
    placed.push(to ? shifted(rect, to.dx, to.dy) : rect);
    return to ? ids.map((i) => ({ id: i, x: Math.round(pos[i].x + to.dx), y: Math.round(pos[i].y + to.dy) })) : [];
  });
}
function crosses(path, r) {
  const m = path.getScreenCTM();
  const a = path.getPointAtLength(0).matrixTransform(m), b = path.getPointAtLength(path.getTotalLength()).matrixTransform(m);
  let from = 0, to = 1;
  for (const [p, q] of [[a.x - b.x, a.x - r.left], [b.x - a.x, r.right - a.x], [a.y - b.y, a.y - r.top], [b.y - a.y, r.bottom - a.y]]) {
    if (!p) { if (q < 0) return false; } else if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p);
  }
  return from <= to;
}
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
function Sample({ kind }) {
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
const edgeTypes = { dot: DotEdge };
// 선을 긋는 동안 파란 점과 선의 시작이 끄는 방향의 점 가장자리를 따라간다
function PullLine({ fromNode, toX, toY }) {
  const k = 1 / useViewport().zoom;
  const { x, y } = fromNode.internals.positionAbsolute;
  const cx = x + fromNode.measured.width / 2, cy = y + fromNode.measured.height / 2;
  const len = Math.hypot(toX - cx, toY - cy) || 1, d = fromNode.data.r * fitScale(1 / k, fromNode.data.room) + 8 * k;
  const px = cx + (toX - cx) * d / len, py = cy + (toY - cy) * d / len;
  return <><path className="react-flow__connection-path" fill="none" d={`M${px} ${py}L${toX} ${toY}`} /><circle className="pull" cx={px} cy={py} r={8 * k} /><path className="pull-plus" d={`M${px - 4 * k} ${py}h${8 * k}M${px} ${py - 4 * k}v${8 * k}`} strokeWidth={2 * k} /></>;
}
// 연관선의 이름과 점의 테두리·제목은 배율과 상관없는 크기를 쓰도록 --k를 지도에 둔다
function Scale({ target, fade, keyFade }) {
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
function Covered() {
  const dom = useViewportStore((s) => s.domNode);
  const zoom = useViewportStore((s) => s.transform[2]);
  useEffect(() => {
    if (!dom) return undefined;
    let frame;
    const check = () => {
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
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function Folded({ balls, namedFrom, mood, onDown, onMove, onOpen }) {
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
const stacked = (nodes) => [...nodes].sort((a, b) => (a.z ?? Infinity) - (b.z ?? Infinity) || 0);

function Slide({ text, value, unit = '', onSlide, onDone, ...range }) {
  const [now, setNow] = useState(value);
  useEffect(() => setNow(value), [value]);
  return (
    <label>{text}<b>{now}{unit}</b><input type="range" {...range} value={now} ref={(el) => { if (el) el.onchange = () => onDone?.(+el.value); }}
      onChange={(e) => { setNow(+e.target.value); onSlide?.(+e.target.value); }} /></label>
  );
}
const RELAID = '다시 배치';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
const nodeTypes = { k: KNode };

function Typing({ text }) {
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
function Attach({ items }) {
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

async function saveAt(item) {
  return { mode: item.mode, id: await api.save(item) };
}

function SelBar({ at, ids, frame, count, children }) {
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

function Zoom({ onAll }) {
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

function Arrows({ spots }) {
  const { x, y, zoom } = useViewport();
  const w = useViewportStore((s) => s.width), h = useViewportStore((s) => s.height);
  return spots.map(({ id, ...p }) => {
    const at = edgeSpot({ x: p.x * zoom + x, y: p.y * zoom + y }, w, h);
    return at && <div key={id} className="newAt" role="img" aria-label="화면 밖의 새 노드" style={{ left: at.x, top: at.y }}><i style={{ rotate: `${at.deg}deg` }}>➜</i></div>;
  });
}

function Mini({ dots }) {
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

const metaLine = (e) => <small className="meta">{date(e.createdAt)}{e.from && ` · 「${e.from}」에서 옮김`}{e.grade === 'unsure' && <b className="unsure-meta"> · 헷갈림</b>}</small>;

// editable이면(지식 창) 문답마다 수정 버튼
// subs: 자손 지식들. 제목 줄을 눌러 펴고 접는다(처음에는 접힘)
// only: '헷갈린 것만'에서 보일 문답 id. 대상이 없는 묶음은 머리도 빼고, 있는 묶음은 펴 둔다
const Timeline = ({ entries, subs = [], only, onGrade, editable, quiz, ...rest }) => {
  const [open, setOpen] = useState(() => new Set());
  const flip = (id) => {
    setOpen((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  };
  const shown = (e) => !only || only.has(e.id);
  const row = (e, i) => {
    const meta = metaLine(e);
    return (
      <li key={e.id} className={i ? 'added' : ''}>
        <Entry e={e} meta={meta} editable={editable}
          body={quiz ? <Hidden text={e.answer} grade={e.grade} onGrade={(result) => onGrade(e.id, result)} /> : <Md className="a" text={e.answer} wiki />} />
      </li>);
  };
  return (
    <ol className="tl" {...rest}>
      {entries.map((e, i) => shown(e) && row(e, i))}
      {subs.map((n) => {
        if (only && !n.entries.some(shown)) return null;
        const on = !!only || open.has(n.id);
        return (<Fragment key={n.id}>
          <li className="subhead"><h2 className="sub"><button aria-expanded={on} disabled={!!only} onClick={() => flip(n.id)}><i aria-hidden="true">{on ? '▾' : '▸'}</i><span>{n.title}</span><small>문답 {n.entries.length}</small></button></h2></li>
          {on && n.entries.map((e, i) => shown(e) && row(e, i))}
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
    <Md className="a" text={text} wiki />
    <div className="grade">
      <button className="btn know" aria-pressed={grade === 'know'} onClick={() => mark('know')}>알았어</button>
      <button className="btn unsure" aria-pressed={grade === 'unsure'} onClick={() => mark('unsure')}>헷갈려</button>
      {fail && <span className="err" role="alert">{ERR_GRADE}</span>}
    </div>
  </>);
}

function EditRich({ e, onDone }) {
  const [view, setView] = useState(null);
  const [status, setStatus] = useState({ text: '' });
  const [, setTick] = useState(0);
  const [ctx] = useState(() => ({
    fields: new Set(),
    tell: (text, err) => setStatus({ text: text === '저장했어요' ? '' : text, err }),
    blank: () => false,
    focus: setView,
    drop: (gone) => setView((now) => (now === gone ? null : now)),
    tick: () => setTick((n) => n + 1),
  }));
  const done = async () => { if ((await Promise.all([...ctx.fields].map((field) => field.flush()))).every(Boolean)) onDone(); };
  return (
    <div className="panel inl">
      <PanelEntry e={e} ctx={ctx} />
      <p className={status.err ? 'status err' : 'status'} role="status">{status.text}</p>
      <div className="foot"><button type="button" className="btn pri" onClick={done}>완료</button></div>
      <Bubble view={view} ctx={ctx} />
    </div>
  );
}

// 문답 하나: 질문 • 날짜 줄과 답(body). .q와 .meta는 li의 바로 아래 자식이다
function Entry({ e, meta, body, editable }) {
  const [editing, setEditing] = useState(false);
  if (editing && editable) return <EditRich e={e} onDone={() => setEditing(false)} />;
  return (<>
    {editable && <span className="tools"><button className="x edit" aria-label="수정" title="수정" onClick={() => setEditing(true)}>{EDIT}</button></span>}
    <span className={e.question ? 'q' : 'q memo'}>{e.question || '메모'}</span> {meta}
    <hr />
    {body}
  </>);
}

// 붙일 지식을 고르는 폼(상위 바꾸기). top이 있으면 지식을 고르지 않는 버튼(run(null))을 더한다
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
function SearchBox({ text, onSearch, onPick, onClose }) {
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

function GroupDialog({ parent, count, rename, taken, onMake, onClose }) {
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

function ImportDialog({ files, skipped, up, onImport, onClose }) {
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

const wikiProps = (go) => {
  const hit = (e) => {
    const el = e.target.closest?.('[data-wl]');
    if (!el || String(window.getSelection())) return;
    e.preventDefault();
    go(el.dataset.wl);
  };
  return { onClick: hit, onKeyDown: (e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target.matches?.('span[data-wl]:not([contenteditable])') && !e.target.isContentEditable) hit(e); } };
};
const titled = (nodes, title) => nodes.find((n) => n.title.trim() === title.trim());

// 채팅의 문답 하나 또는 채팅 전체 삭제 확인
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

// 이름 있는 연결선으로 직접 이어진 지식(만든 순). 줄을 누르면 옆 칸에 더한다. base: 창의 기준 지식
function Related({ id, base, nodes, links, cells, onAdd }) {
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
function Cell({ id, title, big, flash, onBig, onClose, after, children }) {
  const entries = useTimeline(id);
  return (
    <section className={`cell${big ? ' big' : ''}${flash ? ' flash' : ''}`} data-id={id}>
      <div className="ch" title="두 번 눌러 크게" onDoubleClick={onBig}><h2>{title}</h2>
        <button className="x" aria-label="옆 칸 닫기" onClick={onClose} onDoubleClick={(e) => e.stopPropagation()}>{XI}</button></div>
      <div className="cellBody">{children}<Timeline entries={entries} />{after}</div>
    </section>
  );
}

// 노드를 누르면 뜨는 별도 창(index.html?node=<id>)
function NodePage({ id, practicing }) {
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

function keeper(label, io, tell, blank) {
  let saved = io.snap(), queue = Promise.resolve();
  const dirty = () => io.snap().text !== saved.text;
  const fail = () => { tell(ERR_PANEL, true); return false; };
  return {
    dirty,
    reset: (next) => { io.load(next); saved = io.snap(); },
    revert: () => { io.load(saved); tell('수정을 취소했어요'); },
    flush: () => {
      const now = io.snap(), before = saved;
      if (now.text !== before.text && !now.text.trim() && !blank?.()) {
        io.load(before);
        tell(`${label} 칸은 비워 둘 수 없어요. 원래 내용을 남겼어요.`, true);
      } else if (now.text !== before.text) {
        saved = now;
        queue = queue.then(() => io.save(now.text)).then(
          () => { tell('저장했어요'); return true; },
          () => { if (saved === now) saved = before; return fail(); });
        return queue;
      }
      return queue.then(() => !dirty());
    },
    flushNow: () => {
      const now = io.snap();
      if (now.text === saved.text || (!now.text.trim() && !blank?.())) return true;
      if (!io.saveNow(now.text)) return fail();
      saved = now;
      return true;
    },
  };
}

function PlainField({ label, value, className = '', save, saveNow, ctx }) {
  const el = useRef(null), keep = useRef(null), shown = useRef(value);
  const io = useRef(null);
  io.current = { save, saveNow };
  useLayoutEffect(() => {
    const node = el.current;
    node.textContent = shown.current;
    const field = keeper(label, {
      snap: () => ({ text: node.innerText.replace(/\n$/, '') }),
      load: ({ text }) => { node.textContent = text; },
      save: (text) => { shown.current = text; return io.current.save(text); },
      saveNow: (text) => io.current.saveNow(text),
    }, ctx.tell, ctx.blank);
    keep.current = field;
    ctx.fields.add(field);
    return () => { field.flush(); ctx.fields.delete(field); };
  }, []);
  useLayoutEffect(() => {
    if (value === shown.current || document.activeElement === el.current || keep.current.dirty()) return;
    shown.current = value;
    keep.current.reset({ text: value });
  }, [value]);
  return <span ref={el} className={`ed ${className}`} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-label={label} spellCheck={false}
    onFocus={() => ctx.focus(null)} onBlur={() => keep.current.flush()}
    onKeyDown={(e) => {
      if (e.nativeEvent.isComposing || (e.key !== 'Escape' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (e.key === 'Escape') keep.current.revert();
      e.currentTarget.blur();
    }} />;
}

function RichField({ value, save, saveNow, ctx }) {
  const host = useRef(null), keep = useRef(null), editor = useRef(null), shown = useRef(value);
  const io = useRef(null);
  io.current = { save, saveNow };
  const [version, setVersion] = useState(0);
  const [locked, setLocked] = useState(false);
  useLayoutEffect(() => {
    let gone = false;
    const root = host.current.appendChild(document.createElement('div'));
    setLocked(false);
    openEditor(root, shown.current, ctx.tick).then((opened) => {
      if (gone) return opened.destroy();
      editor.current = opened;
      keep.current = keeper('답', {
        snap: opened.snap,
        load: opened.load,
        save: (text) => { shown.current = text; return io.current.save(text); },
        saveNow: (text) => io.current.saveNow(text),
      }, ctx.tell, ctx.blank);
      ctx.fields.add(keep.current);
    }).catch(() => { if (!gone) setLocked(true); });
    return () => {
      gone = true;
      if (editor.current) {
        keep.current.flush();
        ctx.fields.delete(keep.current);
        ctx.drop(editor.current.view);
        editor.current.destroy();
        keep.current = editor.current = null;
      }
      root.remove();
    };
  }, [version]);
  useEffect(() => {
    if (value === shown.current || host.current.contains(document.activeElement) || keep.current?.dirty()) return;
    shown.current = value;
    setVersion((v) => v + 1);
  }, [value]);
  return (<>
    <div className="md a ed" ref={host} hidden={locked}
      onFocus={() => ctx.focus(editor.current?.view || null)}
      onMouseDown={(e) => {
        const view = editor.current?.view;
        if (!view || view.dom.contains(e.target)) return;
        e.preventDefault();
        const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
        const pos = at ? at.pos : view.state.doc.content.size;
        view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
        view.focus();
      }}
      onBlur={(e) => {
        if (!e.relatedTarget?.closest?.('.bubble')) ctx.tick();
        if (!e.currentTarget.contains(e.relatedTarget)) keep.current?.flush();
      }}
      onKeyDownCapture={(e) => {
        if (e.key !== 'Escape' || e.nativeEvent.isComposing || !keep.current) return;
        e.preventDefault(); e.stopPropagation();
        keep.current.revert();
        e.target.blur();
      }} />
    {locked && <><Md className="a" text={value} wiki /><p className="status">편집하면 내용이 달라질 수 있는 답이라 읽기만 돼요.</p></>}
  </>);
}

function PanelEntry({ e, ctx }) {
  const sent = useRef({ question: e.question, answer: e.answer });
  useLayoutEffect(() => { sent.current = { ...sent.current, question: e.question }; }, [e.question]);
  useLayoutEffect(() => { sent.current = { ...sent.current, answer: e.answer }; }, [e.answer]);
  const [body, ask] = splitAsk(e.answer);
  const next = (text) => ({ ...sent.current, answer: joinAsk(text, ask) });
  return (<>
    <RichField value={body} ctx={ctx}
      save={async (text) => {
        const before = sent.current, after = next(text);
        sent.current = after;
        try { await api.editEntry(e.id, after); } catch (err) { sent.current = before; throw err; }
      }}
      saveNow={(text) => {
        const after = next(text), ok = api.saveNow('editEntry', e.id, after);
        if (ok) sent.current = after;
        return ok;
      }} />
  </>);
}

function Bubble({ view, ctx }) {
  const [link, setField] = useState(null);
  const [bad, setBad] = useState('');
  const [inside, setInside] = useState(false);
  const [gone, setGone] = useState(null);
  const box = useRef(null);
  const sel = view?.state.selection;
  const key = sel && !sel.empty ? `${sel.from}:${sel.to}` : null;
  const open = !!key && gone !== key && (link !== null || inside || view.hasFocus());
  useEffect(() => { setField(null); setBad(''); setGone(null); }, [view, key]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const a = view.coordsAtPos(sel.from), b = view.coordsAtPos(sel.to);
    const left = Math.min(a.left, b.left), right = Math.max(a.right, b.right), top = Math.min(a.top, b.top), bottom = Math.max(a.bottom, b.bottom);
    el.style.left = `${Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, (left + right) / 2 - el.offsetWidth / 2))}px`;
    el.style.top = `${top - el.offsetHeight - 8 > 40 ? top - el.offsetHeight - 8 : Math.min(innerHeight - el.offsetHeight - 8, bottom + 8)}px`;
  });
  const hide = () => { setGone(key); setField(null); setInside(false); };
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault(); e.stopPropagation();
      view.focus(); hide();
    };
    const scroll = (e) => { if (!box.current?.contains(e.target)) hide(); };
    window.addEventListener('keydown', esc, true);
    window.addEventListener('scroll', scroll, true);
    return () => { window.removeEventListener('keydown', esc, true); window.removeEventListener('scroll', scroll, true); };
  });
  if (!open) return null;
  const on = activeTools(view), href = linkAt(view);
  const apply = (e) => {
    e.preventDefault();
    const message = link.trim() ? setLink(view, link.trim()) : 'http:// 또는 https:// 주소를 적어 주세요';
    if (message) setBad(message); else hide();
  };
  return (
    <div className="bubble" role="toolbar" aria-label="서식" ref={box} onMouseDown={(e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }}
      onFocus={() => setInside(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setInside(false); setField(null); ctx.tick(); } }}>
      <div>
        {TOOLS.map(([name, text, tip]) => <button type="button" key={name} data-tool={name} aria-label={tip} title={tip} aria-pressed={on.has(name)}
          onClick={() => { const message = runTool(view, name); if (message) ctx.tell(message, true); }}>{text}</button>)}
        <button type="button" aria-label="링크 추가" title="링크 추가" onClick={() => { setBad(''); setField(href); }}>{LINK_ON}</button>
        <button type="button" aria-label="링크 삭제" title="링크 삭제" disabled={!href} onClick={() => { setLink(view, ''); hide(); }}>{LINK_OFF}</button>
      </div>
      {link !== null && <form onSubmit={apply}>
        <input type="text" autoFocus placeholder="https://" aria-label="링크 주소" aria-invalid={!!bad} autoComplete="off" value={link} onChange={(e) => { setField(e.target.value); setBad(''); }} />
        <button className="btn">적용</button>
      </form>}
      {bad && <span className="err" role="alert">{bad}</span>}
    </div>
  );
}

const isDraft = (id) => !!id?.startsWith('new:');
const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ').trim();
function draftValue({ title, answer }) {
  const first = answer.trim().split('\n')[0].replace(/^(#{1,6}|>|[-*+]|\d+\.)\s+/, '').slice(0, 40);
  const name = oneLine(title) || first || '새 노드';
  return { title: name, answer: answer.trim() ? answer : name };
}

const REC_KINDS = Object.fromEntries(LINE_KINDS);
function RecCard({ id, onHint, onChanged, onClose }) {
  const [list, setList] = useState(null);
  const [state, setState] = useState({ text: '' });
  const gone = useRef(false);
  useEffect(() => {
    (async () => {
      try {
        const r = await api.recommend(id);
        if (gone.current) return;
        setList(r);
        setState({ text: r.length ? '' : '추천할 지식이 없어요' });
      } catch { if (!gone.current) setState({ text: '추천하지 못했어요. 잠시 뒤 다시 시도해 주세요.', err: true }); }
    })();
    return () => { gone.current = true; api.cancelRec(); onHint(null); };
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

function NodePanel({ id, map, leave, float, onDock, folded, onFold, onWiki, onWindow, onClose, onChanged, onSaved, onCreate, onCreateNow, onBorn }) {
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
      <div className="ptools">
        {float
          ? <button className="x pbtn" aria-label="패널로 접기" title="패널로 접기" onClick={onDock}>{CHAT_PANEL}</button>
          : <button className="x pbtn" id="pbtn" aria-label={toggle} title={toggle} aria-expanded={!folded} onClick={onFold}>{CHAT_PANEL}</button>}
        {!folded && !draft && !float && <button className="x pbtn" id="pwindow" aria-label="작은 창으로 열기" title="작은 창으로 열기" onClick={onWindow}>{WINDOW}</button>}
        {!folded && <button className="x pbtn" id={float ? undefined : 'pclose'} aria-label={float ? '창 닫기' : '패널 닫기'} title={float ? '창 닫기' : '패널 닫기'} onClick={onClose}>{XI}</button>}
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

function FloatWin({ at, z, onFront, ...panel }) {
  const leave = useRef(null);
  const [size, setSize] = useState(() => ({ w: Math.min(960, innerWidth - 16), h: Math.min(600, innerHeight - 16) }));
  const [pos, setPos] = useState(() => ({ x: clamp(at.x, 8, innerWidth - 8 - size.w), y: clamp(at.y, 8, innerHeight - 8 - size.h) }));
  const grab = (e) => {
    onFront();
    if (e.button !== 0 || !e.target.closest('.ptools') || e.target.closest('button')) return;
    const el = e.currentTarget, from = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    el.setPointerCapture(e.pointerId);
    const move = (m) => setPos({ x: clamp(m.clientX - from.x, 0, innerWidth - 80), y: clamp(m.clientY - from.y, 0, innerHeight - 40) });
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
    <div className="fwin" style={{ left: pos.x, top: pos.y, width: size.w, height: size.h, zIndex: z }} onPointerDown={grab}>
      <NodePanel leave={leave} float {...panel} />
      {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((side) => <div key={side} className={`rz ${side}`} onPointerDown={pull(side)} />)}
    </div>
  );
}

// 지도 왼쪽의 그룹 트리: 하위 그룹 → 그 그룹의 지식 순, 그룹 없는 지식은 맨 아래. 상위가 같은 그룹이면 들여쓴다
// mask: 제목을 가릴 지식(떠올리는 중). onPick이 없으면 누를 수 없다.
function Tree({ nodes, up, colorOf, picked, mask, still, onPick, onOpen, onMenu, onMove, onPeek }) {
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

const RAIL = 68, CHAT_RAIL = 48, MAP_NEED = 360, MAP_MIN = 240, MAP_FLOOR = 96, PANEL_MIN = 280, PANEL_RAIL = 52, CHAT_MIN = 300, PEEK_MIN = 320, TREE_SQUEEZED = 120;
function columns({ avail, mapOpen, peek, panelFolded, folded, wide, treeW, panelW, chatW }) {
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
const NARROW = window.matchMedia('(max-width:760px)'); // app.css의 좁은 창 기준과 같다

function ChatSets({ deps, now, children }) {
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
  const [panelFolded, setPanelFolded] = useState(false);
  useEffect(() => { if (!mapOpen) { finishSim(); stopGlide(); setTuning(false); setChatMin(false); setRun(null); setPicked([]); setLocal(null); setEdgeSel(null); setTreeSel([]); setSheet(null); setTyping(null); setFocused(null); setPanelFolded(false); setWins([]); setReady(false); setAim(null); setRec(null); setRecFor(null); placed.current = false; piled.current = {}; } }, [mapOpen]);
  const showChat = () => flushSync(() => setChatMin(false)); // 숨은 입력란에는 초점이 가지 않아 먼저 펴 그린다
  const [recent, setRecent] = useState([]);
  const [views, setViews] = useState({}); // view → 문답 목록(저장 카드 상태를 지키려고 모두 그려 두고 숨긴다)
  const [view, setView] = useState(null); // null = 빈 새 대화
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [noQ, setNoQ] = useState(false);
  const [voice, setVoice] = useState({ text: '' }); // 음성 입력 안내: {text, err}
  const att = useAttachments();
  const [min, setMin] = useStored('menuMin', false);
  const [sideW, setSideW] = useStored('sideW', 260);
  const [chatW, setChatW] = useStored('chatW', 380);
  const [panelW, setPanelW] = useStored('panelW', 0);
  const [storedModel, setModel] = useStored('model', MODEL_NAMES[0]);
  const [chatFs, setChatFs] = useStored('chatFs', 14);
  const model = MODEL_NAMES.includes(storedModel) ? storedModel : MODEL_NAMES[0];
  const [storedTpl, setTpl] = useStored('template', TEMPLATES[0].id);
  const tpl = TEMPLATES.find((t) => t.id === storedTpl) || TEMPLATES[0];
  const [tplOpen, setTplOpen] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState([]); // 끌기·선택은 React Flow가 바꾸고, 내용은 map에서 맞춘다
  const [menu, setMenu] = useState(null); // 우클릭 메뉴: {x, y, node} 또는 {x, y, link}
  const [renaming, setRenaming] = useState(null);
  const [group, setGroup] = useState(null); // 끌어서 고른 노드의 카테고리 입력: {x, y, ids, text}
  const [del, setDel] = useState(null); // 지우려는 지식
  const [making, setMaking] = useState(null);
  const [importing, setImporting] = useState(null);
  const fitGroup = useRef(null);
  const recenter = useRef(false);
  const placed = useRef(false);
  const piled = useRef({});
  const [moving, setMoving] = useState(null); // 상위를 바꿀 지식: {x, y, node}
  const [drop, setDrop] = useState(null); // 지우려는 문답: {v, id, at}
  const [picked, setPicked] = useState([]); // 선택 줄에 올린 지식(⌘A·영역 선택)
  const [local, setLocal] = useState(null); // 주변만 보기: {id, depth}
  const [naming, setNaming] = useState(null); // 선 이름 입력: {x, y, source, target, name}
  const draftAt = useRef(null);
  const clip = useRef([]); // 복사한 지식 [{id, x, y}]. 내용은 붙여넣을 때 읽는다
  const mouseAt = useRef(null); // 지도 위의 마우스(화면 좌표). 밖이면 null
  const stay = useRef(false); // 직접 만들거나 붙여넣은 뒤에는 화면을 옮기지 않는다
  const selectNext = useRef(null); // 다음에 지도를 읽으면 선택할 지식
  const [choice, setChoice] = useState(null);
  const [dropping, setDropping] = useState(false); // 선택 삭제 확인창
  const sim = useRef(null);
  const [repel, setRepel] = useStored('repel', 100);
  const [linkDist, setLinkDist] = useStored('linkDistance', 180);
  const [titleZoom, setTitleZoom] = useStored('titleZoom', 70);
  const [keyZoom, setKeyZoom] = useStored('groupZoom', (() => { const old = Number(localStorage.getItem('keyZoom')); return old && old !== 10 ? old : 8; })());
  const [normalZoom, setNormalZoom] = useStored('normalZoom', 30);
  const [tuning, setTuning] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [show, setShow] = useState(UNFILTERED);
  const [typing, setTyping] = useState(null);
  const [focused, setFocused] = useState(null);
  const [flowMotion, setFlowMotion] = useStored('flowMotion', null);
  const [sparks, setSparks] = useState([]);
  const spark = (place) => { if (place && place.mode !== 'append') setSparks((now) => [...now, place.id]); };
  const closeTyping = useCallback(() => setTyping(null), []);
  useEffect(() => {
    if (!tuning) return undefined;
    const away = (e) => { if (!e.target.closest('#layoutPanel,#layoutBtn')) setTuning(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [tuning]);
  const tuned = useRef([]);
  const tween = useRef(null);
  const [gliding, setGliding] = useState(false);
  const ballDrag = useRef(null);
  const scattering = useRef(false);
  const [toast, setToast] = useState(null);
  const say = (text, err) => setToast({ text, err, at: Date.now() });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.err ? 8000 : 4000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const show = async () => {
      const r = await api.vaultNotices();
      const lines = [...(r.applied.length ? [`파일에서 바뀐 내용을 반영했어요: ${r.applied.join(', ')}`] : []),
        ...r.rejected.map((x) => `「${x.file}」는 ${x.why} 반영하지 않았어요. 앱의 내용은 그대로예요`)];
      if (lines.length) say(lines.join('\n'), r.rejected.length > 0);
    };
    show();
    return api.onVault(show);
  }, []);
  const dropAt = useRef({ x: 0, y: 0 }); // 선을 놓은 곳
  const [panel, setPanel] = useState(null);
  const leave = useRef(null);
  const [wins, setWins] = useState([]);
  const zTop = useRef(6);
  const raise = (id) => { const z = ++zTop.current; setWins((w) => w.map((x) => (x.id === id ? { ...x, z } : x))); };
  const floatNode = (id) => {
    if (wins.some((x) => x.id === id)) return raise(id);
    const r = mapRef.current.getBoundingClientRect(), n = wins.length % 6, z = ++zTop.current;
    setWins([...wins, { id, z, at: { x: r.left + 40 + n * 28, y: r.top + 50 + n * 28 } }]);
  };
  const closeWin = (id) => setWins((w) => w.filter((x) => x.id !== id));
  const showPanel = async (id) => { if (leave.current && !(await leave.current(true))) return false; setPanel(id); setPanelFolded(false); return true; };
  const foldPanel = async () => { if (!panelFolded && leave.current && !(await leave.current())) return; setPanelFolded(!panelFolded); };
  const closeMap = async () => { if (!leave.current || await leave.current()) setMapOpen(false); };
  useEffect(() => { if (live) { showPanel(null); setWins([]); } }, [live]);
  useEffect(() => api.onShowPanel((id) => { setPicked([]); select(id); showPanel(id); }), []);
  const [ready, setReady] = useState(false);
  const [aim, setAim] = useState(null);
  const closeNaming = useCallback(() => setNaming(null), []);
  const [box, setBox] = useState(null); // 오른쪽 끌기로 고르는 영역(화면 좌표)
  const boxFrom = useRef(null);
  const [boxEndAt, setBoxEndAt] = useState(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeGroup = useCallback(() => setGroup(null), []);
  const closeMoving = useCallback(() => setMoving(null), []);
  const [find, setFind] = useState(''); // 지도 검색어
  const [searching, setSearching] = useState(false); // 검색 상자가 열려 있는가
  const [treeSel, setTreeSel] = useState([]); // 트리에서 고른 항목들: 'n:지식 id' | 'g:그룹 이름'
  const treeAnchor = useRef(null);
  const [treeW, setTreeW] = useStored('treeW', 200);
  const [treeMin, setTreeMin] = useStored('treeMin', false);
  const treeRef = useRef(null);
  const [narrow, setNarrow] = useState(NARROW.matches); // 좁은 창에는 트리 대신 지도 위에 검색 버튼
  useEffect(() => { const on = () => setNarrow(NARROW.matches); NARROW.addEventListener('change', on); return () => NARROW.removeEventListener('change', on); }, []);
  const treeCol = treeMin ? 76 : treeW;
  const [winW, setWinW] = useState(window.innerWidth);
  useEffect(() => { const on = () => flushSync(() => setWinW(window.innerWidth)); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  const [edgeSel, setEdgeSel] = useState(null);
  const [hint, setHint] = useState(null);
  const [rec, setRec] = useState(null);
  const [recFor, setRecFor] = useState(null);
  const recSeq = useRef(0);
  const [autoRec, setAutoRec] = useStored('autoRec', true);
  const startRec = (id) => setRec({ id, n: ++recSeq.current });
  useEffect(() => {
    const has = (id) => map?.nodes.some((n) => n.id === id);
    if (rec && !has(rec.id)) setRec(null);
    if (recFor && !has(recFor)) setRecFor(null);
  }, [map]);
  // 선이 아닌 곳을 누르면 선 고르기를 푼다(다른 곳의 Delete가 선을 지우지 않게)
  useEffect(() => {
    if (!edgeSel) return undefined;
    const away = (e) => { if (!e.target.closest?.('.react-flow__edge, .cut, #selBar')) setEdgeSel(null); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [edgeSel]);
  useEffect(() => {
    if (live) return undefined;
    const on = (e) => mapRef.current?.toggleAttribute('data-alt', e.altKey);
    const off = () => mapRef.current?.removeAttribute('data-alt');
    const types = ['keydown', 'keyup', 'pointermove'];
    types.forEach((t) => window.addEventListener(t, on, true));
    window.addEventListener('blur', off);
    return () => { types.forEach((t) => window.removeEventListener(t, on, true)); window.removeEventListener('blur', off); off(); };
  }, [live]);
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
  const adj = useMemo(() => neighbours(map ? [...map.edges, ...map.links] : []), [map]);
  const algo = useMemo(() => {
    const gone = new Set((map?.algoCuts || []).map(({ a, b }) => `${a} ${b}`));
    const pairs = algoPairs(map?.nodes || []).filter(({ source, target }) => !gone.has([source, target].sort().join(' ')));
    return { pairs, reach: neighbours([...(map?.links || []), ...pairs]) };
  }, [map]);
  const strands = useMemo(() => lineKinds(map?.links || []), [map]);
  const direct = useMemo(() => neighbours(map?.links || []), [map]);
  const stream = useMemo(() => {
    const ones = strands.filter((l) => l.draw === 'flow' && !l.two);
    return { adj: neighbours(ones), size: ones.length };
  }, [strands]);
  const circle = (id) => new Set([id, ...(algo.reach.get(id) || [])]);
  const [hubHover, setHubHover] = useState(null);
  const pending = useConnectionStore((s) => s.connectionClickStartHandle?.nodeId);
  const source = useConnectionStore((s) => (s.connection.inProgress ? s.connection.fromNode.id : null));
  const dest = useConnectionStore((s) => (s.connection.inProgress && s.connection.isValid ? s.connection.toNode?.id : null));
  const endClick = useOptionsStore((s) => s.updateConnectionClickStart);
  const fresh = typing || (naming?.fresh ? naming : null);
  const ends = [source || pending || fresh?.source, source ? dest : fresh?.target].filter(Boolean);
  const linking = ends.length > 0;
  const up = useMemo(() => new Map((map?.groups || []).map((g) => [g.name, g.parent])), [map]);
  const byId = useMemo(() => new Map((map?.nodes || []).map((n) => [n.id, n])), [map]);
  const around = local && within(algo.reach, local.id, local.depth);
  useEffect(() => { if (pending && (!mapOpen || (map && !byId.has(pending)))) endClick(null); }, [pending, mapOpen, map]);
  const shows = (id) => !around || around.has(id);
  const treeKeys = treeSel.filter((k) => (k[0] === 'g' ? up : byId).has(k.slice(2)));
  const idsOf = (keys) => [...new Set(keys.flatMap((k) => (k[0] === 'g' ? membersOf(map.nodes, up, k.slice(2)) : [k.slice(2)])))];
  const treeHits = idsOf(treeKeys);
  const found = treeHits.length ? treeHits : hits; // 강조할 지식. null = 강조 없음
  const [painted, setPainted] = useStored('groupColors', {});
  const colors = paint(painted, [...up.keys()]);
  useEffect(() => { if (colors !== painted) setPainted(colors); }, [colors]);
  const colorOf = (name) => GROUP_COLORS[colors[`g:${name}`]] || NO_GROUP;
  const fillOf = (id) => { const label = byId.get(id)?.label; return label ? pale(colorOf(label)) : NO_GROUP; };
  const pos = useMemo(() => (map ? layout(map.nodes) : {}), [map]);
  const spot = new Map(nodes.map((n) => [n.id, n.position])); // 끄는 동안에도 선의 변이 따라 바뀌게 화면 위치를 본다
  const at = (id) => spot.get(id) || pos[id];
  const countOf = (id) => (adj.get(id)?.size || 0) + Math.max(0, (byId.get(id)?.turns || 0) - 1);
  const linksOf = (id) => direct.get(id)?.size || 0;
  const radiusOf = (id) => dotRadius(linksOf(id)) + (byId.get(id)?.concept ? 6 : 0);
  const counts = (map?.nodes || []).map((n) => countOf(n.id)).sort((a, b) => b - a);
  const keyFrom = Math.max(1, counts[Math.ceil(counts.length / 10) - 1] || 0);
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
  const [treeHover, setTreeHover] = useState(null);
  const looked = map && up.has(treeHover) ? new Set(membersOf(map.nodes, up, treeHover)) : null;
  const aimed = aim && nodes.some((n) => n.id === aim && n.selected) ? aim : null;
  const sought = [...(treeHits.length ? treeKeys.filter((k) => k[0] === 'n').map((k) => k.slice(2)) : hits || []), aimed];
  const forced = new Set([...sought.flatMap((id) => chain(up, byId.get(id)?.label)), ...treeKeys.filter((k) => k[0] === 'g').flatMap((k) => chain(up, k.slice(2)))]);
  const farZoom = useViewportStore((s) => (s.transform[2] * 100 < normalZoom - 0.001 ? Math.round(s.transform[2] * 100) / 100 : 0));
  const low = farZoom > 0;
  const shut = (name) => low && !forced.has(name) && name;
  const tucked = new Set((map?.nodes || []).filter((n) => shut(n.label)).map((n) => n.id));
  const mini = new Set(low ? nodes.filter((n) => !n.selected && n.id !== focused && !sought.includes(n.id) && !byId.get(n.id)?.label && linksOf(n.id) < 10).map((n) => n.id) : []);
  const chosenNodes = nodes.filter((n) => n.selected);
  const hubOver = hubHover && !(live || linking) && up.get(hubHover) && !shut(hubHover) ? hubHover : null;
  const hubSet = hubOver ? new Set(membersOf(map.nodes, up, hubOver)) : null;
  useEffect(() => { if (hubHover && !hubOver) setHubHover(null); }, [hubHover, hubOver]);
  const spotlit = live || linking || hubSet ? null : (chosenNodes.length === 1 && !found ? chosenNodes[0].id : null);
  const chained = spotlit ? within(stream.adj, spotlit, stream.size) : null;
  const near = hubSet ? new Set([...hubSet].flatMap((id) => [...circle(id)])) : spotlit ? new Set([...circle(spotlit), ...chained]) : null;
  const isLit = (id) => id === spotlit || !!hubSet?.has(id) || !!chained?.has(id);
  const onMap = (e) => shows(e.source) && shows(e.target) && !hidden(e.source) && !hidden(e.target);
  const wires = strands.filter(onMap).map((l) => ({ ...l, link: true }));
  const algoSeen = algo.pairs.filter((e) => onMap(e) && !direct.get(e.source)?.has(e.target)).map((e) => ({ ...e, link: 'algo', draw: 'rel' }));
  const filtered = show.concept || show.kinds.length > 0;
  const fits = (w) => !w.under && (!show.kinds.length || show.kinds.includes(w.draw)) && (!show.concept || !!(byId.get(w.source)?.concept && byId.get(w.target)?.concept));
  const off = (list) => filtered && !list.some(fits);
  const lined = new Set([...wires, ...algoSeen].filter(fits).flatMap((w) => [w.source, w.target]));
  const dimNode = (id) => filtered && !(show.concept ? byId.get(id)?.concept : lined.has(id));
  const marked = useMemo(() => {
    const rooms = roomsOf(nodes.filter((n) => shows(n.id) && !tucked.has(n.id) && !mini.has(n.id)).map((n) => ({ id: n.id, r: radiusOf(n.id), ...n.position })));
    const viewing = new Set([panel, ...wins.map((w) => w.id)]);
    return nodes.map((n) => {
      const hid = hidden(n.id), open = live && !hid && run.ids.includes(n.id);
      const tsel = treeHits.includes(n.id);
      const shade = linking ? (ends.includes(n.id) ? 'front end' : 'aside') : looked ? !looked.has(n.id) && 'miss' : near ? (near.has(n.id) ? 'front' : 'far') : found && (!found.includes(n.id) ? 'miss' : !tsel && 'hit');
      return { ...n, ...(shade === 'front' && { zIndex: n.zIndex + nodes.length * (n.id === spotlit ? 2 : 1) }), hidden: !shows(n.id), className: [n.data.weak && !hid && 'weak', shade, tsel && 'tsel', viewing.has(n.id) && 'viewed', tucked.has(n.id) && 'tucked', mini.has(n.id) && 'mini', dimNode(n.id) && 'dim', sparks.includes(n.id) && 'born', (countOf(n.id) >= keyFrom || linksOf(n.id) >= 10) && 'key'].filter(Boolean).join(' '),
        data: { ...n.data, live, hid, open, r: radiusOf(n.id), room: rooms.get(n.id), color: fillOf(n.id), grade: run?.grade[n.id], onGrade: gradeNode } };
    });
  }, [nodes, hits, run, adj, byId, treeSel, local, low, focused, aim, painted, treeHover, hubOver, ends.join(), show, sparks, panel, wins]);

  const freed = min ? sideW + 1 - 68 : 0; // 메뉴를 접어 생긴 폭은 채팅이 가져간다
  const titleOf = (id) => map.nodes.find((n) => n.id === id)?.title;
  const load = async () => { setMap(await api.listMap()); };
  const loadRecent = async () => { setRecent(await api.listChats()); };
  useEffect(() => { load(); loadRecent(); }, []);
  useEffect(() => {
    if (!mapOpen || !map?.unscattered || scattering.current) return;
    scattering.current = true;
    api.scatter(scatterSpots(map.nodes, pos, radiusOf))
      .then(async (done) => { if (!done) return; await load(); say('지식 위치를 흩뜨렸어요 · ⌘Z로 되돌리기'); })
      .catch(() => say('지식 위치를 흩뜨리지 못했어요. 위치는 그대로예요', true));
  }, [mapOpen, map]);

  // 고른 지식(하나 또는 여럿)이 있으면 그 가운데로, 없으면 트리 전체를 가운데로. fit이면 모두 보이게 줄인다
  const place = (fit) => {
    const el = mapRef.current;
    if (!el || !map?.nodes.length) return;
    const wanted = [].concat(focus.current ?? []).filter((id) => pos[id]);
    focus.current = null;
    const b = bounds(wanted.length ? wanted : Object.keys(pos), pos, FRAME);
    const z = fit === true ? Math.max(0.4, Math.min(1, (el.clientWidth - 40) / (b.r - b.l), (el.clientHeight - 130) / (b.b - b.t)))
      : rf.getZoom();
    rf.setViewport({ x: el.clientWidth / 2 - (b.l + b.r) / 2 * z, y: el.clientHeight / 2 - (b.t + b.b) / 2 * z, zoom: z });
  };
  const overview = () => center(bounds(Object.keys(pos).filter(shows), pos, FRAME), MIN_ZOOM);
  const land = () => {
    if (!mapRef.current || !map?.nodes.length) { placed.current = false; return; }
    if (focus.current) place(); else center(bounds(Object.keys(pos).filter(shows), pos, FRAME), 0.45);
    placed.current = true;
  };
  useEffect(() => {
    setLocal(null);
    if (!map?.nodes.length) placed.current = false;
    else if (!recenter.current && !stay.current && (focus.current || !placed.current)) land();
    stay.current = false;
  }, [map?.nodes.map((n) => n.id).join()]);
  useEffect(() => {
    if (!map) return;
    const made = selectNext.current;
    selectNext.current = null;
    setNodes((old) => stacked(map.nodes).map((n, z) => {
      const was = old.find((o) => o.id === n.id);
      // zIndex 1부터: 0이면 다른 그룹의 테두리·이름이 점 위에 깔려 끌기를 가로챈다
      return { ...was, id: n.id, type: 'k', position: tween.current?.now.get(n.id) || pos[n.id], zIndex: z + 1, data: { title: n.title, summary: n.summary, weak: n.weak, concept: n.concept }, ...(made && { selected: made.includes(n.id) }) };
    }));
    if (recenter.current) { recenter.current = false; place(); }
  }, [map]);
  useEffect(() => {
    if (!ready || !fitGroup.current) return;
    const name = fitGroup.current, rect = frame(map.nodes, up, pos, name);
    if (!rect) return;
    fitGroup.current = null;
    zoomInto(rect);
  }, [map, ready]);
  useEffect(() => {
    if (!mapOpen || !sparks.length) return undefined;
    const t = setTimeout(() => setSparks([]), 6000);
    return () => clearTimeout(t);
  }, [mapOpen, sparks]);
  const select = (...ids) => setNodes((old) => old.map((n) => ({ ...n, selected: ids.includes(n.id) })));
  // 선택 줄에 올릴 지식을 고른다(빈 목록이면 해제)
  const choose = (ids) => {
    setPicked(ids); select(...ids); setTreeSel([]); setAim(null); setEdgeSel(null);
    if (ids.length) setRun((r) => (r?.ended ? null : r));
  };
  // 연습 중 채팅 삭제 등으로 사라진 지식은 연습에서 뺀다
  useEffect(() => {
    if (!map) return;
    const has = (id) => map.nodes.some((n) => n.id === id);
    setRun((r) => (!r || (has(r.root) && r.ids.every(has)) ? r : has(r.root) ? { ...r, ids: r.ids.filter(has) } : null));
  }, [map]);
  const begin = (root, ids) => {
    select(); setFind(''); setSearching(false); setPicked([]); setLocal(null); setTreeSel([]);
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
    if (busy || att.adding) return;
    if (!text) { setNoQ(true); return; }
    if (blocked) return;
    const sending = att.list;
    att.setList([]); att.setNote(null); att.setPop(null);
    setQ(''); setBusy(true);
    const v = view ?? `new:${++seq.current}`;
    const used = model;
    const [me, wait] = add({ t: 'me', text, files: sending }, { t: 'wait' });
    setView(v);
    stick.current = true;
    push(v, [me, wait]);
    const off = api.onAskText((reqId, part) => { if (reqId === wait.id) swap(v, wait.id, [{ ...wait, model: used, text: part }]); });
    try {
      const r = await api.ask(text, used, chatIds.current[v] || null, wait.id, tpl.id, sending.map((a) => a.file));
      chatIds.current[v] = r.chatId;
      patch(v, me.id, { files: sending.map((a) => ({ ...a, url: r.files.find((f) => f.file === a.file)?.url })) }); // 저장한 자리의 주소
      // 저장까지 끝낸 뒤 답을 확정해 카드 버튼으로 두 번 저장되지 않게 한다. 실패하면 카드로 다시 저장할 수 있다
      const to = { mode: 'new', title: r.title || text.replace(/\s+/g, ' ').trim().slice(0, 20), children: [] };
      const place = await saveAt({ ...to, question: text, answer: r.answer, situation: r.situation }).catch(() => false);
      const kept = !!place;
      if (kept) { spark(place); await load(); if (autoRec && mapOpen && place.mode !== 'append') startRec(place.id); }
      swap(v, wait.id, add(...r.relatedIds.map((id) => ({ t: 'old', node: id })), { t: 'ai', model: used, text: r.answer, q: text, at: r.at, tokens: r.tokens, r, saved: kept, fail: !kept }));
      loadRecent();
    } catch {
      swap(v, wait.id, add({ t: 'err' }));
      patch(v, me.id, { files: [] }); att.setList((l) => [...sending, ...l]); // 첨부는 입력창으로 돌려 다시 보낼 수 있게
    }
    off();
    setBusy(false);
  }

  async function openChat(id) {
    setChatMin(false);
    const open = Object.keys(views).find((v) => chatIds.current[v] === id);
    if (open) { setView(open); return; }
    const turns = await api.readChat(id);
    chatIds.current[id] = id;
    const items = turns.flatMap((t) => add({ t: 'me', text: t.question, files: t.files }, { t: 'ai', model: t.model, text: t.answer, q: t.question, saved: t.saved, at: t.at, tokens: t.tokens,
      r: { answer: t.answer, situation: t.situation || '' } }));
    setViews((s) => (s[id] ? s : { ...s, [id]: items }));
    setView(id);
  }

  function openNode(id) {
    if (hidden(id)) return; // 가린 지식은 창을 열지 않는다
    setPicked([]); select(id);
    api.openNode(id, live);
  }
  function openPanel(id) {
    if (live) return openNode(id);
    if (panel === id) return;
    setPicked([]); select(id); floatNode(id);
  }
  const goWikiFloat = (title) => {
    const to = titled(map.nodes, title);
    if (to) floatNode(to.id); else say(NO_WIKI, true);
  };
  const dock = async (id) => { if (await showPanel(id)) { closeWin(id); select(id); } };
  const goWiki = async (title) => {
    const to = titled(map.nodes, title);
    if (!to) return say(NO_WIKI, true);
    if (await showPanel(to.id)) select(to.id);
  };
  // 가린 지식의 첫 클릭은 제목만 펼친다
  const clickNode = (id, e) => {
    if (pending) endClick(null);
    if (hidden(id)) setRun((r) => ({ ...r, shown: [...r.shown, id] }));
    else if (!e.detail) openPanel(id); // 키보드(Enter)는 연다
    else { window.getSelection().removeAllRanges(); setPicked([]); } // 마우스 클릭은 선택만(React Flow가 한다)
  };


  const askChoice = (props) => new Promise((done) => setChoice({ ...props, done: (x) => { setChoice(null); done(x); } }));
  async function makeGroup(parent, name) {
    setMaking(null);
    if (!name) return;
    if (up.has(name)) return say('같은 이름의 그룹이 있어요', true);
    try { await api.batch([['addGroup', name, parent]], `「${name}」 그룹 만들기`); }
    catch { return say('그룹을 만들지 못했어요. 지도를 확인해 주세요.', true); }
    await load();
    say(`「${name}」 그룹을 만들었어요. 노드를 끌어다 놓아요`);
  }
  const sameGroup = (ids) => { const label = byId.get(ids[0])?.label; return label && ids.every((id) => byId.get(id)?.label === label) ? label : ''; };
  async function assignGroup(ids, name) {
    setMaking(null);
    if (!name) return;
    choose([]);
    try { await api.batch([['addGroup', name, sameGroup(ids)], ['label', ids, name]], `「${name}」 그룹 지정`); }
    catch { return say('그룹으로 지정하지 못했어요. 지도를 확인해 주세요.', true); }
    await load();
    say(`${ids.length}개를 「${name}」 그룹으로 지정했어요`);
  }
  async function leaveGroup(ids) {
    const own = ids.filter((id) => byId.get(id)?.label);
    choose([]);
    try { await api.batch([['label', own, '']], `${own.length}개 그룹에서 빼기`); }
    catch { return say('그룹에서 빼지 못했어요. 지도를 확인해 주세요.', true); }
    await load();
    say(`${own.length}개를 그룹에서 뺐어요`);
  }
  async function renameGroup(from, name) {
    setRenaming(null);
    if (!name || name === from) return;
    if (up.has(name)) return say('같은 이름의 그룹이 있어요', true);
    try { await api.batch([['renameGroup', from, name]], `「${from}」 그룹 이름 수정`); }
    catch { return say('그룹 이름을 바꾸지 못했어요. 지도를 확인해 주세요.', true); }
    setPainted((p) => { const { [`g:${from}`]: c, ...rest } = p; return c === undefined ? rest : { ...rest, [`g:${name}`]: c }; });
    setTreeSel([]);
    await load();
    say(`「${from}」 그룹을 「${name}」으로 바꿨어요`);
  }
  async function dropGroup(name) {
    const ids = membersOf(map.nodes, up, name);
    const how = await askChoice({
      title: `「${name}」 그룹을 삭제할까요?`,
      options: [['nodes', `노드까지 삭제 (${ids.length}개)`, 'danger', '하위 그룹을 포함한 안의 노드와 연결선을 지워요. 채팅은 남아요'],
        ['group', '그룹만 삭제', '', '노드는 남기고 한 단계 위로 옮겨요']],
    });
    if (!how) return;
    try {
      if (how === 'nodes') return await removeNodes(ids, `「${name}」 그룹과 노드 ${ids.length}개를 지웠어요 · ⌘Z로 되돌리기`, groupsUnder(up, name), true);
      await api.ungroup(name);
    } catch { return say('그룹을 삭제하지 못했어요. 지도를 확인해 주세요.'); }
    setTreeSel([]);
    await load();
    say(`「${name}」 그룹을 삭제했어요`);
  }
  // 선 지우기(확인 없이)
  async function cut(lines) {
    setEdgeSel(null);
    try {
      await api.batch(
        lines.flatMap((e) => e.data.ties).map(({ link, source, target }) => [link === 'algo' ? 'cutAlgo' : 'unlink', source, target]),
        lines.length > 1 ? `선 ${lines.length}개 삭제` : '선 삭제');
      say(`${lines.length > 1 ? `선 ${lines.length}개를` : '선을'} 지웠어요 · ⌘Z로 되돌리기`);
    } catch { say('선을 지우지 못했어요. 지도를 확인해 주세요.'); }
    await load();
  }
  async function flip(line) {
    const { ties } = line.data;
    try {
      await api.batch([
        ...ties.map(({ source, target }) => ['unlink', source, target]),
        ...ties.flatMap(({ source, target, name, kind }) => [['link', { source: target, target: source, sourceHandle: 'r', targetHandle: 'l', kind }], ['nameLink', target, source, name]]),
      ], '선 방향 반전');
      setEdgeSel({ ids: [line.id, `link:${line.target}>${line.source}`] });
      say('선 방향을 뒤집었어요 · ⌘Z로 되돌리기');
    } catch (e) { say(e.message.includes('순환') ? LOOP_ERR : '선 방향을 뒤집지 못했어요. 지도를 확인해 주세요.', true); }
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
    stay.current = true; selectNext.current = ids; setPicked([]); setTreeSel([]); setLocal(null);
    await load();
    say(text);
  };
  const newNote = async (client) => {
    if (live || !map) return;
    const r = mapRef.current.getBoundingClientRect(), crowded = (p) => map.nodes.some((o) => Math.hypot(pos[o.id].x - p.x, pos[o.id].y - p.y) < D + 16);
    let spot = rf.screenToFlowPosition(client || { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    for (let i = 0; i < 50 && crowded(spot); i++) spot = rf.screenToFlowPosition({ x: r.left + 60 + Math.random() * Math.max(0, r.width - 120), y: r.top + 60 + Math.random() * Math.max(0, r.height - 120) });
    if (await showPanel(`new:${++seq.current}`)) { draftAt.current = spot; choose([]); }
  };
  const addNote = async (value) => {
    const id = await api.addNode({ ...value, ...draftAt.current, memo: true });
    stay.current = true;
    spark({ mode: 'new', id });
    await load();
    say('노드가 생성되었어요');
    return id;
  };
  // 복사 대상: 지도에서 선택한 지식, 없으면 트리에서 고른 지식
  const selection = () => {
    const ids = nodes.filter((n) => n.selected).map((n) => n.id);
    return ids.length ? ids : idsOf(treeKeys.filter((k) => k[0] === 'n'));
  };
  const copyNodes = (ids) => { clip.current = ids.map((id) => ({ id, ...at(id) })); say(`${ids.length}개를 복사했어요. ⌘/Ctrl+V로 붙여넣기`); };
  const pasteNodes = async () => {
    const items = clip.current.filter((c) => byId.has(c.id));
    if (!items.length) return say('복사한 노드가 지워졌어요');
    try { await showMade(await api.copyNodes(landing(items, mouseAt.current)), `${items.length}개를 붙여넣었어요`); }
    catch { say('붙여넣지 못했어요. 지도를 확인해 주세요.'); }
  };
  const showLocal = (id, depth) => {
    choose([]); setFind(''); setRun((r) => (r?.ended ? null : r)); setLocal({ id, depth });
    focus.current = [...within(algo.reach, id, depth)]; place(true);
  };
  const exitLocal = () => { setLocal(null); place(true); };
  // 지도 단축키. 창·상자가 떠 있으면 그쪽이 먼저라 캡처 단계에서 확인한다
  useEffect(() => {
    if (!mapOpen) return undefined;
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === 'KeyN') {
        e.preventDefault();
        if (!e.repeat && !document.querySelector('dialog[open], .pop, .attPop, .sets.open')) newNote();
        return;
      }
      if (document.querySelector('dialog[open], .pop, .attPop, .sets.open') || e.target.closest?.('[contenteditable], .bubble')) return;
      if (e.key === 'Escape' && wins.length && !pending && !sheet) { e.preventDefault(); e.stopPropagation(); closeWin(wins.reduce((top, w) => (w.z > top.z ? w : top)).id); return; }
      if (e.key === 'Escape' && pending) { e.preventDefault(); e.stopPropagation(); endClick(null); return; }
      if (e.key === 'Escape' && sheet) { e.preventDefault(); e.stopPropagation(); setSheet(null); return; }
      if (e.key === 'Escape') { setTuning(false); setLocal(null); setEdgeSel(null); setTreeSel([]); setPicked([]); select(); if (local) place(true); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && cutting.length && !e.target.closest?.('input, textarea, select, [contenteditable]')) { e.preventDefault(); cut(cutting); return; }
      if (!(e.metaKey || e.ctrlKey) || e.target.closest?.('input:not([type=range]), textarea, select, [contenteditable]')) return;
      if (e.code === 'KeyA') {
        e.preventDefault();
        setBoxEndAt(null);
        if (!live && map) choose(map.nodes.map((n) => n.id).filter((id) => shows(id)));
        return;
      }
      if (e.shiftKey || e.altKey || e.repeat || live || !map) return;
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
    if (r.label === RELAID) {
      const was = tuned.current.pop();
      if (was && !r.failed) { setRepel(was.repel); setLinkDist(was.linkDist); }
    }
    if (r.failed) return say(`그 뒤에 더한 문답·점검이 있어 되돌릴 수 없어요: ${r.label}`);
    const next = await api.listMap();
    const turns = (await Promise.all(Object.keys(views).map((v) => chatIds.current[v]).filter(Boolean).map((id) => api.readChat(id)))).flat();
    const saved = new Map(turns.map((t) => [JSON.stringify([t.question, t.answer]), t.saved]));
    setViews((s) => Object.fromEntries(Object.entries(s).map(([v, items]) => [v, items.map((x) => {
      const k = x.t === 'ai' && JSON.stringify([x.q, x.text]);
      return saved.has(k) ? { ...x, saved: saved.get(k) } : x;
    })])));
    stay.current = next.nodes.map((n) => n.id).join() !== map?.nodes.map((n) => n.id).join();
    stopGlide(); setEdgeSel(null); choose([]); setMap(next); loadRecent();
    say(`되돌렸어요: ${r.label}`);
  };
  useEffect(() => api.onUndone(undone));

  // 지식 창에서 나누기·덧대기를 하면 지도를 다시 읽고 고른 상태를 비운다
  useEffect(() => api.onMapChanged((keep) => { if (!keep) select(); load(); }), []);

  // 결과가 없으면 false(상자를 열어 둔다). 빈 검색어는 강조를 지운다.
  async function runSearch(text) {
    const ids = await api.search(text);
    if (text.trim() && !ids.length) return false;
    setSearching(false); setLocal(null); setTreeSel([]);
    setFind(text);
    if (ids.length) focusNode(ids[0], ids);
    return true;
  }

  function pickFound(id, text) {
    setSearching(false); setLocal(null); setTreeSel([]);
    setFind(text);
    focusNode(id, null, (i) => { if (!hidden(i)) { setPicked([]); select(i); showPanel(i); } });
  }

  function focusNode(id, shown = hits, open = openNode) {
    if (shown && !shown.includes(id)) setFind(''); // 가려는 지식이 흐리게 남지 않게
    focus.current = id; setLocal(null); setTreeSel([]); setAim(id);
    open(id);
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

  async function removeNodes(ids, message, dissolve, whole) {
    const turns = await api.removeMany(ids, dissolve, whole);
    const saved = new Map(turns.map((t) => [JSON.stringify([t.question, t.answer]), t.saved]));
    setViews((s) => Object.fromEntries(Object.entries(s).map(([v, items]) => [v, items.map((x) => {
      const k = x.t === 'ai' && JSON.stringify([x.q, x.text]);
      return saved.has(k) ? { ...x, saved: saved.get(k), open: false } : x;
    })])));
    choose([]); setDropping(false);
    say(message);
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
  const spread = (s, keys) => new Map([...keys].flatMap((k) => {
    const ids = s.members.get(k), to = s.now.get(k), from = s.start.get(k);
    if (!ids) return [[k, to]];
    return ids.map((id) => { const p = s.start.get(id); return [id, { x: p.x + to.x - from.x, y: p.y + to.y - from.y }]; });
  }));
  const positions = (s, keys) => {
    const next = spread(s, keys);
    setNodes((old) => old.map((n) => (next.has(n.id) ? { ...n, position: next.get(n.id) } : n)));
  };
  const finishSim = () => {
    const s = sim.current;
    if (!s) return null;
    cancelAnimationFrame(s.raf);
    sim.current = null;
    const back = [...s.moved].filter((id) => s.pushers.every((held) => overlap(s.now.get(held), s.size.get(held), s.start.get(id), s.size.get(id)).depth + PUSH_GAP <= 1));
    back.forEach((id) => s.now.set(id, s.start.get(id)));
    const keys = [...s.held, ...s.moved];
    const shifted = spread(s, keys);
    positions(s, keys);
    const end = new Map([...s.now, ...shifted]);
    const carried = [...s.held].flatMap((k) => s.members.get(k) || [k]);
    const moved = [...carried, ...[...shifted.keys()].filter((id) => apart(end.get(id), s.start.get(id)) > 0.5)];
    const keep = settle(s.nodes, Object.fromEntries(end), new Map(moved.map((id) => [id, end.get(id)])));
    savePlaces([...keep].map(([id, p]) => ({ id, x: p.x, y: p.y })), s.label).catch(async () => { await load(); say('옮기지 못했어요. 지도를 확인해 주세요.'); });
    return end;
  };
  const stepSim = () => {
    const s = sim.current;
    if (!s) return;
    const force = new Map();
    for (const a of [...s.pushers, ...s.moved]) for (const id of s.free) {
      if (id === a) continue;
      const own = s.held.has(a), A = s.size.get(a), B = s.size.get(id);
      const hit = overlap(s.now.get(a), A, s.now.get(id), B);
      const short = own ? hit.depth + PUSH_GAP + (s.released ? 0 : PUSH_REACH) : hit.depth - Math.max(overlap(s.start.get(a), A, s.start.get(id), B).depth, -PUSH_GAP);
      if (short <= 0.5) continue;
      const k = short * (own ? (s.released ? 0.25 : 0.07) : 0.08), f = force.get(id) || { x: 0, y: 0 };
      force.set(id, { x: f.x + hit.x * k, y: f.y + hit.y * k });
      s.moved.add(id);
    }
    let speed = 0;
    s.moved.forEach((id) => {
      const p = s.now.get(id), home = s.start.get(id), f = force.get(id) || { x: 0, y: 0 }, v = s.speed.get(id) || { x: 0, y: 0 };
      const next = { x: (v.x + f.x + (home.x - p.x) * 0.035) * 0.86, y: (v.y + f.y + (home.y - p.y) * 0.035) * 0.86 };
      s.speed.set(id, next);
      s.now.set(id, { x: p.x + next.x, y: p.y + next.y });
      speed = Math.max(speed, Math.hypot(next.x, next.y));
    });
    positions(s, s.moved);
    if (s.released && (speed < 0.15 || ++s.frames > 240)) finishSim();
    else s.raf = requestAnimationFrame(stepSim);
  };
  const startSim = (list, ball, title) => {
    const done = finishSim();
    const held = new Set(ball ? [`g:${ball.name}`] : list.map((n) => n.id));
    const still = live || reducedMotion();
    const now = new Map(map.nodes.map((n) => [n.id, done?.get(n.id) || at(n.id)]));
    const z = rf.getZoom(), members = new Map();
    const size = new Map(map.nodes.filter((n) => shows(n.id) && !tucked.has(n.id) && !mini.has(n.id)).map((n) => [n.id, radiusOf(n.id) * dotScale(z)]));
    balls.forEach((b) => {
      if (b.ids.some((id) => held.has(id))) return;
      const k = `g:${b.name}`;
      members.set(k, b.ids); now.set(k, { x: b.x, y: b.y }); size.set(k, b.size / 2 / z);
    });
    const pushers = still ? [] : [...size.keys()].filter((k) => held.has(k)), free = still ? [] : [...size.keys()].filter((k) => !held.has(k));
    const label = title || (ball ? `「${ball.name}」 그룹 이동` : held.size > 1 ? `지식 ${held.size}개 이동` : `「${titleOf(list[0].id)}」 이동`);
    sim.current = { held, pushers, free, size, members, moved: new Set(), now, start: new Map(now), speed: new Map(), nodes: map.nodes, label, frames: 0 };
    if (pushers.length) sim.current.raf = requestAnimationFrame(stepSim);
  };
  const moveSim = (list) => list.forEach((n) => sim.current?.now.set(n.id, n.position));
  const dragStop = (list) => {
    if (!sim.current) return;
    moveSim(list);
    sim.current.released = true;
    if (!sim.current.pushers.length) finishSim();
  };
  const ballDown = (e, name) => {
    if (e.button !== 0 || gliding) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ballDrag.current = { name, x: e.clientX, y: e.clientY, from: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }), moved: false };
    const up = () => {
      ['pointerup', 'pointercancel'].forEach((type) => window.removeEventListener(type, up, true));
      if (ballDrag.current?.moved) dragStop([]);
    };
    ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, up, true));
  };
  const ballMove = (e) => {
    const d = ballDrag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
      d.moved = true;
      setPicked([]);
      const ball = balls.get(d.name);
      if (ball) startSim([], ball);
      else startSim(membersOf(map.nodes, up, d.name).map((id) => ({ id })), null, `「${d.name}」 그룹 이동`);
    }
    const s = sim.current;
    if (!s) return;
    const to = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }), keys = [...s.held];
    keys.forEach((key) => { const home = s.start.get(key); s.now.set(key, { x: home.x + to.x - d.from.x, y: home.y + to.y - d.from.y }); });
    positions(s, keys);
  };
  const stopGlide = () => { cancelAnimationFrame(tween.current?.raf); tween.current = null; setGliding(false); };
  const glide = (from, to) => {
    stopGlide();
    const begun = performance.now(), still = reducedMotion();
    const step = () => {
      const t = still ? 1 : Math.min(1, (performance.now() - begun) / 450), e = t * (2 - t);
      const now = new Map(to.map(({ id, x, y }) => { const a = from.get(id); return [id, { x: a.x + (x - a.x) * e, y: a.y + (y - a.y) * e }]; }));
      setNodes((old) => old.map((n) => (now.has(n.id) ? { ...n, position: now.get(n.id) } : n)));
      if (t < 1) tween.current = { now, raf: requestAnimationFrame(step) };
      else stopGlide();
    };
    setGliding(true);
    tween.current = { now: from, raf: requestAnimationFrame(step) };
  };
  const relayout = async (nextRepel, nextDist) => {
    const done = finishSim();
    const from = new Map(map.nodes.map((n) => [n.id, done?.get(n.id) || at(n.id)]));
    const to = respread(map.nodes.map((n) => ({ id: n.id, r: radiusOf(n.id), ...from.get(n.id) })), [...map.edges, ...map.links], nextRepel / repel, nextRepel, nextDist);
    setRepel(nextRepel); setLinkDist(nextDist);
    if (to.every((p) => byId.get(p.id).x === p.x && byId.get(p.id).y === p.y)) return;
    tuned.current.push({ repel, linkDist });
    glide(from, to);
    say(`${nextRepel === repel ? '링크 거리' : '척력'}에 맞춰 다시 배치했어요 · ⌘Z로 되돌리기`);
    try { await savePlaces(to, RELAID); } catch {
      tuned.current.pop(); stopGlide(); setRepel(repel); setLinkDist(linkDist);
      await load();
      say('다시 배치하지 못했어요. 지도를 확인해 주세요.', true);
    }
  };
  const tidy = async () => {
    if (!map.nodes.some((n) => up.get(n.label))) return say('정리할 하위 그룹이 없어요');
    const done = finishSim();
    const from = new Map(map.nodes.map((n) => [n.id, done?.get(n.id) || at(n.id)]));
    const to = clusterSpots(map.nodes.map((n) => ({ id: n.id, label: n.label, r: radiusOf(n.id), ...from.get(n.id) })), up);
    if (to.every((p) => byId.get(p.id).x === p.x && byId.get(p.id).y === p.y)) return say('이미 정리돼 있어요');
    glide(from, to);
    say('군집을 정리했어요 · ⌘Z로 되돌리기');
    try { await savePlaces(to, '군집 정리'); } catch {
      stopGlide(); await load();
      say('정리하지 못했어요. 지도를 확인해 주세요.', true);
    }
  };
  const pull = async (id) => {
    const done = finishSim();
    const from = new Map(map.nodes.map((n) => [n.id, done?.get(n.id) || at(n.id)]));
    const now = Object.fromEntries(from);
    const moved = pullSpots(map.nodes, up, now, map.links, id).map(({ id: i, ...p }) => [i, p]);
    if (!moved.length) return say('옮길 연관 노드가 없어요');
    const to = [...settle(map.nodes, { ...now, ...Object.fromEntries(moved) }, new Map(moved))].map(([i, p]) => ({ id: i, x: p.x, y: p.y }));
    glide(from, to);
    say(`연관 노드 ${moved.length}개를 당겼어요 · ⌘Z로 되돌리기`);
    try { await savePlaces(to, `「${titleOf(id)}」 당기기`); } catch {
      stopGlide(); await load();
      say('당기지 못했어요. 지도를 확인해 주세요.', true);
    }
  };
  const moveInTree = async (key, to) => {
    const carried = treeKeys.includes(key) ? treeKeys : [key];
    const chosenGroups = carried.filter((k) => k[0] === 'g').map((k) => k.slice(2)).filter((g) => up.has(g));
    if (chosenGroups.some((g) => chain(up, to).includes(g))) return say('자기 자신이나 하위 그룹에는 넣을 수 없어요', true);
    const groups = chosenGroups.filter((g) => !chosenGroups.some((other) => other !== g && chain(up, g).includes(other)));
    const inside = new Set(groups.flatMap((g) => membersOf(map.nodes, up, g)));
    const moving = carried.filter((k) => k[0] === 'n').map((k) => byId.get(k.slice(2))).filter((n) => n && (n.label || '') !== to && !inside.has(n.id));
    const movedGroups = groups.filter((g) => up.get(g) !== to);
    if (!moving.length && !movedGroups.length) return undefined;
    const together = new Set([...moving.map((n) => n.id), ...movedGroups.flatMap((g) => membersOf(map.nodes, up, g))]);
    const crosses = (list) => ({ source, target }) => list.some((n) => {
      const other = source === n.id ? target : target === n.id ? source : null;
      return other && !together.has(other);
    });
    const asked = moving.filter((n) => n.label || [...map.links, ...map.edges].some(crosses([n])));
    const after = new Map([...up, ...movedGroups.map((g) => [g, to])]);
    const next = new Map(map.nodes.map((n) => [n.id, n.label || '']));
    moving.forEach((n) => next.set(n.id, to));
    const relabeled = map.nodes.map((n) => ({ ...n, label: next.get(n.id) }));
    const within2 = new Set(to ? membersOf(relabeled, after, to) : relabeled.filter((n) => !n.label).map((n) => n.id));
    const outside = ({ source, target }) => asked.some((n) => {
      const other = source === n.id ? target : target === n.id ? source : null;
      return other && !within2.has(other);
    });
    const links = map.links.filter(outside), tree = map.edges.filter(outside), lines = links.length + tree.length;
    const allLinks = map.links.filter(crosses(asked)), allTree = map.edges.filter(crosses(asked)), allLines = allLinks.length + allTree.length;
    const had = [...new Set(asked.filter((n) => n.label).map((n) => `「${n.label}」`))].join('·');
    let how = 'keep';
    if (asked.length) {
      how = await askChoice({
        title: `${moving.length === 1 ? `「${moving[0].title}」` : `지식 ${moving.length}개`}의 그룹을 ${to ? `「${to}」(으)로` : '없음으로'} 바꿀까요?`,
        note: had ? `지금은 ${had} 그룹에 있어요.` : '지금은 그룹이 없어요.',
        options: [['keep', '연관관계 유지', '', '그룹만 바꾸고 선은 그대로 둬요'],
          ['move', '옮기기', 'danger', allLines ? `원본을 옮기고 연결선 ${allLinks.length}개, 가지 선 ${allTree.length}개를 모두 지워요` : '지울 선이 없어요', !allLines],
          ['cut', '연관관계 삭제', 'danger', lines ? `새 그룹 밖과 이어진 연결선 ${links.length}개, 가지 선 ${tree.length}개를 지워요` : '지울 선이 없어요', !lines],
          ['copy', to ? `「${to}」에 노드 복사` : '그룹 없이 노드 복사', '', '원본은 제자리에 두고, 선 없는 복사본을 만들어요']],
      });
      if (!how) return undefined;
    }
    const copied = how === 'copy' ? asked : [];
    const shifted = moving.filter((n) => !copied.includes(n));
    const blocks = movedGroups.map((g) => membersOf(map.nodes, up, g)).filter((ids) => ids.length);
    const incoming = new Set([...moving.map((n) => n.id), ...blocks.flat()]);
    const others = to ? membersOf(map.nodes, up, to).filter((id) => !incoming.has(id)) : [];
    const solo = [...shifted, ...copied];
    const keep = new Map(), places = new Map();
    const taken = map.nodes.filter((n) => !shifted.includes(n) && !blocks.flat().includes(n.id)).map((n) => pos[n.id]);
    const anchor = others.length ? { x: bounds(others, pos).r + D + 40, y: bounds(others, pos).t } : solo.length ? pos[solo[0].id] : null;
    if (anchor) {
      const free = to ? spots(taken, solo.length, anchor.x, anchor.y) : solo.map((n) => pos[n.id]);
      solo.forEach((n, i) => places.set(n.id, free[i]));
      shifted.forEach((n) => keep.set(n.id, free[solo.indexOf(n)]));
      taken.push(...free);
    }
    blocks.forEach((ids) => {
      const b = bounds(ids, pos);
      if (!others.length) { ids.forEach((id) => keep.set(id, pos[id])); return; }
      let x = bounds(others, pos).r + D + 40;
      const y = bounds(others, pos).t;
      const moveTo = () => ids.map((id) => ({ x: pos[id].x - b.l + x, y: pos[id].y - b.t + y }));
      while (moveTo().some((p) => taken.some((q) => apart(p, q) < D + 16))) x += D + 40;
      moveTo().forEach((p, i) => { keep.set(ids[i], p); taken.push(p); });
    });
    const [gone, goneTree] = how === 'move' ? [allLinks, allTree] : how === 'cut' ? [links, tree] : [[], []];
    const off = new Set(goneTree.map((e) => e.target));
    off.forEach((id) => { if (!keep.has(id)) keep.set(id, pos[id]); });
    const want = { ...pos, ...Object.fromEntries(keep) };
    settle(relabeled.map((n) => (off.has(n.id) ? { ...n, parentId: null } : n)), want, keep);
    const calls = [];
    if (keep.size) calls.push(['arrange', [...keep].map(([id, p]) => ({ id, x: p.x, y: p.y, label: next.get(id) }))]);
    calls.push(...gone.map((l) => ['unlink', l.source, l.target]), ...goneTree.map((e) => ['setParent', e.target, null]));
    if (copied.length) calls.push(['copyNodes', copied.map((n) => ({ id: n.id, ...places.get(n.id), label: to }))]);
    if (movedGroups.length) calls.push(['nest', movedGroups, to]);
    const name = copied.length ? '노드 복사' : !moving.length && movedGroups.length === 1 ? `「${movedGroups[0]}」 그룹 이동`
      : moving.length === 1 && !movedGroups.length ? `「${moving[0].title}」 ${moving[0].label ? '그룹 변경' : '그룹에 넣기'}` : `${moving.length + movedGroups.length}개 그룹 변경`;
    stay.current = copied.length > 0; // 복사본이 생겨도 화면은 그대로
    try { await api.batch(calls, name); } catch { stay.current = false; await load(); return say('옮기지 못했어요. 지도를 확인해 주세요.'); }
    await load();
    return say((to ? `「${to}」 그룹으로 옮겼어요` : '그룹에서 뺐어요') + (gone.length + goneTree.length ? ` · 선 ${gone.length + goneTree.length}개 삭제` : ''));
  };
  const center = (b, zoom = rf.getZoom()) => {
    const el = mapRef.current;
    rf.setViewport({ x: el.clientWidth / 2 - (b.l + b.r) / 2 * zoom, y: el.clientHeight / 2 - (b.t + b.b) / 2 * zoom, zoom });
  };
  // 트리 항목: 검색 결과처럼 강조하고 가운데에 둔다. 다시 누르면 해제
  const pickTree = (key, e) => {
    if (e.detail > 1) return;
    const many = e.shiftKey || e.metaKey || e.ctrlKey;
    let next = treeKeys.length === 1 && treeKeys[0] === key ? [] : [key];
    if (e.shiftKey) {
      const shown = [...treeRef.current.querySelectorAll('.tn')].map((el) => el.dataset.key);
      const from = treeKeys.length ? shown.indexOf(treeAnchor.current) : -1, to = shown.indexOf(key);
      if (from < 0) treeAnchor.current = key;
      next = from < 0 ? [key] : shown.slice(Math.min(from, to), Math.max(from, to) + 1);
    } else {
      treeAnchor.current = key;
      if (many) next = treeKeys.includes(key) ? treeKeys.filter((k) => k !== key) : [...treeKeys, key];
    }
    if (!next.length) { setTreeSel([]); return; }
    choose([]); setFind(''); setLocal(null); setRun((r) => (r?.ended ? null : r)); setTreeSel(next);
    if (many) return;
    const name = key.slice(2);
    if (key[0] === 'g') { const rect = frame(map.nodes, up, pos, name); if (rect) zoomInto(rect); return; }
    center(bounds([name], pos), Math.min(2, Math.max(rf.getZoom(), 1, normalZoom / 100)));
  };
  const openTree = (key) => {
    const id = key.slice(2);
    if (key[0] !== 'n' || hidden(id)) return;
    openPanel(id); setTreeSel([key]);
  };
  const zoomInto = (rect) => {
    const el = mapRef.current, w = rect.r - rect.l, h = rect.b - rect.t;
    center(rect, Math.min(2, Math.max((normalZoom + 0.5) / 100, Math.min((el.clientWidth - 60) / w, (el.clientHeight - 100) / h))));
  };
  const treeMenu = (key, e) => {
    if (live) { e.preventDefault(); return; }
    if (!key) return menuAt(e, { blank: true });
    const name = key.slice(2);
    menuAt(e, treeKeys.length > 1 && treeKeys.includes(key) ? { tree: treeKeys } : key[0] === 'g' ? { group: name } : { node: name });
  };
  async function dropTree(keys) {
    const groups = keys.filter((k) => k[0] === 'g');
    const direct = idsOf(keys.filter((k) => k[0] === 'n'));
    if (!groups.length) { setDropping(direct); return; }
    const all = idsOf(keys), inside = new Set(idsOf(groups)), outside = direct.filter((id) => !inside.has(id));
    const how = await askChoice({
      title: `선택한 ${keys.length}개를 삭제할까요?`,
      options: [['nodes', `노드까지 삭제 (${all.length}개)`, 'danger', '고른 노드와 고른 그룹(하위 그룹 포함) 안의 노드, 연결선을 지워요. 채팅은 남아요'],
        ['group', '그룹만 삭제', '', `고른 그룹만 풀고 그 안의 노드는 남겨요${outside.length ? `. 그룹 밖에서 고른 노드 ${outside.length}개는 지워요` : ''}`]],
    });
    if (!how) return;
    try {
      if (how === 'nodes') await removeNodes(all, `선택한 ${keys.length}개(노드 ${all.length}개)를 지웠어요 · ⌘Z로 되돌리기`, [...new Set(groups.flatMap((k) => groupsUnder(up, k.slice(2))))], true);
      else await removeNodes(outside, `그룹 ${groups.length}개${outside.length ? `와 노드 ${outside.length}개` : ''}를 삭제했어요 · ⌘Z로 되돌리기`, groups.map((k) => k.slice(2)));
    } catch { say('삭제하지 못했어요. 지도를 확인해 주세요.'); }
  }
  const connect = async (c) => {
    if (c.source === c.target) return;
    await null;
    const exists = map.links.some((l) => [l.source, l.target].includes(c.source) && [l.source, l.target].includes(c.target));
    setNaming(null);
    setTyping({ ...dropAt.current, source: c.source, target: c.target, exists });
  };
  const addLine = async (kind) => {
    const { x, y, source: from, target: to } = typing;
    setTyping(null);
    try {
      await api.batch([['unlink', from, to], ['unlink', to, from], ['link', { source: from, target: to, sourceHandle: 'r', targetHandle: 'l', kind }]], '선 긋기'); // 변은 표시에 쓰지 않는다
    } catch (e) {
      say(e.message.includes('순환') ? LOOP_ERR : '선을 긋지 못했어요. 지도를 확인해 주세요.', true);
      await load();
      return;
    }
    const next = await api.listMap();
    setMap(next);
    const single = kind === 'flow' && lineKinds(next.links).find((l) => l.source === from && l.target === to)?.draw !== 'flow';
    say(`${single ? '흐름으로 이었어. 점 3개 이상 순서로 이어지기 전에는 연관 선으로 보여' : `${LINE_KINDS.find(([k]) => k === kind)[1]} 선으로 이었어`} · ⌘Z로 되돌리기`);
    setNaming({ x, y, source: from, target: to, name: '', fresh: true }); // 긋자마자 관계 이름을 묻는다
  };
  const setConcept = async (ids, on, text) => {
    try {
      await api.batch([['setConcept', ids, on]], on ? '개념 지정' : '개념 해제');
      say(`${text} · ⌘Z로 되돌리기`);
    } catch { say('개념 표시를 바꾸지 못했어요. 지도를 확인해 주세요.', true); }
    await load();
  };
  const menuAt = (e, what) => { e.preventDefault(); setGroup(null); setMenu({ x: e.clientX, y: e.clientY, ...what }); };
  const pickEdge = (edge) => { if (!live) { choose([]); setEdgeSel({ ids: [edge.id] }); } };
  // 바탕 오른쪽 끌기: 영역에 걸린 노드를 고른다(React Flow의 영역 선택은 왼쪽 버튼 전용)
  const area = (a, e) => ({ left: Math.min(a.x, e.clientX), top: Math.min(a.y, e.clientY), right: Math.max(a.x, e.clientX), bottom: Math.max(a.y, e.clientY) });
  const boxDown = (e) => {
    if (e.button !== 2 || !(e.target.classList.contains('react-flow__pane') || e.target.closest('#empty'))) return;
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
    if (!box) { if (map && !live) menuAt(e, { spot: { x: e.clientX, y: e.clientY } }); return; }
    const r = area(a, e);
    setBoxEndAt({ x: e.clientX, y: e.clientY });
    const hit = (selector) => [...mapRef.current.querySelectorAll(selector)].filter((el) => {
      const n = el.getBoundingClientRect();
      return n.left < r.right && n.right > r.left && n.top < r.bottom && n.bottom > r.top;
    });
    const ids = hit('.react-flow__node:not(.tucked)').map((el) => el.dataset.id);
    if (live) return select(...ids); // 떠올리는 중에는 선택 줄을 띄우지 않는다
    const shutHit = hit('.ball');
    choose(ids.concat(shutHit.flatMap((el) => balls.get(el.dataset.ball).ids.filter((id) => shows(id)))));
    if (ids.length || shutHit.length) return;
    const lines = [...mapRef.current.querySelectorAll('.react-flow__edge:not(.balled)')].filter((el) => crosses(el.querySelector('.react-flow__edge-path'), r)).map((el) => el.dataset.id);
    if (lines.length) setEdgeSel({ ids: lines, boxed: true });
  };
  const pickMd = async () => {
    try {
      const r = await api.pickMd();
      if (!r) return;
      if (r.files.length) setImporting(r);
      else if (r.skipped.length) say(`읽을 수 없어 건너뛴 파일: ${r.skipped.join(', ')}`, true);
    } catch { say('가져오지 못했어요. 파일을 확인해 주세요.', true); }
  };
  const importMd = async (chosen, group) => {
    const members = up.has(group) ? membersOf(map.nodes, up, group) : [];
    const all = Object.keys(pos);
    const start = members.length ? { x: bounds(members, pos).r + D + 40, y: bounds(members, pos).t }
      : all.length ? { x: bounds(all, pos).l, y: bounds(all, pos).b + D * 2 } : { x: 0, y: 0 };
    const free = spots(Object.values(pos), chosen.length, start.x, start.y);
    stay.current = true;
    try { await api.importMd(chosen.map((index, i) => ({ index, ...free[i] })), group); }
    catch (e) { stay.current = false; throw e; }
    setImporting(null); setLocal(null); setFind(''); setTreeSel([]); setPicked([]);
    fitGroup.current = group;
    await load();
    setMapOpen(true);
    say(`「${group}」 그룹에 ${chosen.length}개를 가져왔어요`);
  };

  const has = map && map.nodes.length > 0;
  const chosen = new Set(nodes.filter((n) => n.selected).map((n) => n.id)); // 연관선을 진하게 할 지식
  const marks = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
  const balls = new Map(low ? [...up.keys()].flatMap((name) => {
    const ids = map.nodes.filter((n) => n.label === name).map((n) => n.id), seen = ids.filter((id) => shows(id));
    if (forced.has(name) || !seen.length) return [];
    return [[name, { name, ids, count: seen.length, size: Math.min(56, 10 + 6 * Math.sqrt(seen.length)), color: colorOf(name), ...meanSpot(seen.map(at)) }]];
  }) : []);
  const pileKey = farZoom + [...balls.values()].map((b) => `/${b.name}:${b.count}`).join('');
  if (piled.current.key !== pileKey) {
    const homes = [...balls.values()].map((b) => ({ name: b.name, x: b.x, y: b.y, r: (b.size / 2 + 2) / farZoom }));
    piled.current = { key: pileKey, shift: new Map(unpile(homes).map((to, i) => [to.name, { x: to.x - homes[i].x, y: to.y - homes[i].y }])) };
  }
  balls.forEach((b) => { const by = piled.current.shift.get(b.name); b.x += by.x; b.y += by.y; });
  const dimmed = (name) => (looked ? (groupsUnder(up, treeHover).includes(name) ? '' : ' far') : near ? ' far' : linking ? ' aside' : '');
  const isBalled = (e) => tucked.has(e.source) || tucked.has(e.target);
  const shownEdge = (e) => (isBalled(e) ? !live : !(mini.has(e.source) || mini.has(e.target)));
  const keyOf = (id) => (tucked.has(id) ? `g:${byId.get(id).label}` : id);
  const rooms = new Map(marked.map((n) => [n.id, n.data.room]));
  const endOf = (id) => {
    if (mini.has(id)) return { px: 2.5 };
    if (!tucked.has(id)) return { r: radiusOf(id), room: rooms.get(id) };
    const { x, y, size } = balls.get(byId.get(id).label);
    return { x, y, px: size / 2 + 2 };
  };
  const sel = (id) => !!edgeSel?.ids.includes(id);
  const motion = flowMotion ?? !reducedMotion();
  const hot = [focused, spotlit].find((id) => id && byId.has(id)) || null;
  const part = motion && hot ? within(stream.adj, hot, stream.size) : null;
  const toneOf = (edge) => edge.className.split(' ').filter((c) => ['strong', 'far', 'dim', 'aside'].includes(c)).join(' ');
  const rfEdges = merge(wires.filter(shownEdge), keyOf).map(({ first: e, list }) => {
    const id = `link:${e.source}>${e.target}`;
    const touches = (test) => list.some((w) => test(w.source) || test(w.target));
    const balled = isBalled(e);
    const look = lookOf(list, keyOf);
    const running = !!part && !balled && look.kind === 'flow' && look.aimed && part.has(e.source) && !off(list);
    const marking = e.draw === 'rel' && touches((x) => marks.has(x)) ? '연관' : undefined;
    const edge = { ...e, id, type: 'dot', sourceHandle: 'c', targetHandle: 'c', ...(balled && { selectable: false, focusable: false }),
      ariaLabel: [titleOf(e.source), titleOf(e.target), LINE_KINDS.find(([k]) => k === look.kind)?.[1], e.name].filter(Boolean).join(' '),
      data: { from: endOf(e.source), to: endOf(e.target), balled, ties: list, look, run: running },
      className: ['link', `k-${look.kind}`, !e.name && 'attach', touches((x) => chosen.has(x)) && 'strong', balled && 'balled', sel(id) && 'sel', running && 'run', off(list) && 'dim',
        linking ? !(fresh && list.some((w) => ends.includes(w.source) && ends.includes(w.target))) && 'aside' : looked ? !touches((x) => looked.has(x)) && 'far' : near && !running && (touches(isLit) ? 'on' : 'far faint')].filter(Boolean).join(' '),
      label: sel(id) || balled ? undefined : e.name || marking };
    edge.data.tone = toneOf(edge);
    edge.data.menu = (ev) => { menuAt(ev, { link: edge }); };
    edge.data.pick = () => pickEdge(edge);
    return edge;
  });
  const recEdges = hint && byId.has(hint.from) && byId.has(hint.to) && shownEdge({ source: hint.from, target: hint.to }) ? [{ id: `rec:${hint.from}>${hint.to}`, source: hint.from, target: hint.to, type: 'dot', sourceHandle: 'c', targetHandle: 'c', selectable: false, focusable: false,
    data: { from: endOf(hint.from), to: endOf(hint.to), look: { kind: hint.kind, aimed: ['tier', 'flow', 'solve'].includes(hint.kind) }, tone: '', pick: hint.pick, rec: hint.pick },
    className: `link rec k-${hint.kind}`, label: hint.name || undefined }] : [];
  const lit = (id) => chosen.has(id);
  const algoWires = algoSeen.filter(shownEdge);
  const algoEdges = merge(algoWires, keyOf).map(({ first: { source, target }, list }) => {
    const balled = isBalled({ source, target });
    const touches = (test) => list.some((w) => test(w.source) || test(w.target));
    const id = `algo:${source}>${target}`;
    const edge = { id, source, target, type: 'dot', sourceHandle: 'c', targetHandle: 'c', selectable: false, focusable: false,
      data: { from: endOf(source), to: endOf(target), balled, algo: true, ties: list, look: lookOf(list, keyOf) },
      className: ['link', 'algo', 'k-rel', touches(lit) && 'strong', balled && 'balled', sel(id) && 'sel', off(list) && 'dim', linking ? 'aside' : looked ? !touches((x) => looked.has(x)) && 'far' : near && (touches(isLit) ? 'on' : 'far faint')].filter(Boolean).join(' '),
      label: touches((x) => marks.has(x)) && !balled && !sel(id) ? '연관' : undefined };
    edge.data.tone = toneOf(edge);
    return edge;
  });
  const hubs = [...up.keys()].flatMap((name) => {
    if (!up.get(name) || shut(name)) return [];
    const ids = map.nodes.filter((n) => n.label === name && shows(n.id)).map((n) => n.id);
    if (!ids.length) return [];
    const spots = ids.map(at);
    const dim = linking ? ' aside' : looked ? (ids.some((id) => looked.has(id)) ? '' : ' miss')
      : (near && !ids.some((id) => (hubSet || near).has(id)) ? ' far' : '') + (found && !ids.some((id) => found.includes(id)) ? ' miss' : '');
    const hushed = ids.every(dimNode) ? ' dim' : '';
    return [{ name, ids, spots, dim: dim + hushed, ...meanSpot(spots) }];
  });
  const cutting = live ? [] : [...rfEdges, ...algoEdges].filter((e) => sel(e.id) && !e.data.balled);
  const boxed = !!edgeSel?.boxed && cutting.length > 0;
  const one = !edgeSel?.boxed && cutting[0];
  useEffect(() => { if (panel && map && !isDraft(panel) && !byId.has(panel)) setPanel(null); }, [map]);
  useEffect(() => { if (map) setWins((w) => (w.every((x) => byId.has(x.id)) ? w : w.filter((x) => byId.has(x.id)))); }, [map]);
  const peeking = !!panel && (isDraft(panel) || byId.has(panel));

  function item(v, x) {
    switch (x.t) {
      case 'me': return <div className="me"><Atts items={x.files} />{x.text}</div>;
      case 'wait': if (!x.text) return <div className="wait">답을 기다리는 중…</div>; // 글이 오기 시작하면 답으로 그린다
      case 'ai': return <div><div className="who">{x.model}</div>{x.t === 'wait' ? <Typing text={x.text} /> : <Md className="ai" text={x.text} asks />}
        {x.t === 'ai' && (<>
          <div className="cardrow">
            {x.fail && <div className="err" role="alert">{ERR_SAVE}</div>}
            {x.tokens > 0 && <small className="tok">{x.tokens.toLocaleString('ko-KR')} 토큰</small>}
            <button className="x dropBtn" aria-label="문답 삭제" title="삭제" onClick={() => setDrop({ v, id: x.id, at: x.at })}>{TRASH}</button>
          </div>
        </>)}</div>;
      case 'err': return <div className="err">{ERR_ASK}</div>;
      case 'old': return map && !titleOf(x.node) ? null : <button className="old" onClick={() => focusNode(x.node)}><span><small>예전에 물은 것</small>{map && titleOf(x.node)}</span><span aria-hidden="true">→</span></button>;
    }
  }

  const blocked = blockReason(MODELS[model][0], [...(views[view] || []).flatMap((x) => x.files || []), ...att.list], att.list);
  const width = (ref) => ref.current.getBoundingClientRect().width;
  const searchBtn = has && <button className="x" id="searchOpen" aria-label="지식 검색" title={live ? '떠올리는 중에는 검색할 수 없어요' : '지식 검색'} disabled={live} onClick={() => setSearching(true)}>{FIND}</button>;

  const avail = winW - (min ? RAIL : sideW + 1);
  const cols = columns({ avail, mapOpen, peek: peeking, panelFolded, folded, wide: winW > 1200, treeW: treeCol, panelW, chatW: chatW + freed });
  const paired = !narrow && mapOpen && peeking && !panelFolded;
  const widenPanel = (w) => {
    const most = cols.panel + cols.map - MAP_MIN;
    if (cols.panel < PANEL_MIN) return;
    setPanelW(clamp(w, PANEL_MIN, Math.max(cols.panel, most)));
    if (!folded) setChatW(cols.chat - freed);
  };
  const trading = paired && !folded && cols.panel >= PANEL_MIN;
  const trade = (w) => {
    const both = cols.panel + cols.chat;
    if (both < PANEL_MIN + CHAT_MIN) return;
    const chat = clamp(w, CHAT_MIN, both - PANEL_MIN);
    setChatW(chat - freed); setPanelW(both - chat);
  };
  const chatMax = Math.max(CHAT_MIN, avail - 1 - (mapOpen ? cols.tree + 5 + Math.min(cols.panel, PANEL_MIN) + MAP_MIN : PEEK_MIN));

  return (
    <div className={'app' + (min ? ' min' : '')} style={{ '--side-w': `${sideW}px` }}>
      <div className="drag" />
      <nav className="side" ref={sideRef} aria-label="메뉴">
        <div className="shead"><button className="x" id="collapse" aria-label={min ? '메뉴 펴기' : '메뉴 접기'} aria-expanded={!min} onClick={() => setMin(!min)}>{PANEL}</button></div>
        <button className="item" id="newChat" aria-label="새 채팅" title={min ? '새 채팅' : undefined} onClick={() => { showChat(); setView(null); qRef.current.focus(); }}>{PLUS}<span>새 채팅</span></button>
        <button className="item" id="mapToggle" aria-label="map" title={min ? 'map' : undefined} aria-pressed={mapOpen} onMouseDown={noFocus} onClick={() => (mapOpen ? closeMap() : setMapOpen(true))}>
          {NODES}<span>map</span></button>
        <button className="item" id="mdImport" aria-label="md 가져오기" title={min ? 'md 가져오기' : undefined} disabled={live} onClick={pickMd}>{IMPORT}<span>md 가져오기</span></button>
        <div className="cap">최근 대화</div>
        <div id="recent">{recent.map((c) => (
          <div className="rec" key={c.id}>
            <button className={'item' + (chatIds.current[view] === c.id ? ' on' : '')} title={c.title} onClick={() => openChat(c.id)}><span>{c.title}</span></button>
            <button className="x more" aria-label={`${c.title} 메뉴`} title="메뉴" aria-haspopup="menu" onMouseDown={noFocus}
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setGroup(null); setMenu({ x: r.left, y: r.bottom + 4, chat: c }); }}>{MORE}</button>
          </div>))}</div>
      </nav>
      <Divider id="d1" label="메뉴 폭 조절" dir={1} width={() => width(sideRef)} onWidth={(w) => setSideW(clamp(w, 200, 360))} />
      <div className={'main' + (mapOpen ? ' open' : '') + (folded ? ' folded' : '') + (peeking ? ' peek' : '')} id="main" ref={mainRef} style={narrow ? undefined : { gridTemplateColumns: cols.list.map((v) => `${v}px`).join(' ') }}>
        {mapOpen && (<>
          {!narrow && (<>
            <aside className={'tree' + (treeMin ? ' min' : '')} id="tree" ref={treeRef} aria-label="지식 트리">
              <div className="thead">{searchBtn}<button className="x" id="treeFold" aria-label={treeMin ? '트리 메뉴 펴기' : '트리 메뉴 접기'} title={treeMin ? '트리 메뉴 펴기' : '트리 메뉴 접기'} aria-expanded={!treeMin} onClick={() => setTreeMin(!treeMin)}>{PANEL}</button></div>
              {!treeMin && map && <Tree nodes={map.nodes} up={up} colorOf={colorOf} picked={treeSel} mask={hidden} still={live} onPick={pickTree} onOpen={openTree} onMenu={treeMenu} onMove={live ? null : moveInTree} onPeek={setTreeHover} />}
            </aside>
            <Divider id="d3" label="트리 메뉴 폭 조절" dir={1} width={() => width(treeRef)} onWidth={(w) => setTreeW(clamp(w, 200, 420))} />
          </>)}
          {/* 지도를 누르면 입력란 초점을 풀어 Space+끌기가 되게 한다 */}
          <section className="map" id="map" ref={mapRef} aria-label="map" data-linking={linking ? '' : undefined} data-pending={pending ? '' : undefined}
            onPointerDown={boxDown} onPointerMove={boxMove} onPointerUp={boxUp} onPointerCancel={boxEnd}
            onPointerMoveCapture={(e) => { mouseAt.current = { x: e.clientX, y: e.clientY }; }} onPointerLeave={() => { mouseAt.current = null; }}
            onFocus={(e) => { if (e.target.matches(':focus-visible')) setFocused(e.target.closest('.react-flow__node')?.dataset.id ?? null); }} onBlur={() => setFocused(null)}
            onPointerDownCapture={(e) => { const el = document.activeElement; if (e.target.closest('.react-flow__renderer') && (el?.tagName === 'TEXTAREA' || el?.isContentEditable)) el.blur(); }}>
            <ReactFlow nodes={marked} edges={[...rfEdges, ...algoEdges, ...recEdges]} nodesDraggable={!gliding} nodeTypes={nodeTypes} edgeTypes={edgeTypes} nodeOrigin={[0.5, 0.5]} connectionRadius={32} onNodesChange={onNodesChange} onNodeClick={(e, n) => clickNode(n.id, e)} onInit={() => { land(); setReady(true); }}
              onNodeDoubleClick={(e, n) => { if (!hidden(n.id) && !e.target.closest('.g')) { openPanel(n.id); setRecFor(n.id); } }}
              /* 바탕 왼쪽·휠 버튼 끌기는 이동, 오른쪽 끌기는 여러 노드 고르기(boxDown) */
              panOnDrag={[0, 1]} selectNodesOnDrag={false} elevateNodesOnSelect={false}
              nodeDragThreshold={4}
              onNodeDragStart={(_e, n, list) => { if (picked.length && !picked.includes(n.id)) setPicked([]); startSim(list); }}
              onNodeDrag={(_e, _n, list) => moveSim(list)}
              onNodeDragStop={(_e, _n, list) => dragStop(list)}
              connectionLineComponent={PullLine}
              connectionMode={ConnectionMode.Loose} onConnect={connect} isValidConnection={(c) => c.source !== c.target && !tucked.has(c.source) && !tucked.has(c.target)}
              onConnectStart={() => endClick(null)}
              onConnectEnd={(e) => { dropAt.current = { x: e.clientX, y: e.clientY }; }}
              onClickConnectEnd={(e) => { dropAt.current = { x: e.clientX, y: e.clientY }; }}
              onNodeContextMenu={(e, n) => menuAt(e, { node: n.id })}
              onEdgeContextMenu={(e, edge) => { if (edge.className?.startsWith('link')) menuAt(e, { link: edge }); else e.preventDefault(); }}
              selectionKeyCode={null} multiSelectionKeyCode={null} deleteKeyCode={null}
              onPaneClick={() => { setFind(''); setPicked([]); setTreeSel([]); setRecFor(null); }}
              onEdgeClick={(_e, edge) => (edge.data.rec ? edge.data.rec() : pickEdge(edge))}
              minZoom={MIN_ZOOM} maxZoom={2} proOptions={{ hideAttribution: true }}>
              <Scale target={mapRef} fade={titleZoom} keyFade={keyZoom} /><Covered />
              <ViewportPortal>{frames.filter((f) => !balls.has(f.name)).map(({ name, rect }) => (
                <div className={'gname' + dimmed(name)} key={name} data-group={name} style={{ '--g': colorOf(name), left: (rect.l + rect.r) / 2, top: rect.t + 14 }}>{name}</div>))}
                <Folded balls={[...balls.values()]} namedFrom={Math.min(titleZoom, keyZoom)} onDown={ballDown} onMove={ballMove}
                  onOpen={(e, name) => { if (!e.detail || !ballDrag.current?.moved) zoomInto(frames.find((f) => f.name === name).rect); }}
                  mood={({ ids }) => (ids.every(dimNode) ? ' dim' : '') + (linking ? ' aside' : ids.some((id) => marks.has(id) || id === panel || wins.some((w) => w.id === id)) ? ' sel' : '') + (looked ? (ids.some((id) => looked.has(id)) ? '' : ' miss') : (near && !ids.some((id) => near.has(id)) ? ' far' : '') + (found && !ids.some((id) => found.includes(id)) ? ' miss' : ''))} />
                <svg className="spokes" aria-hidden="true">{hubs.map(({ name, ids, spots, dim, x, y }) => (
                  <g key={name} className={dim.trim() || undefined}>{spots.map((p, i) => <line key={ids[i]} x1={x} y1={y} x2={p.x} y2={p.y} />)}</g>))}</svg>
                {hubs.map(({ name, dim, x, y }) => (
                  <button key={`hub:${name}`} data-hub={name} className={'hub nopan' + dim} aria-label={`${name} 군집 확대`}
                    style={{ '--c': colorOf(name), left: x, top: y }} onMouseDownCapture={noFocus}
                    onPointerEnter={() => setHubHover(name)} onPointerLeave={() => setHubHover(null)}
                    onPointerDown={(e) => ballDown(e, name)} onPointerMove={ballMove}
                    onClick={(e) => { if (!e.detail || !ballDrag.current?.moved) zoomInto(frames.find((f) => f.name === name).rect); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }} />))}
                {one && <div className="cut nopan" style={{ left: (at(one.source).x + at(one.target).x) / 2, top: (at(one.source).y + at(one.target).y) / 2 }}>
                  {one.data.ties.length === 1 && ['tier', 'flow'].includes(one.data.ties[0].kind) && <button aria-label="방향 반전" title="방향 반전" onClick={() => flip(one)}>⇄</button>}
                  <button aria-label="선 삭제" title="선 삭제" onClick={() => cut([one])}>{XI}</button></div>}
              </ViewportPortal>
              {has && <Mini dots={Object.entries(pos).filter(([id]) => shows(id)).map(([id, p]) => ({ ...p, fill: fillOf(id) }))} />}
              <Arrows spots={sparks.filter((id) => byId.has(id) && shows(id)).map((id) => ({ id, ...at(id) }))} />
            </ReactFlow>
            {map && !has && (
              <div className="empty" id="empty">
                <h2>첫 질문을 해 보세요</h2>
                <p>질문하고 저장하면 여기에 지식이 가지로 쌓여요.</p>
                <div className="chips" id="examples">{EXAMPLES.map((t) => <button key={t} onClick={() => { showChat(); setQ(t); setNoQ(false); qRef.current.focus(); }}>{t}</button>)}</div>
              </div>
            )}
            <div className="bar" id="mapbar">
              {narrow && searchBtn}
              {recFor && <button className="ib" aria-label="연관추천" data-tip="연관추천" onClick={() => startRec(recFor)}>{RELATE}</button>}
              {map && <button className="ib" id="layoutBtn" aria-label="간격·글자 설정" data-tip="간격·글자 설정" aria-expanded={tuning} disabled={live}
                onClick={() => { setSheet(null); setTuning(!tuning); }}>{GEAR}</button>}
              {map && [['filter', '필터', FILTER], ['legend', '범례', LEGEND]].map(([key, text, ic]) => <button key={key} className={key === 'filter' && filtered ? 'ib narrowed' : 'ib'} id={`${key}Btn`} aria-label={text} data-tip={text}
                aria-expanded={sheet === key} onClick={() => { setTuning(false); setSheet(sheet === key ? null : key); }}>{ic}</button>)}
              <button className="x" id="mapClose" aria-label="지도 닫기" title="지도 닫기" onClick={closeMap}>{XI}</button>
            </div>
            {sheet === 'legend' && map && (
              <div className="sheet" id="legend" role="region" aria-label="범례">
                {LINE_KINDS.map(([kind, text]) => <div key={kind}><Sample kind={kind} />{text}</div>)}
                <label>흐름 움직임<input type="checkbox" role="switch" checked={motion} onChange={(e) => setFlowMotion(e.target.checked)} /></label>
              </div>
            )}
            {sheet === 'filter' && map && (
              <div className="sheet" id="filter" role="region" aria-label="필터">
                <h5>간선 종류</h5>
                {LINE_KINDS.map(([kind, text]) => <label key={kind}><input type="checkbox" value={kind} checked={show.kinds.includes(kind)}
                  onChange={(e) => setShow({ ...show, kinds: e.target.checked ? [...show.kinds, kind] : show.kinds.filter((k) => k !== kind) })} /><Sample kind={kind} />{text}</label>)}
                <h5>노드</h5>
                <label><input type="checkbox" value="concept" checked={show.concept} onChange={(e) => setShow({ ...show, concept: e.target.checked })} />{bookIcon()}개념 노드</label>
                <button className="btn" disabled={!filtered} onClick={() => setShow(UNFILTERED)}>전체 보기</button>
              </div>
            )}
            {tuning && map && !live && (
              <div id="layoutPanel">
                <label className="sw">노드 생성 시 연관 추천<input type="checkbox" role="switch" checked={autoRec} onChange={(e) => setAutoRec(e.target.checked)} /></label>
                <Slide id="repel" text="척력 (Repel force)" unit="%" min="60" max="180" step="10" value={repel} onDone={(v) => relayout(v, linkDist)} />
                <Slide id="dist" text="링크 거리 (Link distance)" min="120" max="420" step="10" value={linkDist} onDone={(v) => relayout(repel, v)} />
                <small>두 값은 손을 떼면 한 번 다시 배치해요. 링크 거리는 직접 만든 선에만 적용돼요.</small>
                <Slide id="fade" text="글자가 보이는 배율" unit="%" min="10" max="150" step="5" value={titleZoom} onSlide={setTitleZoom} />
                <Slide id="keyFade" text="그룹·중요 노드 글자가 보이는 배율" unit="%" min="5" max="150" step="1" value={keyZoom} onSlide={setKeyZoom} />
                <Slide id="normal" text="일반 노드가 보이는 배율" unit="%" min="10" max="150" step="5" value={normalZoom} onSlide={setNormalZoom} />
                <button className="btn" id="normalNow" onClick={() => setNormalZoom(clamp(Math.floor(rf.getZoom() * 20 + 1e-6) * 5, 10, 150))}>지금 배율로</button>
                <button className="btn" id="tidyBtn" onClick={tidy}>군집 정리</button>
                <button className="btn" id="layoutReset" onClick={() => { setTitleZoom(70); setKeyZoom(8); setNormalZoom(30); relayout(100, 180); }}>기본값</button>
              </div>
            )}
            <Zoom onAll={overview} />
            <div className="bars">
            {local && byId.has(local.id) && <div className="practice" id="localBar" role="status"><span>「{titleOf(local.id)}」 주변 · 깊이</span>
              {[1, 2, 3].map((d) => <button key={d} className="btn" aria-pressed={local.depth === d} onClick={() => showLocal(local.id, d)}>{d}</button>)}
              <button className="btn" onClick={exitLocal}>전체 보기</button></div>}
            </div>
            {picked.length > 0 && !live && <SelBar at={boxEndAt} ids={picked} frame={mapRef} count={`${picked.length}개 선택`}>
              <button className="btn" id="conceptPicked" disabled={picked.every((id) => byId.get(id)?.concept)} onClick={() => {
                const ids = picked.filter((id) => !byId.get(id)?.concept);
                choose([]); setConcept(ids, true, `${ids.length}개를 개념 노드로 지정했어`);
              }}>개념 지정</button>
              <button className="btn" id="groupPicked" onClick={() => setMaking({ ids: picked })}>그룹 지정</button>
              <button className="btn" id="ungroupPicked" disabled={!picked.some((id) => byId.get(id)?.label)} onClick={() => leaveGroup(picked)}>그룹에서 빼기</button>
              <button className="btn danger" onClick={() => setDropping(picked)}>삭제</button>
              <button className="btn" onClick={() => choose([])}>선택 해제</button></SelBar>}
            {boxed && <SelBar at={boxEndAt} ids={cutting.map((e) => e.id)} frame={mapRef} count={`${cutting.length}개 선 선택`}>
              <button className="btn danger" onClick={() => cut(cutting)}>삭제</button>
              <button className="btn" onClick={() => setEdgeSel(null)}>선택 해제</button></SelBar>}
            {toast && <div className={toast.err ? 'toast err' : 'toast'} id="toast" role="status">{toast.text}</div>}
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
            {rec && <RecCard key={rec.n} id={rec.id} onHint={setHint} onChanged={load} onClose={() => setRec(null)} />}
            {box && <div className="marquee" style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} />}
          </section>
        </>)}
        {paired && <Divider id="d4" label="지도와 지식 패널 폭 조절" dir={-1} width={() => cols.panel} onWidth={widenPanel} />}
        {peeking && <NodePanel key={panel} id={panel} map={map} leave={leave} folded={panelFolded} onFold={foldPanel} onWiki={goWiki}
          onWindow={async () => { if (await showPanel(null)) api.openNode(panel, false); }} onClose={() => showPanel(null)} onChanged={load}
          onSaved={() => say('저장했어요')} onBorn={(id) => { if (autoRec) startRec(id); }} onCreate={addNote} onCreateNow={(value) => api.saveNow('createNode', { ...value, ...draftAt.current, memo: true })} />}
        {mapOpen && wins.map((w) => <FloatWin key={w.id} id={w.id} at={w.at} z={w.z} map={map} onFront={() => { if (w.z !== zTop.current) raise(w.id); }}
          onDock={() => dock(w.id)} onWiki={goWikiFloat} onClose={() => closeWin(w.id)} onChanged={load} onSaved={() => say('저장했어요')} />)}
        {(mapOpen ? !folded : peeking && !panelFolded) && <Divider id="d2" label={trading ? '지식 패널과 채팅 폭 조절' : '지도와 채팅 폭 조절'} dir={-1} width={() => width(chatRef) - (trading ? 0 : freed)}
          onWidth={(w) => (trading ? trade(w) : setChatW(clamp(w, CHAT_MIN - freed, chatMax - freed)))} />}
        <section className={'chat' + (view === null ? ' blank' : '')} id="chat" ref={chatRef} aria-label="채팅">
          <div className="log" id="log" ref={logRef} style={{ '--chat-fs': `${chatFs}px` }} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}
            onClick={(e) => { const text = e.target.closest('.askBtn')?.textContent; if (!text) return; setQ((old) => (old.trim() ? `${old.trimEnd()}\n${text}` : text)); setNoQ(false); qRef.current.focus(); }}>
            {view === null && <h1 className="hello">무엇이 궁금한가요?</h1>}
            {Object.entries(views).map(([v, items]) => (
              <div className="view" key={v} hidden={v !== view}>{items.map((x) => <div key={x.id} className="turn">{item(v, x)}</div>)}</div>))}
          </div>
          <form className="composer" id="composer" onSubmit={send}>
            <div className={'cbox' + (att.over ? ' drop' : '')} {...att.drop}>
              <Atts items={att.list} onRemove={att.remove} />
              <textarea id="q" ref={qRef} rows={2} placeholder="무엇이 궁금한가요?" aria-label="질문" aria-describedby="qHint" autoComplete="off" value={q}
                onChange={(e) => { setQ(e.target.value); setNoQ(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
              <div className="under">
                <AttachButtons att={att} />
                <Mic onNote={(text, err) => { setNoQ(false); att.setNote(null); setVoice({ text, err }); }}
                  onText={(t) => { setQ((old) => (old.trim() ? `${old.trimEnd()} ${t}` : t)); qRef.current.focus(); }} />
                <button className="send" id="send" aria-label="보내기" title="보내기" disabled={busy || att.adding}>{icon(<path d="M12 19V5M6 11l6-6 6 6" />)}</button></div>
            </div>
            <p className={'hint' + (noQ || blocked || (att.note || voice).err ? '' : ' info')} id="qHint" role="status">{noQ ? '질문을 입력해 주세요.' : blocked || (att.note || voice).text}</p>
            <ChatSets deps={[tpl.id, model]} now={model}>{(done) => (<>
              <button type="button" className="tplBtn" id="tplBtn" aria-haspopup="dialog" onClick={() => { done(); setTplOpen(true); }}><span>템플릿: {tpl.name}</span>{DOWN}</button>
              <Combo opts={MODEL_NAMES.map((m) => ({ v: m, t: m }))} value={model} onChange={setModel} label="모델" />
              <span className="fsz"><Slide id="chatFs" text="글자 크기" unit="px" min="12" max="22" value={chatFs} onSlide={setChatFs} /></span>
            </>)}</ChatSets>
          </form>
        </section>
        <div className="bar" id="chatbar">
          <button className="x" id="chatFold" aria-label={folded ? '채팅 펴기' : '채팅 접기'} title={folded ? '채팅 펴기' : '채팅 접기'} aria-expanded={!folded} onMouseDown={noFocus}
            onClick={() => { setChatMin(!folded); if (!folded) setMapOpen(true); }}>{CHAT_PANEL}</button>
        </div>
        {!mapOpen && toast && <div className={toast.err ? 'toast err' : 'toast'} id="toast" role="status">{toast.text}</div>}
      </div>
      {tplOpen && <TemplateBox value={tpl.id} onPick={setTpl} onClose={() => setTplOpen(false)} />}
      {menu && (
        <Pop x={menu.x} y={menu.y} onClose={closeMenu} id="nodeMenu" role="menu">
          {menu.spot
            ? <button role="menuitem" id="makeNode" onClick={() => { const { spot } = menu; setMenu(null); newNote(spot); }}>노드 생성</button>
            : menu.tree
            ? (<>
              {menu.tree.every((k) => k[0] === 'n') && <button role="menuitem" id="groupTree" onClick={() => { const ids = idsOf(menu.tree); setMenu(null); setMaking({ ids }); }}>그룹 지정</button>}
              <button role="menuitem" id="dropPicked" className="danger" onClick={async () => { const keys = menu.tree; setMenu(null); await dropTree(keys); }}>선택한 {menu.tree.length}개 삭제</button>
            </>)
            : menu.group
            ? (<>
              <button role="menuitem" id="newSubgroup" onClick={() => { setMaking({ parent: menu.group }); setMenu(null); }}>새 하위 그룹</button>
              <button role="menuitem" id="renameGroup" onClick={() => { setRenaming(menu.group); setMenu(null); }}>그룹 이름 수정</button>
              <button role="menuitem" id="dropGroup" className="danger" onClick={async () => { const name = menu.group; setMenu(null); await dropGroup(name); }}>그룹 삭제</button>
            </>)
            : menu.blank
            ? <button role="menuitem" id="newGroup" onClick={() => { setMenu(null); setMaking({ parent: '' }); }}>새 그룹</button>
            : menu.chat
            ? <button role="menuitem" className="danger" disabled={waiting(menu.chat.id)} onClick={() => { setDrop({ chat: menu.chat }); setMenu(null); }}>삭제하기</button>
            : menu.link
            ? (<>
              {!menu.link.data.algo && <button role="menuitem" onClick={() => { setNaming({ x: menu.x, y: menu.y, source: menu.link.source, target: menu.link.target, name: menu.link.name || '' }); setMenu(null); }}>이름 바꾸기</button>}
              <button role="menuitem" onClick={async () => { setMenu(null); await cut([menu.link]); }}>연결 끊기</button>
            </>)
            : (<>
              <button role="menuitem" id="localView" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => { showLocal(menu.node, 1); setMenu(null); }}>주변만 보기</button>
              <button role="menuitem" id="practiceStart" disabled={live || family(menu.node).length < 2} onClick={() => { begin(menu.node, family(menu.node).slice(1)); setMenu(null); }}>가리고 떠올리기</button>
              <button role="menuitem" disabled={hidden(menu.node)} onClick={() => { setGroup({ x: menu.x, y: menu.y, node: menu.node, text: titleOf(menu.node) }); setMenu(null); }}>주제 수정</button>
              <button role="menuitem" id="conceptToggle" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => {
                const on = !byId.get(menu.node)?.concept;
                setMenu(null); setConcept([menu.node], on, on ? '개념 노드로 지정했어' : '개념 노드를 해제했어');
              }}>{byId.get(menu.node)?.concept ? '개념 해제' : '개념 지정'}</button>
              <button role="menuitem" id="pullNode" disabled={live} title={live ? '떠올리는 중에는 할 수 없어요' : undefined} onClick={() => { pull(menu.node); setMenu(null); }}>당기기</button>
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
            await api.rename(group.node, text); await load();
          }}>
            <label className="f">주제<input name="text" defaultValue={group.text} required pattern=".*\S.*" autoComplete="off" /></label>
            <button className="btn pri">확인</button>
          </form>
        </Pop>
      )}
      {typing && (
        <Pop x={typing.x} y={typing.y} onClose={closeTyping} id="linkType" role="menu">
          <p>「{hidden(typing.source) ? '?' : titleOf(typing.source)}」 → 「{hidden(typing.target) ? '?' : titleOf(typing.target)}」<br />어떤 선으로 이을까? (상하위는 앞이 상)
            {typing.exists && <><br />이미 이어져 있어. 고르면 새 선으로 바뀌어</>}</p>
          {LINE_KINDS.map(([kind, text]) => <button key={kind} role="menuitem" data-kind={kind} onClick={() => addLine(kind)}><Sample kind={kind} />{text}</button>)}
          <button role="menuitem" onClick={closeTyping}>취소</button>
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
      {choice && <ChoiceDialog {...choice} />}
      {dropping && <DropDialog title={`지식 ${dropping.length}개를 삭제할까요?`} note="앱을 끄기 전까지 ⌘/Ctrl+Z로 되돌릴 수 있어요. 남는 연관 지식은 앞 지식에 이어져요. 채팅 내용은 남아요."
        onDrop={() => removeNodes(dropping, `지식 ${dropping.length}개를 지웠어요 · ⌘Z로 되돌리기`)} onClose={() => setDropping(false)} />}
      {moving && (() => {
        const mine = new Set(family(moving.node));
        return (
          <Pop key={moving.node} x={moving.x} y={moving.y} onClose={closeMoving}>
            <PickNode id="reparentForm" others={map.nodes.filter((n) => !mine.has(n.id))} note="고른 지식의 연관 지식으로 옮겨요. 이 지식에 딸린 연관 지식도 함께 가요." ok="바꾸기" top="연관 없이 두기" fail={ERR_MOVE} onClose={closeMoving}
              run={async (to) => { await api.reparent(moving.node, to); closeMoving(); await load(); }} />
          </Pop>
        );
      })()}
      {searching && <SearchBox text={find} onSearch={runSearch} onPick={pickFound} onClose={() => setSearching(false)} />}
      {renaming && <GroupDialog rename={renaming} taken={(name) => name !== renaming && up.has(name)} onMake={(name) => renameGroup(renaming, name)} onClose={() => setRenaming(null)} />}
      {making && <GroupDialog parent={making.ids ? sameGroup(making.ids) : making.parent} count={making.ids?.length} taken={(name) => up.has(name)}
        onMake={(name) => (making.ids ? assignGroup(making.ids, name) : makeGroup(making.parent, name))} onClose={() => setMaking(null)} />}
      {importing && <ImportDialog files={importing.files} skipped={importing.skipped} up={up} onImport={importMd} onClose={() => setImporting(null)} />}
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
createRoot(document.getElementById('root')).render(nodeId ? <NodePage id={nodeId} practicing={params.has('practice')} /> : <ReactFlowProvider><App /></ReactFlowProvider>);
