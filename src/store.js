// 지식 저장소: 문답 기록은 추가 전용(UPDATE·DELETE는 트리거가 거부한다). 나누기·덧대기도 원본 행은 두고 이동 기록만 더한다.
// 예외는 사용자가 확인한 삭제(지식 remove, 채팅 문답 removeTurn)와 사용자가 고친 지식 제목(rename)뿐이다. 지도 모양(looks)과 연결선(links)은 고칠 수 있는 값이다.
const Database = require('better-sqlite3');
const { randomUUID } = require('node:crypto');

const TABLES = ['nodes', 'entries', 'moves', 'reparents', 'merges', 'grades', 'node_grades'];
const TRIGGERS = TABLES.map((t) => ['update', 'delete'].map((op) =>
  `create trigger if not exists ${t}_no_${op} before ${op} on ${t} begin select raise(abort, 'append-only'); end;`).join('\n')).join('\n');
const SIDES = ['t', 'r', 'b', 'l'];
const SCHEMA = `
create table if not exists nodes(id text primary key, title text not null, parent_id text references nodes(id), created_at text not null);
create table if not exists entries(id integer primary key autoincrement, node_id text not null references nodes(id), question text not null, answer text not null, situation text not null, created_at text not null);
create table if not exists moves(id integer primary key autoincrement, entry_id integer not null references entries(id), from_node text not null references nodes(id), to_node text not null references nodes(id), created_at text not null);
create table if not exists reparents(id integer primary key autoincrement, node_id text not null references nodes(id), parent_id text references nodes(id), created_at text not null);
create table if not exists merges(from_node text primary key references nodes(id), into_node text not null references nodes(id), created_at text not null);
create table if not exists grades(id integer primary key autoincrement, entry_id integer not null references entries(id), result text not null, created_at text not null);
create table if not exists node_grades(id integer primary key autoincrement, node_id text not null references nodes(id), result text not null, created_at text not null);
create table if not exists deletions(node_id text primary key references nodes(id), created_at text not null);
create table if not exists looks(node_id text primary key references nodes(id), x real, y real, z integer, label text);
create table if not exists links(source text not null references nodes(id), target text not null references nodes(id), source_side text not null, target_side text not null, primary key(source, target));
${TRIGGERS}
drop view if exists current_nodes;
create view current_nodes as select n.rowid as ord, n.id, n.title,
  case when exists(select 1 from reparents r where r.node_id = n.id)
    then (select r.parent_id from reparents r where r.node_id = n.id order by r.id desc limit 1) else n.parent_id end as parent_id
  from nodes n where n.id not in (select from_node from merges) and n.id not in (select node_id from deletions);
create view if not exists current_entries as select e.id, coalesce(m.to_node, e.node_id) as node_id, e.question, e.answer, e.situation, e.created_at,
  m.from_node, coalesce(m.created_at, e.created_at) as placed_at, coalesce(m.id, 0) as move_id
  from entries e left join moves m on m.id = (select max(id) from moves where entry_id = e.id);
`;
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

function open(file) {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.pragma('secure_delete = ON'); // 지운 내용이 파일의 빈 공간에 남지 않게
  db.exec(SCHEMA);
  // 선의 관계 이름(회차 18). 있던 선은 이름 없이 남는다
  if (!db.prepare('pragma table_info(links)').all().some((c) => c.name === 'name')) db.exec('alter table links add column name text');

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

  // due: 복습 예정일, checked: 마지막 점검일, titleUnsure: 제목의 마지막 점검이 헷갈려면 그 날
  function listMap() {
    const by = checks();
    const review = (id) => {
      const events = by.get(id) || [];
      const title = events.filter((e) => e.target === 0).at(-1);
      return { due: dueDay(events), checked: events.at(-1)?.day || null, titleUnsure: title?.result === 'unsure' ? title.day : null };
    };
    const nodes = db.prepare(`select n.id, n.title, n.parent_id as parentId, l.x, l.y, l.z, l.label,
      (select answer from current_entries e where e.node_id = n.id order by ${ORDER} limit 1) as first,
      (exists(select 1 from current_entries e where e.node_id = n.id and ${GRADE} = 'unsure')
        or (select result from node_grades g where g.node_id = n.id order by g.id desc limit 1) is 'unsure') as weak
      from current_nodes n left join looks l on l.node_id = n.id order by n.ord`).all().map(({ first, weak, ...n }) => ({ ...n, ...review(n.id), weak: !!weak, summary: excerpt(first || '') }));
    const edges = nodes.filter((n) => n.parentId).map((n) => ({ source: n.parentId, target: n.id }));
    const links = db.prepare(`select source, target, source_side as sourceHandle, target_side as targetHandle, name from links
      where source in (select id from current_nodes) and target in (select id from current_nodes)`).all();
    return { nodes, edges, links };
  }

  // 지식에 붙어 있는 문답. from: 옮겨 온 문답이면 원래 있던 지식의 제목
  const own = (nodeId) =>
    db.prepare(`select e.id, question, answer, situation, e.created_at as createdAt, nullif(f.title, '') as "from", ${GRADE} as grade
      from current_entries e left join nodes f on f.id = e.from_node where e.node_id = ? order by ${ORDER}`).all(String(nodeId));

  // 화면·비교에 보이는 문답: 자기 것 뒤에, 선으로 이어 들어온 지식의 자기 문답을 비춘다(link = 출발 지식 제목). 연쇄 전달은 하지 않는다.
  const getTimeline = (nodeId) => own(nodeId).concat(
    db.prepare('select source from links where target = ? order by rowid').all(String(nodeId)).flatMap(({ source }) => {
      const n = getNode(source);
      return n ? own(source).map((e) => ({ ...e, from: null, link: n.title })) : [];
    }));

  // 분류를 돕도록 AI에 보내는 지식별 최근 질문
  const recentQuestions = (nodeId) => own(nodeId).slice(-5).map((e) => e.question);

  // 제목에 그 말이 든 지식 id(만든 순). instr라서 %·_도 글자 그대로, 영문 대소문자는 무시
  const search = (text) => {
    const q = typeof text === 'string' ? text.trim().toLowerCase() : '';
    if (!q) return [];
    return db.prepare('select id from current_nodes where instr(lower(title), @q) order by ord').all({ q }).map((r) => r.id);
  };

  const addNode = (title, parentId, now) => {
    const id = randomUUID();
    db.prepare('insert into nodes(id, title, parent_id, created_at) values (?, ?, ?, ?)').run(id, title, parentId, now);
    return id;
  };
  // 자기부터 뿌리까지의 id
  const lineage = (id) => { const ids = []; for (let p = id; p; p = getNode(p)?.parentId) ids.push(p); return ids; };
  const move = (entryId, from, to, now) =>
    db.prepare('insert into moves(entry_id, from_node, to_node, created_at) values (?, ?, ?, ?)').run(entryId, from, to, now);
  const reparent = (id, parentId, now) =>
    db.prepare('insert into reparents(node_id, parent_id, created_at) values (?, ?, ?)').run(id, parentId, now);

  const labelOf = (id) => (id && db.prepare('select label from looks where node_id = ?').get(id)?.label) || null;
  const setLabel = (id, text) => db.prepare('insert into looks(node_id, label) values (?, ?) on conflict(node_id) do update set label = excluded.label')
    .run(id, String(text || '').trim().slice(0, 30) || null);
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
    if (own(nodeId).findIndex((e) => e.id === entryId) < 1) throw new Error(`not an appended entry: ${entryId}`);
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
    db.prepare('insert into entries(node_id, question, answer, situation, created_at) select ?, question, answer, situation, ? from entries where id = ?')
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
    own(s.id).forEach((e) => move(e.id, s.id, t.id, now));
    // 이어 둔 선은 target으로 옮긴다(자기 자신과 잇게 되는 선은 버린다)
    db.prepare('select * from links where source = ? or target = ?').all(s.id, s.id).forEach((l) => {
      const [a, b] = [l.source, l.target].map((id) => (id === s.id ? t.id : id));
      // 이미 이어져 있으면 target의 선을 남긴다
      if (a !== b && !joined(a, b)) db.prepare('insert into links(source, target, source_side, target_side, name) values (?, ?, ?, ?, ?)').run(a, b, l.source_side, l.target_side, l.name);
    });
    db.prepare('delete from links where source = ? or target = ?').run(s.id, s.id);
    db.prepare('insert into merges(from_node, into_node, created_at) values (?, ?, ?)').run(s.id, t.id, now);
    return t.id;
  });

  // 추가 전용 트리거를 풀고 지운 뒤 다시 건다(트랜잭션 안에서만 부른다)
  const unlocked = (fn) => {
    db.exec('drop trigger nodes_no_update; drop trigger entries_no_delete; drop trigger moves_no_delete; drop trigger grades_no_delete; drop trigger node_grades_no_delete;');
    fn();
    db.exec(TRIGGERS);
  };
  const erase = (entryId) => {
    db.prepare('delete from grades where entry_id = ?').run(entryId);
    db.prepare('delete from moves where entry_id = ?').run(entryId);
    db.prepare('delete from entries where id = ?').run(entryId);
  };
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

  // 지우기 전에, 선으로 비추던 내용을 받는 지식(skip 제외)에 복사본으로 남긴다
  const keepMirrored = (id, mine, now, skip = new Set()) => {
    const has = db.prepare('select 1 from current_entries where node_id = ? and question = ? and answer = ?');
    db.prepare('select target from links where source = ?').all(id).filter(({ target }) => !skip.has(target)).forEach(({ target }) =>
      mine.filter((e) => !has.get(target, e.question, e.answer)).forEach((e) => copyEntry(e.id, target, now)));
  };

  // 지식과 그 문답을 완전히 지운다. spread면 다른 지식에 간 복사본(질문·답이 같고 나중에 생긴 문답)도 지우고,
  // 아니면 선으로 비추던 내용을 받는 지식에 복사본으로 남긴다. 지운 문답의 질문·답을 돌려준다.
  const remove = db.transaction(({ nodeId, spread }) => {
    const node = mustNode(nodeId);
    const now = new Date().toISOString();
    const mine = own(node.id);
    if (!spread) keepMirrored(node.id, mine, now);
    const gone = new Map(mine.map((e) => [e.id, e]));
    if (spread) {
      // 이 지식이 받은 복사본의 원본(먼저 생긴 문답)은 남는다
      const later = db.prepare('select id, question, answer from entries where question = ? and answer = ? and id > ?');
      mine.forEach((e) => later.all(e.question, e.answer, e.id).forEach((c) => gone.set(c.id, c)));
    }
    unlocked(() => {
      gone.forEach((_e, id) => erase(id));
      bury(node.id, now);
    });
    return [...gone.values()].map(({ question, answer }) => ({ question, answer }));
  });

  // 고른 지식을 한 번에 지운다(채팅·복사본은 남긴다). 남는 하위 가지는 위로 올라간다
  const removeMany = db.transaction((nodeIds) => {
    const doomed = new Set(nodeIds.map((id) => mustNode(id).id));
    if (!doomed.size) throw new Error('nothing to remove');
    const now = new Date().toISOString();
    const gone = [...doomed].flatMap((id) => { const mine = own(id); keepMirrored(id, mine, now, doomed); return mine; });
    unlocked(() => {
      gone.forEach((e) => erase(e.id));
      doomed.forEach((id) => bury(id, now));
    });
    return gone.map(({ question, answer }) => ({ question, answer }));
  });

  // 채팅에서 지운 문답: 같은 질문·답을 모든 지식에서 빼고, 문답이 남지 않은 지식은 지운다. 지운 지식 id를 돌려준다.
  const removeTurn = db.transaction((question, answer) => {
    const found = db.prepare('select id, node_id as nodeId from current_entries where question = ? and answer = ?').all(question, answer);
    if (!found.length) return [];
    const now = new Date().toISOString();
    let emptied;
    unlocked(() => {
      found.forEach((e) => erase(e.id));
      emptied = [...new Set(found.map((e) => e.nodeId))].filter((id) => !own(id).length);
      emptied.forEach((id) => bury(id, now));
    });
    return emptied;
  });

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

  // 그룹 묶기·되돌리기: 자리(x, y 둘 다 없으면 자동 배치)와 그룹을 한 번에 놓는다. 사라진 지식은 건너뛴다
  const arrange = db.transaction((items) => items.forEach(({ id, x, y, label: text }) => {
    const auto = x == null && y == null;
    if (!auto && (!Number.isFinite(x) || !Number.isFinite(y))) throw new Error('bad position');
    if (!hasNode(id)) return;
    setLabel(String(id), text);
    db.prepare('update looks set x = ?, y = ? where node_id = ?').run(auto ? null : x, auto ? null : y, String(id));
  }));

  // 제목·문답·상위하위 모양만 따로 된 사본으로 만든다. items는 상위가 하위보다 앞. 새 id를 같은 순서로 돌려준다
  const copyNodes = db.transaction((items, group) => {
    if (!String(group || '').trim()) throw new Error('missing group');
    const now = new Date().toISOString();
    const made = new Map();
    items.forEach(({ id, x, y }) => {
      const n = mustNode(id);
      const copy = addNode(n.title, made.get(n.parentId) || null, now);
      made.set(n.id, copy);
      own(n.id).forEach((e) => copyEntry(e.id, copy, now));
      setLabel(copy, group);
      place([{ id: copy, x, y }]);
    });
    return [...made.values()];
  });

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
  const label = db.transaction((ids, text) => ids.forEach((id) => setLabel(mustNode(id).id, text)));

  const link = ({ source, target, sourceHandle, targetHandle }) => {
    const a = mustNode(source).id, b = mustNode(target).id;
    if (a === b) throw new Error('cannot link to itself');
    if (!SIDES.includes(sourceHandle) || !SIDES.includes(targetHandle)) throw new Error('bad side');
    db.prepare(`insert into links(source, target, source_side, target_side) values (?, ?, ?, ?)
      on conflict(source, target) do update set source_side = excluded.source_side, target_side = excluded.target_side`).run(a, b, sourceHandle, targetHandle);
  };
  const nameLink = (source, target, name) => { db.prepare('update links set name = ? where source = ? and target = ?')
    .run(String(name || '').trim().slice(0, 30) || null, String(source), String(target)); };
  const unlink = (source, target) => { db.prepare('delete from links where source = ? and target = ?').run(String(source), String(target)); };

  return { listMap, getTimeline, getNode, recentQuestions, search, grade, gradeNode, save, setParent, split, transfer, merge, hasNode, remove, removeTurn, saved, rename, place, resetPlaces, label, link, unlink, nameLink, relocate, arrange, copyNodes, removeMany };
}

module.exports = { open };
