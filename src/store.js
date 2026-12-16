// 지식 저장소: 문답 기록은 추가 전용(UPDATE·DELETE는 트리거가 거부한다). 나누기·덧대기·수정도 원본 행은 두고 이동·수정 기록만 더한다.
// 예외는 사용자가 확인한 삭제(지식 remove, 채팅 문답 removeTurn)와 사용자가 고친 지식 제목(rename), 앱이 켜 있는 동안의 되돌리기(undo)뿐이다.
// 지도 모양(looks)과 연결선(links)은 고칠 수 있는 값이다.
const Database = require('better-sqlite3');
const { randomUUID } = require('node:crypto');

const TABLES = ['nodes', 'entries', 'moves', 'reparents', 'merges', 'grades', 'node_grades', 'edits'];
const TRIGGERS = TABLES.map((t) => ['update', 'delete'].map((op) =>
  `create trigger if not exists ${t}_no_${op} before ${op} on ${t} begin select raise(abort, 'append-only'); end;`).join('\n')).join('\n');
const UNLOCK = TABLES.map((t) => `drop trigger ${t}_no_update; drop trigger ${t}_no_delete;`).join('');
const TRACKED = [...TABLES, 'deletions', 'looks', 'group_parents', 'links', 'algo_cuts']; // 되돌리기가 기록하는 표
const SIDES = ['t', 'r', 'b', 'l'];
const SCHEMA = `
create table if not exists nodes(id text primary key, title text not null, parent_id text references nodes(id), created_at text not null);
create table if not exists entries(id integer primary key autoincrement, node_id text not null references nodes(id), question text not null, answer text not null, situation text not null, created_at text not null);
create table if not exists moves(id integer primary key autoincrement, entry_id integer not null references entries(id), from_node text not null references nodes(id), to_node text not null references nodes(id), created_at text not null);
create table if not exists reparents(id integer primary key autoincrement, node_id text not null references nodes(id), parent_id text references nodes(id), created_at text not null);
create table if not exists merges(from_node text primary key references nodes(id), into_node text not null references nodes(id), created_at text not null);
create table if not exists grades(id integer primary key autoincrement, entry_id integer not null references entries(id), result text not null, created_at text not null);
create table if not exists node_grades(id integer primary key autoincrement, node_id text not null references nodes(id), result text not null, created_at text not null);
create table if not exists edits(id integer primary key autoincrement, entry_id integer not null references entries(id), question text not null, answer text not null, created_at text not null);
create table if not exists deletions(node_id text primary key references nodes(id), created_at text not null);
create table if not exists looks(node_id text primary key references nodes(id), x real, y real, z integer, label text);
create table if not exists group_parents(name text primary key, parent text not null);
create table if not exists links(source text not null references nodes(id), target text not null references nodes(id), source_side text not null, target_side text not null, primary key(source, target));
create table if not exists algo_cuts(a text not null, b text not null, primary key(a, b));
create table if not exists vault_files(node_id text primary key, path text not null, body text not null);
create table if not exists imports(source text primary key, node_id text not null);
${TRIGGERS}
drop view if exists current_nodes;
create view current_nodes as select n.rowid as ord, n.id, n.title,
  case when exists(select 1 from reparents r where r.node_id = n.id)
    then (select r.parent_id from reparents r where r.node_id = n.id order by r.id desc limit 1) else n.parent_id end as parent_id
  from nodes n where n.id not in (select from_node from merges) and n.id not in (select node_id from deletions);
drop view if exists current_entries;
create view current_entries as select e.id, coalesce(m.to_node, e.node_id) as node_id,
  coalesce(d.question, e.question) as question, coalesce(d.answer, e.answer) as answer, e.situation, e.created_at,
  m.from_node, coalesce(m.created_at, e.created_at) as placed_at, coalesce(m.id, 0) as move_id
  from entries e left join moves m on m.id = (select max(id) from moves where entry_id = e.id)
  left join edits d on d.id = (select max(id) from edits where entry_id = e.id);
`;
const KINDS = ['tier', 'flow', 'rel', 'vs', 'solve'];
const LOOPS = `with recursive tier(source, target) as (
    select l.source, l.target from links l left join links r on r.source = l.target and r.target = l.source
    where case when r.source is null then l.kind = 'tier' else l.name is null and r.name is null and l.rowid > r.rowid end
      and not (l.source in (@a, @b) and l.target in (@a, @b))),
  below(id) as (select @b union select t.target from tier t join below on t.source = below.id)
  select 1 from below where id = @a`;
const ORDER = 'placed_at, move_id, e.id'; // 노드 안 순서: 그 노드에 붙은 순
// 문답의 마지막 점검 결과(know | unsure | null)
const GRADE = '(select result from grades g where g.entry_id = e.id order by g.id desc limit 1)';

// 노드에 마우스를 올리면 보이는 요약: 마크다운 기호·코드·이미지·표를 뺀 앞 3줄
const excerpt = (md) => md
  .replace(/```[\s\S]*?(```|$)/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '')
  .split('\n').map((l) => l.replace(/^\s*(#+|>|[-*+]|\d+\.)\s+/, '').trim()).filter((l) => l && !l.startsWith('|') && !/^[-:\s]+$/.test(l)) // 표·구분선은 뺀다
  .slice(0, 3).join('\n').slice(0, 200);

// 복습 예정일(회차 18). events는 시간순 {day, target, result}. 점검한 날의 끝에 대상별 마지막 결과 중 하나라도 헷갈려면
// 다음 날(간격은 처음부터), 아니면 예정일이 된 뒤의 날만 다음 간격으로 올린다
const STEPS = [3, 7, 14, 30];
const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function dueDay(events) {
  const last = new Map();
  let streak = 0, due = null;
  events.forEach((e, i) => {
    last.set(e.target, e.result);
    if (events[i + 1]?.day === e.day) return;
    if ([...last.values()].includes('unsure')) { streak = 0; due = addDays(e.day, 1); }
    else if (!due || e.day >= due) due = addDays(e.day, STEPS[Math.min(streak++, STEPS.length - 1)]);
  });
  return due;
}

const tagsOf = (text) => [...new Set([...text.matchAll(/^\s*- +알고리즘:(.*)$/gm)].flatMap((m) => m[1].split(',')).map((t) => t.trim()).filter(Boolean)
  .map((t) => (t === '투포인터' ? '투 포인터' : t)))];

function open(file) {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.pragma('secure_delete = ON'); // 지운 내용이 파일의 빈 공간에 남지 않게
  db.exec(SCHEMA);
  // 선의 관계 이름(회차 18). 있던 선은 이름 없이 남는다
  if (!db.prepare('pragma table_info(links)').all().some((c) => c.name === 'name')) db.exec('alter table links add column name text');
  const lacks = (table, column) => !db.prepare(`pragma table_info(${table})`).all().some((c) => c.name === column);
  db.transaction(() => {
    if (lacks('links', 'kind')) db.exec("alter table links add column kind text not null default 'tier'; update links set kind = 'flow' where name is not null");
    if (lacks('looks', 'concept')) db.exec('alter table looks add column concept integer');
  })();
  const registerGroups = () => db.exec(`insert or ignore into group_parents(name, parent) select l.label, '' from current_nodes n join looks l on l.node_id = n.id where l.label <> '' order by n.ord;
    insert or ignore into group_parents(name, parent) select parent, '' from group_parents where parent <> ''`);
  registerGroups();
  const unscattered = () => !db.pragma('user_version', { simple: true });
  if (unscattered() && !db.prepare('select 1 from current_nodes limit 1').get()) db.pragma('user_version = 1');

  // 되돌리기: 지도 작업(step)이 바꾼 행의 반대 SQL을 임시 표에 쌓는다. 지운 내용이 디스크에 남지 않게 메모리에만 두고, 앱을 끄면 사라진다
  let step = null, count = 0;
  const steps = []; // 되돌릴 수 있는 작업 {step, op, label}
  db.pragma('temp_store = MEMORY');
  db.function('undo_step', () => step);
  db.exec('create temp table undo_log(step integer not null, sql text not null)');
  TRACKED.forEach((t) => {
    const cols = db.prepare(`pragma table_info(${t})`).all().map((c) => c.name);
    const log = (op, sql, when = '') => db.exec(`create temp trigger undo_${t}_${op} after ${op} on main.${t} when undo_step() is not null ${when}
      begin insert into undo_log values (undo_step(), ${sql}); end`);
    log('insert', `'delete from ${t} where rowid = ' || new.rowid`);
    log('update', `'update ${t} set ${cols.map((c) => `${c} = ' || quote(old.${c}) || '`).join(', ')} where rowid = ' || old.rowid`,
      `and (${cols.map((c) => `old.${c} is not new.${c}`).join(' or ')})`);
    log('delete', `'insert into ${t}(rowid, ${cols}) values (' || old.rowid || ', ' || ${cols.map((c) => `quote(old.${c})`).join(" || ', ' || ")} || ')'`);
  });
  const forgetUndo = () => { steps.length = 0; db.exec('delete from undo_log'); };

  const getNode = (nodeId) => db.prepare('select id, title, parent_id as parentId from current_nodes where id = ?').get(String(nodeId));
  const hasNode = (id) => !!getNode(id);
  const mustNode = (id) => { const n = getNode(id); if (!n) throw new Error(`no such node: ${id}`); return n; };

  // 지식별 점검 사건(지금 가진 문답 + 제목, 컴퓨터의 날짜). 제목의 target은 0(문답 id는 1부터)
  function checks() {
    const rows = db.prepare(`select node_id, date(created_at, 'localtime') as day, target, result from (
      select e.node_id, g.created_at, g.id, g.entry_id as target, g.result from grades g join current_entries e on e.id = g.entry_id
      union all select node_id, created_at, id, 0, result from node_grades) order by created_at, id`).all();
    const by = new Map();
    rows.forEach((r) => by.set(r.node_id, [...(by.get(r.node_id) || []), r]));
    return by;
  }

  // memo: 질문 없는 문답만 가진 지식(직접 만든 메모)
  // due: 복습 예정일, checked: 마지막 점검일, titleUnsure: 제목의 마지막 점검이 헷갈려면 그 날
  function listMap() {
    const by = checks();
    const review = (id) => {
      const events = by.get(id) || [];
      const title = events.filter((e) => e.target === 0).at(-1);
      return { due: dueDay(events), checked: events.at(-1)?.day || null, titleUnsure: title?.result === 'unsure' ? title.day : null };
    };
    const answers = new Map();
    db.prepare("select node_id, answer from current_entries where answer like '%알고리즘:%'").all()
      .forEach((r) => answers.set(r.node_id, `${answers.get(r.node_id) || ''}\n${r.answer}`));
    const nodes = db.prepare(`select n.id, n.title, n.parent_id as parentId, l.x, l.y, l.z, l.label, l.concept,
      (select answer from current_entries e where e.node_id = n.id order by ${ORDER} limit 1) as first,
      (exists(select 1 from current_entries e where e.node_id = n.id) and not exists(select 1 from current_entries e where e.node_id = n.id and e.question <> '')) as memo,
      (select count(*) from current_entries e where e.node_id = n.id) as turns,
      (exists(select 1 from current_entries e where e.node_id = n.id and ${GRADE} = 'unsure')
        or (select result from node_grades g where g.node_id = n.id order by g.id desc limit 1) is 'unsure') as weak
      from current_nodes n left join looks l on l.node_id = n.id order by n.ord`).all().map(({ first, weak, memo, concept, ...n }) => {
        const tags = tagsOf(answers.get(n.id) || '');
        return { ...n, ...review(n.id), weak: !!weak, summary: excerpt(first || ''), ...(memo && { memo: true }), ...(concept && { concept: true }), ...(tags.length && { tags }) };
      });
    const edges = nodes.filter((n) => n.parentId).map((n) => ({ source: n.parentId, target: n.id }));
    const links = db.prepare(`select source, target, source_side as sourceHandle, target_side as targetHandle, name, kind from links
      where source in (select id from current_nodes) and target in (select id from current_nodes) order by rowid`).all();
    const groups = [...groupTree([...nodes.map((n) => n.label), ...parents().keys()])].map(([name, parent]) => ({ name, parent }));
    const algoCuts = db.prepare('select a, b from algo_cuts').all();
    return { nodes, edges, links, groups, algoCuts, ...(unscattered() && { unscattered: true }) };
  }

  const parents = () => new Map(db.prepare('select name, parent from group_parents').all().map((r) => [r.name, r.parent]));
  const groupTree = (labels, up = parents()) => {
    const tree = new Map();
    labels.forEach((label) => { for (let g = label; g && !tree.has(g); g = up.get(g)) tree.set(g, up.get(g) || ''); });
    return tree;
  };
  const liveGroups = () => groupTree([...db.prepare('select l.label from current_nodes n join looks l on l.node_id = n.id order by n.ord').all().map((r) => r.label), ...parents().keys()]);
  const setAbove = (name, parent) => db.prepare('insert into group_parents(name, parent) values (?, ?) on conflict(name) do update set parent = excluded.parent').run(name, parent || '');
  const occupied = () => new Set(groupTree(db.prepare('select l.label from current_nodes n join looks l on l.node_id = n.id').all().map((r) => r.label)).keys());
  // 작업 전에 노드가 있던 그룹이 작업 뒤 하위까지 비면 지운다. 처음부터 빈 새 그룹은 건드리지 않는다
  const sweep = (fn) => (...args) => {
    const before = occupied();
    const result = fn(...args);
    const now = occupied();
    [...before].filter((g) => !now.has(g)).forEach((g) => {
      const parent = db.prepare('select parent from group_parents where name = ?').get(g)?.parent || '';
      db.prepare('update group_parents set parent = ? where parent = ?').run(parent, g);
      db.prepare('delete from group_parents where name = ?').run(g);
    });
    return result;
  };

  // 지식에 붙어 있는 문답. from: 옮겨 온 문답이면 원래 있던 지식의 제목
  const getTimeline = (nodeId) =>
    db.prepare(`select e.id, question, answer, situation, e.created_at as createdAt, nullif(f.title, '') as "from", ${GRADE} as grade
      from current_entries e left join nodes f on f.id = e.from_node where e.node_id = ? order by ${ORDER}`).all(String(nodeId));

  // 분류를 돕도록 AI에 보내는 지식별 최근 질문
  const recentQuestions = (nodeId) => getTimeline(nodeId).map((e) => e.question).filter(Boolean).slice(-5);

  // 제목에 그 말이 든 지식 id(만든 순). instr라서 %·_도 글자 그대로, 영문 대소문자는 무시
  const search = (text) => {
    const q = typeof text === 'string' ? text.trim().toLowerCase() : '';
    if (!q) return [];
    return db.prepare(`select id from current_nodes n where instr(lower(title), @q)
      or exists(select 1 from current_entries e where e.node_id = n.id and (instr(lower(e.question), @q) or instr(lower(e.answer), @q))) order by ord`).all({ q }).map((r) => r.id);
  };

  const addNode = (title, parentId, now) => {
    const id = randomUUID();
    db.prepare('insert into nodes(id, title, parent_id, created_at) values (?, ?, ?, ?)').run(id, title, parentId, now);
    return id;
  };
  // 사용자가 직접 만드는 문답 지식, memo면 질문 없는 메모. 상위·그룹 없이 놓은 자리에 둔다
  const text = (v) => (typeof v === 'string' && v.trim() ? v.trimEnd() : '');
  const createNode = db.transaction(({ memo, title, question, answer, x, y }) => {
    const t = text(title).trim(), q = memo ? '' : text(question), a = text(answer);
    if (!t || !a || (!memo && !q)) throw new Error('missing text');
    const now = new Date().toISOString();
    const id = addNode(t, null, now);
    db.prepare("insert into entries(node_id, question, answer, situation, created_at) values (?, ?, ?, '', ?)").run(id, q, a, now);
    place([{ id, x, y }]);
    return id;
  });
  // 문답 고치기: 원본 행은 두고 수정 기록을 더한다. 메모는 질문 없이 남는다. 달라진 게 없으면 기록하지 않는다
  const editEntry = db.transaction((entryId, { question, answer }) => {
    const old = Number.isInteger(entryId) && db.prepare('select question, answer from current_entries where id = ?').get(entryId);
    if (!old) throw new Error(`no such entry: ${entryId}`);
    const q = old.question ? text(question) : '', a = text(answer);
    if (!a || (old.question && !q)) throw new Error('missing text');
    if (q === old.question.trimEnd() && a === old.answer.trimEnd()) return;
    db.prepare('insert into edits(entry_id, question, answer, created_at) values (?, ?, ?, ?)').run(entryId, q, a, new Date().toISOString());
  });
  // 자기부터 뿌리까지의 id
  const lineage = (id) => { const ids = []; for (let p = id; p; p = getNode(p)?.parentId) ids.push(p); return ids; };
  const move = (entryId, from, to, now) =>
    db.prepare('insert into moves(entry_id, from_node, to_node, created_at) values (?, ?, ?, ?)').run(entryId, from, to, now);
  const reparent = (id, parentId, now) =>
    db.prepare('insert into reparents(node_id, parent_id, created_at) values (?, ?, ?)').run(id, parentId, now);

  const labelOf = (id) => (id && db.prepare('select label from looks where node_id = ?').get(id)?.label) || null;
  const setLabel = (id, text) => {
    const name = String(text || '').trim().slice(0, 30) || null;
    if (name) db.prepare("insert or ignore into group_parents(name, parent) values (?, '')").run(name);
    db.prepare('insert into looks(node_id, label) values (?, ?) on conflict(node_id) do update set label = excluded.label').run(id, name);
  };
  const inherit = (id, parentId) => { const l = labelOf(parentId); if (l) setLabel(id, l); };
  // 두 지식을 잇는 선(방향 무관)
  const joined = (a, b) => !!db.prepare('select 1 from links where (source = ? and target = ?) or (source = ? and target = ?)').get(a, b, b, a);

  const save = db.transaction(({ mode, targetId, title, question, answer, situation, children }) => {
    if (!['new', 'branch', 'append'].includes(mode)) throw new Error(`unknown mode: ${mode}`);
    if (mode !== 'new') mustNode(targetId);
    const now = new Date().toISOString();
    const id = mode === 'append' ? String(targetId) : addNode(title, mode === 'branch' ? String(targetId) : null, now);
    db.prepare('insert into entries(node_id, question, answer, situation, created_at) values (?, ?, ?, ?, ?)')
      .run(id, question, answer, situation, now);
    // 그룹에 있는 지식 아래의 새 가지는 같은 그룹
    if (mode === 'branch') inherit(id, String(targetId));
    // 새 지식 아래로 모으기: 지금 최상위이고 순환이 안 되는 지식만 옮긴다
    if (mode !== 'append' && Array.isArray(children)) {
      const above = new Set(lineage(id));
      new Set(children).forEach((c) => {
        const n = typeof c === 'string' && getNode(c);
        if (n && !n.parentId && !above.has(c)) reparent(c, id, now);
      });
    }
    return id;
  });

  // 사용자가 고른 상위로 바꾼다. null이면 최상위
  const setParent = db.transaction((nodeId, parentId) => {
    const { id } = mustNode(nodeId);
    if (parentId !== null) {
      if (typeof parentId !== 'string') throw new Error(`bad parent: ${parentId}`);
      if (lineage(mustNode(parentId).id).includes(id)) throw new Error('cannot move under itself');
    }
    reparent(id, parentId, new Date().toISOString());
  });

  // 첫 문답은 지식에 남겨야 하므로 덧붙인 문답만 나누기·옮기기·복사 대상이다
  const mustAdded = (nodeId, entryId) => {
    if (getTimeline(nodeId).findIndex((e) => e.id === entryId) < 1) throw new Error(`not an appended entry: ${entryId}`);
  };

  // 덧붙인 문답 하나를 새 지식(하위 가지 또는 새 주제)으로 나눈다.
  const split = db.transaction(({ nodeId, entryId, mode, title }) => {
    if (!['new', 'branch'].includes(mode)) throw new Error(`unknown mode: ${mode}`);
    const from = mustNode(nodeId).id;
    mustAdded(from, entryId);
    if (!String(title || '').trim()) throw new Error('missing title');
    const now = new Date().toISOString();
    const id = addNode(title.trim(), mode === 'branch' ? from : null, now);
    move(entryId, from, id, now);
    return id;
  });

  const copyEntry = (entryId, to, now) =>
    db.prepare('insert into entries(node_id, question, answer, situation, created_at) select ?, question, answer, situation, ? from current_entries where id = ?')
      .run(to, now, entryId);

  // 덧붙인 문답 하나를 다른 지식 뒤에 옮기거나, copy면 여기 남기고 같은 내용을 새 행으로 덧붙인다
  const transfer = db.transaction(({ nodeId, entryId, to, copy }) => {
    const from = mustNode(nodeId).id, target = mustNode(to).id;
    if (from === target) throw new Error('same node');
    mustAdded(from, entryId);
    const now = new Date().toISOString();
    if (copy) copyEntry(entryId, target, now);
    else move(entryId, from, target, now);
    return target;
  });

  // source의 문답을 모두 target 뒤에 붙이고 하위 가지도 옮긴다. source는 지도에서 사라진다.
  const merge = db.transaction((sourceId, targetId) => {
    const s = mustNode(sourceId), t = mustNode(targetId);
    if (s.id === t.id) throw new Error('cannot merge into itself');
    const now = new Date().toISOString();
    // target이 source의 자손이면 먼저 source 자리로 올려 순환을 막는다
    for (let p = t.parentId; p; p = getNode(p)?.parentId) if (p === s.id) { reparent(t.id, s.parentId, now); break; }
    db.prepare('select id from current_nodes where parent_id = ? and id <> ?').all(s.id, t.id).forEach((c) => reparent(c.id, t.id, now));
    getTimeline(s.id).forEach((e) => move(e.id, s.id, t.id, now));
    // 이어 둔 선은 target으로 옮긴다(자기 자신과 잇게 되는 선은 버린다)
    db.prepare('select * from links where source = ? or target = ?').all(s.id, s.id).forEach((l) => {
      const [a, b] = [l.source, l.target].map((id) => (id === s.id ? t.id : id));
      // 이미 이어져 있으면 target의 선을 남긴다
      if (a !== b && !joined(a, b)) db.prepare('insert into links(source, target, source_side, target_side, name, kind) values (?, ?, ?, ?, ?, ?)').run(a, b, l.source_side, l.target_side, l.name, l.kind);
    });
    db.prepare('delete from links where source = ? or target = ?').run(s.id, s.id);
    if (db.prepare('select 1 from looks where node_id = ? and concept = 1').get(s.id)) setConcept([t.id], true);
    db.prepare('insert into merges(from_node, into_node, created_at) values (?, ?, ?)').run(s.id, t.id, now);
    return t.id;
  });

  // 추가 전용 트리거를 풀고 지운 뒤 다시 건다(트랜잭션 안에서만 부른다)
  const unlocked = (fn) => {
    db.exec('drop trigger nodes_no_update; drop trigger entries_no_delete; drop trigger moves_no_delete; drop trigger grades_no_delete; drop trigger node_grades_no_delete; drop trigger edits_no_delete;');
    fn();
    db.exec(TRIGGERS);
  };
  const erase = (entryId) => {
    db.prepare('delete from grades where entry_id = ?').run(entryId);
    db.prepare('delete from moves where entry_id = ?').run(entryId);
    db.prepare('delete from edits where entry_id = ?').run(entryId);
    db.prepare('delete from entries where id = ?').run(entryId);
  };
  // 문답의 지금 내용과 처음 내용(고치지 않았으면 하나). 채팅 기록에는 처음 내용이 남아 있다
  const contents = (id) => db.prepare('select question, answer from current_entries where id = @id union select question, answer from entries where id = @id').all({ id });
  // 지식을 지도에서 없애고 하위 가지는 위로 올린다(unlocked 안에서만 부른다)
  const bury = (nodeId, now) => {
    const { id, parentId } = mustNode(nodeId);
    // 지식 행은 다른 기록이 가리키므로 남기고 제목만 지운다(여기에 덧대어 사라졌던 지식 포함)
    db.prepare(`with recursive m(id) as (select ? union select from_node from merges join m on into_node = m.id)
      update nodes set title = '' where id in (select id from m)`).run(id);
    db.prepare(`with recursive m(id) as (select ? union select from_node from merges join m on into_node = m.id)
      delete from node_grades where node_id in (select id from m)`).run(id);
    db.prepare('select id from current_nodes where parent_id = ?').all(id).forEach((c) => reparent(c.id, parentId, now));
    db.prepare('delete from links where source = ? or target = ?').run(id, id);
    db.prepare('delete from looks where node_id = ?').run(id);
    db.prepare('insert into deletions(node_id, created_at) values (?, ?)').run(id, now);
  };

  // 지식과 그 문답을 완전히 지운다. spread면 다른 지식에 간 복사본(질문·답이 같고 나중에 생긴 문답)도 지운다.
  // 지운 문답의 질문·답을 돌려준다.
  const remove = db.transaction(({ nodeId, spread }) => {
    const node = mustNode(nodeId);
    const now = new Date().toISOString();
    const mine = getTimeline(node.id).map((e) => e.id);
    const gone = new Set(mine);
    if (spread) {
      // 이 지식이 받은 복사본의 원본(먼저 생긴 문답)은 남는다. 고치기 전·후 어느 내용이 같아도 복사본이다
      const later = db.prepare(`select c.id from current_entries c join entries r on r.id = c.id
        where c.id > @id and ((c.question = @question and c.answer = @answer) or (r.question = @question and r.answer = @answer))`);
      mine.forEach((id) => contents(id).forEach((c) => later.all({ id, ...c }).forEach((copy) => gone.add(copy.id))));
    }
    const turns = [...gone].flatMap(contents);
    unlocked(() => {
      gone.forEach(erase);
      bury(node.id, now);
    });
    return turns;
  });

  // 고른 지식을 한 번에 지운다(채팅·복사본은 남긴다). 남는 하위 가지는 위로 올라간다
  const removeMany = db.transaction((nodeIds, dissolve = []) => {
    const doomed = new Set(nodeIds.map((id) => mustNode(id).id));
    if (!doomed.size && !dissolve.length) throw new Error('nothing to remove');
    dissolve.forEach((name) => ungroup(name));
    const now = new Date().toISOString();
    const gone = [...doomed].flatMap(getTimeline).map((e) => e.id);
    const turns = gone.flatMap(contents);
    unlocked(() => {
      gone.forEach(erase);
      doomed.forEach((id) => bury(id, now));
    });
    return turns;
  });

  // 채팅에서 지운 문답: 같은 질문·답을 모든 지식에서 빼고, 문답이 남지 않은 지식은 지운다. 지운 지식 id를 돌려준다.
  const removeTurn = db.transaction(sweep((question, answer) => {
    const found = db.prepare('select id, node_id as nodeId from current_entries where question = ? and answer = ?').all(question, answer);
    // 채팅에서 지운 내용이 되돌리기로 살아나지 않게, 지도나 되돌리기 기록에 있으면 기록을 비운다
    if (found.length || db.prepare('select 1 from undo_log where instr(sql, quote(?)) and instr(sql, quote(?))').get(question, answer)) forgetUndo();
    if (!found.length) return [];
    const now = new Date().toISOString();
    let emptied;
    unlocked(() => {
      found.forEach((e) => erase(e.id));
      emptied = [...new Set(found.map((e) => e.nodeId))].filter((id) => !getTimeline(id).length);
      emptied.forEach((id) => bury(id, now));
    });
    return emptied;
   }));

  const saved = (question, answer) => !!db.prepare('select 1 from entries where question = ? and answer = ?').get(question, answer);

  const rename = db.transaction((nodeId, title) => {
    const text = String(title || '').trim();
    if (!text) throw new Error('missing title');
    const { id } = mustNode(nodeId);
    unlocked(() => db.prepare('update nodes set title = ? where id = ?').run(text, id));
  });

  // 점검 결과 기록(추가 전용). 마지막 결과만 화면에 쓴다
  const mustResult = (result) => { if (!['know', 'unsure'].includes(result)) throw new Error(`bad result: ${result}`); };
  const grade = (entryId, result) => {
    mustResult(result);
    if (!Number.isInteger(entryId) || !db.prepare('select 1 from current_entries where id = ?').get(entryId)) throw new Error(`no such entry: ${entryId}`);
    db.prepare('insert into grades(entry_id, result, created_at) values (?, ?, ?)').run(entryId, result, new Date().toISOString());
  };

  // '가리고 떠올리기'에서 지식 제목을 채점한 결과(추가 전용)
  const gradeNode = (nodeId, result) => {
    mustResult(result);
    db.prepare('insert into node_grades(node_id, result, created_at) values (?, ?, ?)').run(mustNode(nodeId).id, result, new Date().toISOString());
  };

  // 저장 위치 바꾸기. whole이면 그 답이 만든 지식을 통째로, 아니면 덧붙인 문답 하나만 옮긴다. 옮겨 간 지식 id를 돌려준다.
  // 옮긴 지식은 새 상위의 그룹에 들어가고 직접 옮긴 위치는 비운다
  const relocate = db.transaction(({ nodeId, entryId, whole, mode, targetId, title }) => {
    if (!['branch', 'append'].includes(mode)) throw new Error(`unknown mode: ${mode}`);
    const from = mustNode(nodeId).id;
    const to = mode === 'branch' && targetId === null ? null : mustNode(targetId).id;
    if (whole && mode === 'append') return merge(from, to);
    const now = new Date().toISOString();
    if (whole) {
      setParent(from, to);
      setLabel(from, labelOf(to));
      db.prepare('update looks set x = null, y = null where node_id = ?').run(from);
      return from;
    }
    if (from === to) throw new Error('same node');
    mustAdded(from, entryId);
    if (mode === 'append') { move(entryId, from, to, now); return to; }
    if (!String(title || '').trim()) throw new Error('missing title');
    const id = addNode(title.trim(), to, now);
    move(entryId, from, id, now);
    inherit(id, to);
    return id;
  });

  // 그룹 묶기·되돌리기: 자리(x, y 둘 다 없으면 자동 배치)와 그룹을 한 번에 놓는다. 사라진 지식은 건너뛴다.
  // groups가 있으면(되돌리기) 그룹의 상위도 그때 모양으로 바꾼다
  const arrange = db.transaction((items, groups) => {
    items.forEach(({ id, x, y, label: text }) => {
      const auto = x == null && y == null;
      if (!auto && (!Number.isFinite(x) || !Number.isFinite(y))) throw new Error('bad position');
      if (!hasNode(id)) return;
      setLabel(String(id), text);
      db.prepare('update looks set x = ?, y = ? where node_id = ?').run(auto ? null : x, auto ? null : y, String(id));
    });
    if (groups) {
      const up = new Map(groups.map((g) => [String(g.name), String(g.parent || '')]));
      db.prepare('delete from group_parents').run();
      up.forEach((parent, name) => {
        for (let g = parent, steps = 0; g; g = up.get(g)) if (++steps > up.size) throw new Error('bad groups');
        setAbove(name, parent);
      });
      registerGroups();
    }
  });

  // 그룹들을 target 그룹 안으로 넣는다. 새 이름이면 같은 상위의 그룹만 묶고 새 그룹이 그 자리의 한 단계 위가 된다
  const nest = db.transaction((names, target) => {
    const live = liveGroups();
    const to = String(target || '').trim().slice(0, 30);
    if (!Array.isArray(names) || !names.length || !names.every((n) => live.has(n))) throw new Error('bad groups');
    if (!to || live.has(to)) {
      for (let g = to; g; g = live.get(g)) if (names.includes(g)) throw new Error('cannot nest into itself');
    } else {
      const parent = live.get(names[0]);
      if (names.some((n) => live.get(n) !== parent)) throw new Error('different parents');
      setAbove(to, parent);
    }
    names.forEach((n) => setAbove(n, to));
  });
  const addGroup = db.transaction((name, parent = '') => {
    const to = String(name || '').trim().slice(0, 30), live = liveGroups();
    if (!to || (parent && !live.has(parent))) throw new Error('bad groups');
    if (live.has(to)) throw new Error('group exists');
    setAbove(to, parent);
    return to;
  });
  const importNotes = db.transaction((items, group = '') => {
    const now = new Date().toISOString();
    return items.map(({ title, answer, x, y }) => {
      const t = text(title).trim(), a = text(answer);
      if (!t || !a) throw new Error('missing text');
      const id = addNode(t, null, now);
      db.prepare("insert into entries(node_id, question, answer, situation, created_at) values (?, '', ?, '', ?)").run(id, a, now);
      if (group) setLabel(id, group);
      if (x != null) place([{ id, x, y }]);
      return id;
    });
  });
  const renameGroup = db.transaction((from, name) => {
    const live = liveGroups(), to = String(name || '').trim().slice(0, 30);
    if (!live.has(from) || !to || live.has(to)) throw new Error('bad groups');
    setAbove(to, live.get(from));
    db.prepare('update group_parents set parent = ? where parent = ?').run(to, from);
    db.prepare('update looks set label = ? where label = ?').run(to, from);
    db.prepare('delete from group_parents where name = ?').run(from);
  });
  // 그룹 하나만 없앤다. 안의 그룹과 지식은 한 단계 위로
  const ungroup = db.transaction((name) => {
    const live = liveGroups();
    if (!live.has(name)) throw new Error('no such group');
    const parent = live.get(name);
    live.forEach((p, child) => { if (p === name) setAbove(child, parent); });
    db.prepare('update looks set label = ? where label = ?').run(parent || null, name);
    db.prepare('delete from group_parents where name = ?').run(name);
  });

  // 제목·문답만 따로 된 사본(상위·그룹·연결선·점검 결과 없음). 새 id를 같은 순서로 돌려준다
  const copyNodes = db.transaction((items) => items.map(({ id, x, y, label: group }) => {
    const n = mustNode(id);
    const now = new Date().toISOString();
    const copy = addNode(n.title, null, now);
    getTimeline(n.id).forEach((e) => copyEntry(e.id, copy, now));
    place([{ id: copy, x, y }]);
    if (group) setLabel(copy, group);
    return copy;
  }));

  // 끌어 놓은 위치
  const place = db.transaction((items) => items.forEach(({ id, x, y }) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('bad position');
    db.prepare('insert into looks(node_id, x, y) values (?, ?, ?) on conflict(node_id) do update set x = excluded.x, y = excluded.y')
      .run(mustNode(id).id, x, y);
  }));
  // 옮긴 위치를 모두 비우고 items만 다시 놓는다(전체 새로 정렬: [], 되돌리기: 백업). 그사이 사라진 지식은 건너뛴다
  const resetPlaces = db.transaction((items) => {
    db.prepare('update looks set x = null, y = null').run();
    place(items.filter((i) => hasNode(i.id)));
  });
  // 그룹 이름. 빈 값이면 뺀다
  const label = db.transaction((ids, text) => { ids.forEach((id) => setLabel(mustNode(id).id, text)); });

  const setConcept = db.transaction((ids, on) => ids.forEach((id) => {
    db.prepare('insert into looks(node_id, concept) values (?, ?) on conflict(node_id) do update set concept = excluded.concept').run(mustNode(id).id, on ? 1 : null);
  }));

  const link = ({ source, target, sourceHandle, targetHandle, kind }) => {
    const a = mustNode(source).id, b = mustNode(target).id;
    if (a === b) throw new Error('cannot link to itself');
    if (!SIDES.includes(sourceHandle) || !SIDES.includes(targetHandle)) throw new Error('bad side');
    const as = kind || db.prepare('select kind from links where source = ? and target = ?').get(a, b)?.kind || 'tier';
    if (!KINDS.includes(as)) throw new Error('bad kind');
    if (as === 'tier' && db.prepare(LOOPS).get({ a, b })) throw new Error('순환이 되는 상하위 선은 만들 수 없어');
    db.prepare(`insert into links(source, target, source_side, target_side, kind) values (?, ?, ?, ?, ?)
      on conflict(source, target) do update set source_side = excluded.source_side, target_side = excluded.target_side, kind = excluded.kind`).run(a, b, sourceHandle, targetHandle, as);
  };
  const nameLink = (source, target, name) => { db.prepare('update links set name = ? where source = ? and target = ?')
    .run(String(name || '').trim().slice(0, 30) || null, String(source), String(target)); };
  const unlink = (source, target) => { db.prepare('delete from links where source = ? and target = ?').run(String(source), String(target)); };

  const cutAlgo = (source, target) => { db.prepare('insert or ignore into algo_cuts(a, b) values (?, ?)').run(...[mustNode(source).id, mustNode(target).id].sort()); };

  // 되돌릴 수 있는 지도 작업 [함수, 알림에 쓰는 이름]. 답 저장·채점·문답 수정·채팅 삭제는 여기 없다
  const mapOps = {
    setParent: [setParent, '연관 바꾸기'],
    split: [split, '문답 분리'],
    transfer: [transfer, ({ copy }) => (copy ? '문답 복사' : '문답 이동')],
    merge: [merge, '합치기'],
    remove: [remove, ({ nodeId }) => `「${getNode(nodeId)?.title}」 삭제`],
    removeMany: [removeMany, (ids, dissolve, whole) => (dissolve?.length && (!whole || !ids.length) ? '그룹 삭제' : `지식 ${ids.length}개 삭제`)],
    rename: [rename, '제목 수정'],
    place: [place, '이동'],
    resetPlaces: [resetPlaces, (items) => (items.length ? '정렬 되돌리기' : '전체 새로 정렬')],
    label: [label, '그룹 변경'],
    link: [link, '선 긋기'],
    unlink: [unlink, '선 삭제'],
    cutAlgo: [cutAlgo, '선 삭제'],
    setConcept: [setConcept, (_ids, on) => (on ? '개념 지정' : '개념 해제')],
    nameLink: [nameLink, '선 이름'],
    relocate: [relocate, '저장 위치 바꾸기'],
    arrange: [arrange, '그룹 변경'],
    nest: [nest, '그룹 중첩'],
    ungroup: [ungroup, '그룹 삭제'],
    renameGroup: [renameGroup, '그룹 이름 수정'],
    copyNodes: [copyNodes, '붙여넣기'],
    createNode: [createNode, '노드 추가'],
    addGroup: [addGroup, '새 그룹'],
    importNotes: [importNotes, 'md 가져오기'],
  };
  // 한 번의 사용자 작업 = 한 트랜잭션 = ⌘Z 한 번
  const undoable = (op, fn, label) => (...args) => {
    const text = typeof label === 'function' ? label(...args) : label;
    step = ++count;
    try {
      const result = db.transaction(sweep(fn))(...args);
      if (db.prepare('select 1 from undo_log where step = ?').get(step)) steps.push({ step, op, label: text });
      return result;
    } finally { step = null; }
  };
  const ops = Object.fromEntries(Object.entries(mapOps).map(([op, [fn, label]]) => [op, undoable(op, fn, label)]));
  // 여러 작업을 한 번에 하고 한 번에 되돌린다. calls: [[작업, ...인자]]
  const batch = undoable('batch', (calls) => calls.map(([op, ...args]) => {
    if (!Object.hasOwn(mapOps, op)) throw new Error(`unknown op: ${op}`);
    return mapOps[op][0](...args);
  }), (_calls, label) => String(label));
  // 마지막 지도 작업을 되돌린다. 없으면 null. 그 뒤에 더한 문답·점검이 기대고 있으면 아무것도 지우지 않고 failed
  const undo = () => {
    const last = steps.pop();
    if (!last) return null;
    let failed = false;
    try {
      db.transaction(() => {
        db.exec(UNLOCK);
        db.prepare('select sql from undo_log where step = ? order by rowid desc').all(last.step).forEach((r) => db.exec(r.sql));
        db.exec(TRIGGERS);
      })();
    } catch (e) {
      if (!String(e.code).startsWith('SQLITE_CONSTRAINT')) { steps.push(last); throw e; }
      failed = true;
    }
    db.prepare('delete from undo_log where step = ?').run(last.step);
    return { op: last.op, label: last.label, failed };
  };

  const spread = undoable('scatter', (items) => { place(items); db.pragma('user_version = 1'); }, '위치 흩뜨리기');
  const scatter = (items) => {
    if (!unscattered()) return false;
    db.prepare('vacuum into ?').run(`${file}.bak-${new Date().toISOString().replace(/\D/g, '')}`);
    spread(items);
    return true;
  };

  const vault = {
    rows: () => db.prepare('select node_id as id, path, body from vault_files').all(),
    put: (id, path, body) => db.prepare('insert into vault_files(node_id, path, body) values (?, ?, ?) on conflict(node_id) do update set path = excluded.path, body = excluded.body').run(id, path, body),
    drop: (id) => db.prepare('delete from vault_files where node_id = ?').run(id),
    imported: () => new Set(db.prepare('select source from imports').all().map((r) => r.source)),
    mark: (source, id) => db.prepare('insert into imports(source, node_id) values (?, ?)').run(source, id),
    apply: (fn) => db.transaction(fn)(),
    ops: { rename, editEntry, setParent, link, unlink, nameLink, arrange, addGroup, nest, ungroup, importNotes },
  };

  const exportRows = () => db.prepare(`select e.id, e.question, e.answer, e.created_at, n.title
    from current_entries e join current_nodes n on n.id = e.node_id order by e.id`).all();

  return { listMap, getTimeline, getNode, recentQuestions, search, grade, gradeNode, save, hasNode, removeTurn, saved, editEntry, ...ops, scatter, batch, undo, vault, exportRows };
}

module.exports = { open };
