// 지식 저장소: 추가 전용(UPDATE·DELETE는 트리거가 거부한다)
const Database = require('better-sqlite3');
const { randomUUID } = require('node:crypto');

const SCHEMA = `
create table if not exists nodes(id text primary key, title text not null, parent_id text references nodes(id), created_at text not null);
create table if not exists entries(id integer primary key autoincrement, node_id text not null references nodes(id), question text not null, answer text not null, situation text not null, created_at text not null);
create trigger if not exists nodes_no_update before update on nodes begin select raise(abort, 'append-only'); end;
create trigger if not exists nodes_no_delete before delete on nodes begin select raise(abort, 'append-only'); end;
create trigger if not exists entries_no_update before update on entries begin select raise(abort, 'append-only'); end;
create trigger if not exists entries_no_delete before delete on entries begin select raise(abort, 'append-only'); end;
`;

function open(file) {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);

  const hasNode = (id) => !!db.prepare('select 1 from nodes where id = ?').get(String(id));

  function listMap() {
    const nodes = db.prepare(`select n.id, n.title, n.parent_id as parentId,
      (select situation from entries e where e.node_id = n.id order by e.id desc limit 1) as tag
      from nodes n order by n.rowid`).all();
    const edges = nodes.filter((n) => n.parentId).map((n) => ({ source: n.parentId, target: n.id }));
    return { nodes, edges };
  }

  const getTimeline = (nodeId) =>
    db.prepare('select question, answer, situation, created_at as createdAt from entries where node_id = ? order by id').all(String(nodeId));

  const getNode = (nodeId) => db.prepare('select id, title from nodes where id = ?').get(String(nodeId));

  const save = db.transaction(({ mode, targetId, title, question, answer, situation }) => {
    if (!['new', 'branch', 'append'].includes(mode)) throw new Error(`unknown mode: ${mode}`);
    if (mode !== 'new' && !hasNode(targetId)) throw new Error(`no such node: ${targetId}`);
    const now = new Date().toISOString();
    let id = String(targetId);
    if (mode !== 'append') {
      id = randomUUID();
      db.prepare('insert into nodes(id, title, parent_id, created_at) values (?, ?, ?, ?)')
        .run(id, title, mode === 'branch' ? String(targetId) : null, now);
    }
    db.prepare('insert into entries(node_id, question, answer, situation, created_at) values (?, ?, ?, ?, ?)')
      .run(id, question, answer, situation, now);
    return id;
  });

  return { listMap, getTimeline, getNode, save, hasNode };
}

module.exports = { open };
