

// <layout>
// 가운데에서 사방으로: 만든 순서대로 빈 자리를 잡아, 새 지식이 생겨도 같은 덩어리의 기존 지식은 움직이지 않는다
export const D = 104; // 지식 원의 지름
const W = D + 26, H = D + 26, GAP = D + 120, RADIUS = D * 1.75;
const ROOT_DIRS = [200, 340, 90, 160, 20, 270, 230, 310, 130, 50];
const TURNS = [0, 40, -40, 80, -80];
const isMoved = (n) => n.x != null && n.y != null;
export function layout(nodes) {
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
export function settle(nodes, want, keep) {
  for (;;) {
    const next = layout(nodes.map((n) => ({ ...n, ...keep.get(n.id) })));
    const off = nodes.filter((n) => next[n.id].x !== want[n.id].x || next[n.id].y !== want[n.id].y);
    if (!off.length) return keep;
    off.forEach((n) => keep.set(n.id, want[n.id]));
  }
}
// 지식들의 중심을 감싸는 상자
export const bounds = (ids, pos, pad = 0) => {
  const xs = ids.map((i) => pos[i].x), ys = ids.map((i) => pos[i].y);
  return { l: Math.min(...xs) - pad, r: Math.max(...xs) + pad, t: Math.min(...ys) - pad, b: Math.max(...ys) + pad };
};
export const FRAME = D / 2 + 20; // 그룹 테두리와 지식 중심의 거리
// 그룹 트리. up: 그룹 이름 → 상위 그룹 이름(가장 바깥은 '')
export const subsOf = (up, name) => [...up.keys()].filter((g) => up.get(g) === name);
export const membersOf = (nodes, up, name) => nodes.filter((n) => n.label === name).map((n) => n.id).concat(subsOf(up, name).flatMap((g) => membersOf(nodes, up, g)));
// 하위 그룹 테두리를 감쌀 때의 여백(위는 하위 그룹 이름 자리)
const grow = (f) => ({ l: f.l - 20, t: f.t - 44, r: f.r + 20, b: f.b + 20 });
export function frame(nodes, up, pos, name) {
  const rs = nodes.filter((n) => n.label === name).map((n) => bounds([n.id], pos, FRAME))
    .concat(subsOf(up, name).map((g) => { const f = frame(nodes, up, pos, g); return f && grow(f); }).filter(Boolean));
  return rs.length ? { l: Math.min(...rs.map((r) => r.l)), t: Math.min(...rs.map((r) => r.t)), r: Math.max(...rs.map((r) => r.r)), b: Math.max(...rs.map((r) => r.b)) } : null;
}
export const groupsUnder = (up, name) => [name, ...subsOf(up, name).flatMap((g) => groupsUnder(up, g))];
export const PUSH_GAP = 30, PUSH_REACH = 80;
export const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const overlap = (p, r, q, s) => {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
  return { depth: r + s - d, x: dx / d, y: dy / d };
};
export function scatterSpots(nodes, pos, radius) {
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
export function respread(dots, ties, ratio, repel, dist) {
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
export const meanSpot = (list) => ({ x: list.reduce((sum, p) => sum + p.x, 0) / list.length, y: list.reduce((sum, p) => sum + p.y, 0) / list.length });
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
export function clusterSpots(dots, up) {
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
export function algoPairs(nodes) {
  const tagged = nodes.filter((n) => n.tags);
  return tagged.flatMap((a, i) => tagged.slice(i + 1).filter((b) => a.tags.filter((t) => b.tags.includes(t)).length >= 2).map((b) => ({ source: a.id, target: b.id })));
}
export function neighbours(ties) {
  const out = new Map();
  const tie = (a, b) => out.set(a, (out.get(a) || new Set()).add(b));
  ties.forEach((e) => { tie(e.source, e.target); tie(e.target, e.source); });
  return out;
}
export function spots(taken, n, x0, y0) {
  const out = [], cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  for (let i = 0; out.length < n; i++) {
    const p = { x: x0 + (i % cols) * (D + 40), y: y0 + Math.floor(i / cols) * (D + 40) };
    if (![...taken, ...out].some((q) => apart(p, q) < D + 16)) out.push(p);
  }
  return out;
}
export const MIN_ZOOM = 0.05;
export const dotRadius = (links) => 7.8 * (1 + Math.min(2, 0.25 * links));
export const GROUP_COLORS = ['#a3d4b4', '#aac4ee', '#d3b8ee', '#ecd69c', '#9ddede', '#eeb3ca', '#f0bfa0', '#c6de9c', '#bcbcf2', '#e8a9a9'];
export const NO_GROUP = '#dcdcdc';
export function paint(saved, names) {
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
export const pale = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.65 + 255 * 0.35).toString(16).padStart(2, '0')).join('');
const DOT_ZOOM = 0.8;
const SIZE_ZOOM = 0.3;
const baseDot = (zoom) => Math.sqrt(Math.max(1, DOT_ZOOM / zoom));
const baseWant = (zoom) => 1.2 * 1.4 * Math.max(baseDot(zoom), 2 * baseDot(0.2) * (0.2 / zoom) ** 0.79);
const BASE_D = 2 * dotRadius(0);
export const ramp = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));
const baseSmall = (zoom) => {
  if (zoom >= 0.7) return 1e6;
  const px = zoom >= 0.3 ? 10 + (BASE_D * baseWant(0.7) * 0.7 - 10) * ramp(zoom, 0.3, 0.7) : 8 + 2 * ramp(zoom, 0.1, 0.3);
  return px / (BASE_D * zoom);
};
const baseFloor = (zoom) => (zoom >= 0.7 ? 0 : Math.min(baseSmall(zoom), 10 / (BASE_D * zoom)));
const FAR = 0.4;
const farZoom = (zoom) => Math.max(zoom, Math.min(2 * zoom, FAR));
const sizeShift = (fn) => (zoom) => SIZE_ZOOM * fn(SIZE_ZOOM * farZoom(zoom));
export const dotScale = sizeShift(baseDot);
export const wantScale = sizeShift(baseWant);
export const smallScale = sizeShift(baseSmall);
export const floorScale = sizeShift(baseFloor);
export const fitScale = (zoom, room) => Math.max(Math.min(smallScale(zoom), Math.max(dotScale(zoom), Math.min(wantScale(zoom), room))), floorScale(zoom));
export const hubWidth = (zoom) => BASE_D * Math.min(wantScale(zoom), smallScale(zoom)) * (3 - 1.5 * ramp(SIZE_ZOOM * zoom, 0.3, 0.7));
export const headScale = (zoom, room) => Math.min(1, Math.max(dotScale(zoom) * zoom, Math.min(wantScale(zoom), room) * zoom * SIZE_ZOOM / wantScale(1 / SIZE_ZOOM)));
export const roomsOf = (dots) => {
  const out = new Map(dots.map((p) => [p.id, 1e6]));
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
    const a = dots[i], b = dots[j], room = apart(a, b) / (a.r + b.r);
    if (room < out.get(a.id)) out.set(a.id, room);
    if (room < out.get(b.id)) out.set(b.id, room);
  }
  return out;
};
export const chain = (up, name) => { const out = []; for (let g = name; up.has(g); g = up.get(g)) out.unshift(g); return out; };
export function unpile(circles) {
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
export function lineKinds(links) {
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
export function lookOf(list, keyOf) {
  const top = list.filter((w) => !w.under);
  const kind = top.every((w) => w.draw === top[0].draw) ? top[0].draw : 'mix';
  const from = keyOf(top[0].source);
  const aimed = (kind === 'tier' || kind === 'flow' || kind === 'solve') && top.every((w) => keyOf(w.source) === from && !(kind === 'flow' && w.two));
  return { kind, aimed };
}
export function merge(wires, keyOf) {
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
export function within(adj, id, depth) {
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
export function pullSpots(nodes, up, pos, links, id) {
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
export function crosses(path, r) {
  const m = path.getScreenCTM();
  const a = path.getPointAtLength(0).matrixTransform(m), b = path.getPointAtLength(path.getTotalLength()).matrixTransform(m);
  let from = 0, to = 1;
  for (const [p, q] of [[a.x - b.x, a.x - r.left], [b.x - a.x, r.right - a.x], [a.y - b.y, a.y - r.top], [b.y - a.y, r.bottom - a.y]]) {
    if (!p) { if (q < 0) return false; } else if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p);
  }
  return from <= to;
}
