import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.APP_PROFILE_DIR || path.join(process.env.HOME, 'Documents', 'base_data');
const GATE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../skills/context-gate');

const CASES = [
  { q: '내 성향은 어떤 편이야? 내 자료를 바탕으로 알려줘', want: ['wiki/프롬프트습관.md', 'wiki/개선할 약점.md', 'origin/단점성향.md'] },
  { q: '내가 고쳐야 할 약점이 뭐야?', want: ['wiki/개선할 약점.md', 'origin/단점성향.md'] },
  { q: '내가 지금까지 해 온 업무 경력을 정리해줘', want: ['wiki/업무 이력.md'] },
  { q: '내가 공부할 때 쓰는 학습 방법은 뭐야?', want: ['wiki/효율적인 학습 요령.md', 'wiki/망각곡선과 반복학습.md'] },
  { q: 'HSM 방화벽 신청 때 내가 놓친 게 뭐였지?', want: ['wiki/HSM 방화벽 신청.md'] },
];

const size = (rel) => { try { return fs.readFileSync(path.join(BASE, rel), 'utf8').length; } catch { return 0; } };
const rows = CASES.map(({ q, want }) => {
  const out = execFileSync(path.join(GATE, '.venv/bin/python'), ['-m', 'gate', 'run', '--json', '--mode', 'ref', '--workspace', BASE, q], { cwd: GATE, maxBuffer: 1e8 }).toString();
  const r = JSON.parse(out);
  const body = new Set(r.files.filter((f) => f.blocks.length && f.path !== 'wiki/index.md').map((f) => f.path.normalize('NFC')));
  const named = new Set(r.files.map((f) => f.path.normalize('NFC')));
  return {
    q,
    fullChars: want.reduce((n, f) => n + size(f), 0),
    gateChars: r.text.length,
    gateTokens: r.tokens.out,
    withBody: want.filter((f) => body.has(f)).length,
    onlyName: want.filter((f) => !body.has(f) && named.has(f)).length,
    missing: want.filter((f) => !named.has(f)),
    want: want.length,
  };
});
for (const r of rows) console.log(`${r.q}\n  전문 ${r.fullChars}자 | gate ${r.gateChars}자(${r.gateTokens}tok) | 기대 ${r.want}개 중 본문 ${r.withBody}, 이름만 ${r.onlyName}, 없음 ${r.missing.join(', ') || '-'}`);
