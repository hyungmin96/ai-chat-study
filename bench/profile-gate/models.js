const path = require('node:path');
const os = require('node:os');
const profile = require('../../src/profile');

const BASE = process.env.APP_PROFILE_DIR || path.join(os.homedir(), 'Documents', 'base_data');
const CACHE = path.join(os.tmpdir(), 'acs-profile-bench');
const SELF = [
  { q: '내 성향은 어떤 편이야? 내 자료를 바탕으로 알려줘', want: ['wiki/프롬프트습관.md', 'wiki/개선할 약점.md', 'origin/단점성향.md'] },
  { q: '내가 고쳐야 할 약점이 뭐야?', want: ['wiki/개선할 약점.md', 'origin/단점성향.md'] },
  { q: '내가 지금까지 해 온 업무 경력을 정리해줘', want: ['wiki/업무 이력.md'] },
  { q: '내가 공부할 때 쓰는 학습 방법은 뭐야?', want: ['wiki/효율적인 학습 요령.md', 'wiki/망각곡선과 반복학습.md'] },
  { q: 'HSM 방화벽 신청 때 내가 놓친 게 뭐였지?', want: ['wiki/HSM 방화벽 신청.md'] },
];
const OTHER = ['파이썬에서 리스트를 정렬하는 방법 알려줘', '몬스테라 물은 얼마나 자주 줘요?', '서울 날씨 어때?', '김치찌개 맛있게 끓이는 법'];

(async () => {
  for (const model of (process.argv[2] ? [process.argv[2]] : Object.keys(profile.MODELS))) {
    const p = profile.open(CACHE, BASE, { model, minScore: 0, budget: 6000 });
    const t0 = Date.now();
    await p.refresh();
    const build = Date.now() - t0;
    let hit = 0, total = 0;
    const selfTop = [], otherTop = [];
    for (const { q, want } of SELF) {
      const t = Date.now();
      const r = await p.find(q);
      const files = new Set(r.picks.slice(0, 6).map((c) => c.file));
      hit += want.filter((f) => files.has(f)).length;
      total += want.length;
      selfTop.push(r.score);
      console.log(`  [${model.split('/')[1]}] ${q.slice(0, 16)} top=${r.score.toFixed(3)} ${Date.now() - t}ms 맞음 ${want.filter((f) => files.has(f)).length}/${want.length} 상위: ${[...files].map((f) => path.basename(f)).join(', ')}`);
    }
    for (const q of OTHER) otherTop.push((await p.find(q)).score);
    console.log(`${model}: 색인 ${build}ms · 기대 파일 ${hit}/${total} · 본인 질문 top 최소 ${Math.min(...selfTop).toFixed(3)} · 일반 질문 top 최대 ${Math.max(...otherTop).toFixed(3)}`);
  }
})();
