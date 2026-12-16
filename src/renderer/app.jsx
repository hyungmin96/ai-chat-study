import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ReactFlow, ReactFlowProvider, ConnectionMode, useNodesState, useReactFlow, ViewportPortal, useViewportStore, useConnectionStore, useOptionsStore } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './app.css';
import MODELS from '../models';
import TEMPLATES from '../templates';
import Md from './md';
import Mic from './mic';
import { useAttachments, blockReason, Atts, AttachButtons } from './attach';
import { api, useStored, MODEL_NAMES, UNFILTERED, NO_WIKI, LOOP_ERR, reducedMotion, LINE_KINDS, ERR_SAVE, TRASH, ERR_ASK, FIND, clamp, PANEL, PLUS, noFocus, NODES, MORE, XI, EXAMPLES, RELATE, GEAR, FILTER, LEGEND, bookIcon, ERR_GRADE, icon, DOWN, CHAT_PANEL, ERR_MOVE } from './shared';
import { NARROW, RAIL, columns, MAP_MIN, PANEL_MIN, CHAT_MIN, PEEK_MIN, Tree, ChatSets } from './tree';
import { neighbours, algoPairs, lineKinds, within, membersOf, paint, GROUP_COLORS, NO_GROUP, pale, layout, dotRadius, frame, subsOf, chain, roomsOf, scatterSpots, bounds, FRAME, MIN_ZOOM, groupsUnder, D, overlap, PUSH_GAP, apart, settle, PUSH_REACH, dotScale, respread, clusterSpots, pullSpots, spots, crosses, meanSpot, unpile, merge, lookOf } from './graph';
import { stacked, RELAID, Divider, nodeTypes, edgeTypes, PullLine, Scale, Covered, Folded, Mini, Arrows, Sample, Slide, Zoom, SelBar } from './canvas';
import { saveAt, titled, byTurn, Typing, Combo } from './widgets';
import { isDraft, RecCard, NodePanel, FloatWin, NodePage } from './panel';
import { TemplateBox, Pop, ChoiceDialog, DropDialog, PickNode, SearchBox, GroupDialog, DeleteDialog } from './dialogs';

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
  useEffect(() => { if (!mapOpen) { finishSim(); stopGlide(); setTuning(false); setChatMin(false); setRun(null); setPicked([]); setLocal(null); setEdgeSel(null); setTreeSel([]); setSheet(null); setTyping(null); setFocused(null); setPanelFolded(false); setPanes([]); setReady(false); setAim(null); setRec(null); setRecFor(null); placed.current = false; piled.current = {}; } }, [mapOpen]);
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
  const [panes, setPanes] = useState([]);
  const [act, setAct] = useState(0);
  const [ptabs, setPtabs] = useState([]);
  const addTab = useRef(false), prevPanel = useRef(null);
  const zTop = useRef(6);
  const [winZ, setWinZ] = useState(6);
  const winAt = useRef(null);
  const wins = panes.flatMap((p) => p.tabs.map((id) => ({ id })));
  const actIdx = Math.min(act, panes.length - 1);
  const curId = panes[actIdx]?.cur;
  const raise = () => { if (winZ !== zTop.current) setWinZ(++zTop.current); };
  const floatNode = (id) => {
    if (!panes.length) { const r = mapRef.current.getBoundingClientRect(); winAt.current = { x: r.left + 40, y: r.top + 50 }; setWinZ(++zTop.current); setAct(0); setPanes([{ tabs: [id], cur: id }]); return; }
    raise();
    const at = panes.findIndex((p) => p.tabs.includes(id));
    const i = at < 0 ? actIdx : at;
    setAct(i);
    setPanes(panes.map((p, k) => (k === i ? { tabs: p.tabs.includes(id) ? p.tabs : [...p.tabs, id], cur: id } : p)));
  };
  const pickTab = (i, id) => { setAct(i); setPanes((ps) => ps.map((p, k) => (k === i ? { ...p, cur: id } : p))); };
  const untab = (ps, id) => ps.map((p) => {
    const at = p.tabs.indexOf(id);
    if (at < 0) return p;
    const tabs = p.tabs.filter((x) => x !== id);
    return { tabs, cur: p.cur === id ? tabs[Math.min(at, tabs.length - 1)] : p.cur };
  });
  const closeWin = (id) => setPanes((ps) => untab(ps, id).filter((p) => p.tabs.length));
  const moveTab = (id, to) => setPanes((ps) => {
    if (to >= ps.length && ps.length >= 4) return ps;
    const out = untab(ps, id);
    if (to >= ps.length) out.push({ tabs: [id], cur: id });
    else out[to] = { tabs: [...out[to].tabs, id], cur: id };
    const kept = out.filter((p) => p.tabs.length);
    setAct(kept.findIndex((p) => p.cur === id));
    return kept;
  });
  useEffect(() => { api.tabsOpen(panes.length > 0); }, [panes.length]);
  useEffect(() => {
    const prev = prevPanel.current, add = addTab.current;
    prevPanel.current = panel; addTab.current = false;
    if (!panel || isDraft(panel)) { setPtabs([]); return; }
    setPtabs((t) => {
      if (t.includes(panel)) return t;
      if (add) return [...t, panel];
      const at = t.indexOf(prev);
      return at < 0 ? [panel] : t.map((x, k) => (k === at ? panel : x));
    });
  }, [panel]);
  const closePanelTab = async (id) => {
    const at = ptabs.indexOf(id), rest = ptabs.filter((x) => x !== id);
    if (id !== panel) { setPtabs(rest); return; }
    const next = rest[Math.min(at, rest.length - 1)];
    if (await showPanel(next ?? null)) setPtabs(rest);
  };
  useEffect(() => api.onCloseTab(() => { if (curId) closeWin(curId); }), [curId]);
  const showPanel = async (id) => { if (leave.current && !(await leave.current(true))) return false; setPanel(id); setPanelFolded(false); return true; };
  const foldPanel = async () => { if (!panelFolded && leave.current && !(await leave.current())) return; setPanelFolded(!panelFolded); };
  const closeMap = async () => { if (!leave.current || await leave.current()) setMapOpen(false); };
  useEffect(() => { if (live) { showPanel(null); setPanes([]); } }, [live]);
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
  const tint = useMemo(() => {
    const root = new Map();
    const find = (id) => { while (root.has(id) && root.get(id) !== id) id = root.get(id); return id; };
    (map?.links || []).forEach((l) => { root.set(find(l.source), find(l.target)); if (!root.has(l.target)) root.set(l.target, l.target); });
    const sets = new Map();
    root.forEach((_, id) => { const r = find(id); sets.set(r, [...(sets.get(r) || []), id]); });
    const out = new Map();
    [...sets.values()].sort((a, b) => b.length - a.length).forEach((ids, i) => ids.forEach((id) => out.set(id, GROUP_COLORS[i % GROUP_COLORS.length])));
    return out;
  }, [map]);
  const fillOf = (id) => { const label = byId.get(id)?.label; return label ? pale(colorOf(label)) : tint.has(id) ? pale(tint.get(id)) : NO_GROUP; };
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
      swap(v, wait.id, add(...r.relatedIds.map((id) => ({ t: 'old', node: id })), { t: 'ai', model: used, text: r.answer, q: text, at: r.at, tokens: r.tokens, r, saved: false }));
      loadRecent();
    } catch {
      swap(v, wait.id, add({ t: 'err' }));
      patch(v, me.id, { files: [] }); att.setList((l) => [...sending, ...l]); // 첨부는 입력창으로 돌려 다시 보낼 수 있게
    }
    off();
    setBusy(false);
  }

  async function keep(v, x) {
    patch(v, x.id, { saving: true, fail: false });
    const to = { mode: 'new', title: x.r.title || x.q.replace(/\s+/g, ' ').trim().slice(0, 20), children: [] };
    const place = await saveAt({ ...to, question: x.q, answer: x.r.answer, situation: x.r.situation, folder: x.r.folder }).catch(() => false);
    patch(v, x.id, { saving: false, saved: !!place, fail: !place });
    if (!place) return;
    spark(place); await load(); if (autoRec && mapOpen && place.mode !== 'append') startRec(place.id);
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
    setPicked([]); select(id);
    if (panel && !isDraft(panel) && !panelFolded) { addTab.current = true; showPanel(id).then((ok) => { if (!ok) addTab.current = false; }); return; }
    floatNode(id);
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
    if (depthOf(parent) + 1 > MAX_DEPTH) return say(`그룹은 ${MAX_DEPTH}단계까지 만들 수 있어요`, true);
    try { await api.batch([['addGroup', name, parent]], `「${name}」 그룹 만들기`); }
    catch { return say('그룹을 만들지 못했어요. 지도를 확인해 주세요.', true); }
    await load();
    say(`「${name}」 그룹을 만들었어요. 노드를 끌어다 놓아요`);
  }
  const depthOf = (g) => (g ? chain(up, g).length : 0);
  const heightOf = (g) => Math.max(...groupsUnder(up, g).map(depthOf)) - depthOf(g) + 1;
  const sameGroup = (ids) => { const label = byId.get(ids[0])?.label; return label && ids.every((id) => byId.get(id)?.label === label) ? label : ''; };
  async function assignGroup(ids, name) {
    setMaking(null);
    if (!name) return;
    const labels = [...new Set(ids.map((id) => byId.get(id)?.label || '').filter(Boolean))];
    const tops = labels.filter((g) => !labels.some((o) => o !== g && chain(up, g).includes(o)));
    const loose = ids.filter((id) => !byId.get(id)?.label);
    const nests = !sameGroup(ids) && tops.length > 0 && tops.length + (loose.length ? 1 : 0) > 1;
    const parents = [...new Set(tops.map((g) => up.get(g) || ''))];
    const parent = nests ? (parents.length === 1 ? parents[0] : '') : sameGroup(ids);
    if (depthOf(parent) + 1 + (nests ? Math.max(...tops.map(heightOf)) : 0) > MAX_DEPTH) return say(`그룹은 ${MAX_DEPTH}단계까지 만들 수 있어요`, true);
    choose([]);
    const calls = nests ? [['addGroup', name, parent], ['nest', tops, name], ...(loose.length ? [['label', loose, name]] : [])] : [['addGroup', name, parent], ['label', ids, name]];
    try { await api.batch(calls, `「${name}」 그룹 지정`); }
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
      if (e.key === 'Escape' && wins.length && !pending && !sheet) { e.preventDefault(); e.stopPropagation(); closeWin(curId); return; }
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
  async function removeAllChats() {
    for (const c of recent.filter((c) => !waiting(c.id))) await removeChat(c.id);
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
    if (movedGroups.some((g) => depthOf(to) + heightOf(g) > MAX_DEPTH)) return say(`그룹은 ${MAX_DEPTH}단계까지 만들 수 있어요`, true);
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
  useEffect(() => { if (map) setPanes((ps) => (ps.every((p) => p.tabs.every((id) => byId.has(id))) ? ps : ps.map((p) => {
    const tabs = p.tabs.filter((id) => byId.has(id));
    return { tabs, cur: tabs.includes(p.cur) ? p.cur : tabs.at(-1) };
  }).filter((p) => p.tabs.length))); }, [map]);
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
            {!x.saved && x.r && <button className="x keepBtn" aria-label="지식으로 저장" title="노드 만들기" disabled={x.saving} onClick={() => keep(v, x)}>{PLUS}</button>}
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
        <div className="cap">최근 대화{recent.length > 0 && <button className="x clearAll" aria-label="채팅 전체 삭제" title="채팅 전체 삭제" onMouseDown={noFocus} onClick={() => setDrop({ all: true })}>{TRASH}</button>}</div>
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
        {peeking && <NodePanel key={panel} id={panel} map={map} tabs={ptabs} onPick={(id) => id !== panel && showPanel(id)} onCloseTab={closePanelTab} onCloseAll={() => showPanel(null)} leave={leave} folded={panelFolded} onFold={foldPanel} onWiki={goWiki}
          onWindow={async () => { const id = panel; if (await showPanel(null)) { if (mapOpen) floatNode(id); else api.openNode(id, false); } }} onClose={() => showPanel(null)} onChanged={load}
          onSaved={() => say('저장했어요')} onBorn={(id) => { if (autoRec) startRec(id); }} onCreate={addNote} onCreateNow={(value) => api.saveNow('createNode', { ...value, ...draftAt.current, memo: true })} />}
        {mapOpen && curId && <FloatWin key="tabs" panes={panes} at={winAt.current} z={winZ} map={map} onAct={setAct} onPick={pickTab} onFront={raise} onCloseTab={closeWin}
          onCloseAll={() => setPanes([])} onMove={moveTab} onDock={dock} onWiki={goWikiFloat} onChanged={load} onSaved={() => say('저장했어요')} />}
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
              {depthOf(menu.group) < MAX_DEPTH && <button role="menuitem" id="newSubgroup" onClick={() => { setMaking({ parent: menu.group }); setMenu(null); }}>새 하위 그룹</button>}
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
      {del && <DeleteDialog key={del.id} node={del} onDelete={removeNode} onClose={() => setDel(null)} />}
      {drop && (drop.all
        ? <DropDialog key="all" title="채팅을 모두 지울까요?"
            note="모든 대화 기록을 지워요. 지도에 저장한 문답은 지식에서도 빼고, 문답이 남지 않은 지식은 지도에서 지워요. 답을 받는 중인 채팅은 남겨요. 되돌릴 수 없어요."
            onDrop={removeAllChats} onClose={() => setDrop(null)} />
        : drop.chat
        ? <DropDialog key={drop.chat.id} title={`「${drop.chat.title}」 채팅을 지울까요?`}
            note="대화 기록을 지워요. 지도에 저장한 문답은 지식에서도 빼고, 문답이 남지 않은 지식은 지도에서 지워요. 되돌릴 수 없어요."
            onDrop={() => removeChat(drop.chat.id)} onClose={() => setDrop(null)} />
        : <DropDialog key={drop.id} title="이 질문과 답을 지울까요?"
            note="화면과 대화 기록에서 지워요. 지도에 저장한 문답이면 지식에서도 빼고, 문답이 남지 않은 지식은 지도에서 지워요. 되돌릴 수 없어요."
            onDrop={() => removeTurn(drop)} onClose={() => setDrop(null)} />)}
    </div>
  );
}
const MAX_DEPTH = 3;
const params = new URLSearchParams(location.search);
const nodeId = params.get('node');
createRoot(document.getElementById('root')).render(nodeId ? <NodePage id={nodeId} practicing={params.has('practice')} /> : <ReactFlowProvider><App /></ReactFlowProvider>);
