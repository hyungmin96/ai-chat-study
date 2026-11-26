#!/usr/bin/env node
// 가짜 `claude` CLI. 앱이 CLAUDE_BIN으로 실행한다.
// FAKE_CLI_DIR/responses.json: [{match?, result?, raw?, exit?, stderr?}, ...]
//   match: 인자+stdin(프롬프트)에 이 문구가 있으면 이 응답(없으면 match 없는 첫 항목이 기본)
//   result: 앱이 받을 JSON 객체. 실제 CLI처럼 {"type":"result","result":"<JSON 문자열>"}로 감싸 출력
//   {"$node":"제목"} 자리는 APP_DB의 nodes 표에서 그 제목의 id로 바꾼다
//   raw: stdout 그대로 / exit: 종료코드 / stderr: 표준오류
// 호출마다 FAKE_CLI_DIR/calls.jsonl에 {args, envKeys}를 덧붙인다(환경 값은 남기지 않는다).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dir = process.env.FAKE_CLI_DIR;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'calls.jsonl'), JSON.stringify({ args, envKeys: Object.keys(process.env) }) + '\n');

function readStdin() {
  if (process.stdin.isTTY) return Promise.resolve('');
  return new Promise((resolve) => {
    let buf = '';
    const done = () => resolve(buf);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d) => { buf += d; });
    process.stdin.on('end', done);
    process.stdin.on('error', done);
    setTimeout(done, 500); // 앱이 stdin을 닫지 않아도 멈추지 않게
  });
}

function nodeId(title) {
  const q = `select id from nodes where title = '${title.replace(/'/g, "''")}' order by rowid limit 1`;
  const rows = JSON.parse(execFileSync('sqlite3', ['-json', process.env.APP_DB, q], { encoding: 'utf8' }) || '[]');
  if (!rows.length) throw new Error(`fake-claude: 노드 없음 ${title}`);
  return rows[0].id;
}

function resolve(v) {
  if (Array.isArray(v)) return v.map(resolve);
  if (v && typeof v === 'object') {
    if (typeof v.$node === 'string') return nodeId(v.$node);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)]));
  }
  return v;
}

const prompt = args.join('\n') + '\n' + (await readStdin());
const list = JSON.parse(fs.readFileSync(path.join(dir, 'responses.json'), 'utf8'));
const r = list.find((x) => x.match && prompt.includes(x.match)) || list.find((x) => !x.match) || {};
if (r.stderr) process.stderr.write(r.stderr);
if (r.raw !== undefined) process.stdout.write(r.raw);
else if (r.result !== undefined) {
  process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(resolve(r.result)) }));
}
process.exit(r.exit ?? 0);
