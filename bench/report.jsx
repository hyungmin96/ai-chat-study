import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Md from '../src/renderer/md.jsx';

const { combos, questions, results } = window.DATA;
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sec = (ms) => (ms == null ? '-' : (ms / 1000).toFixed(1));
const num = (v) => (v == null ? '-' : Number(v.toFixed(2)));

const summary = combos.map((combo) => {
  const all = results.filter((r) => r.combo === combo && !r.limited);
  const ok = all.filter((r) => r.ok);
  const scores = all.flatMap((r) => (r.score ? [r.score.total] : []));
  return {
    combo, ok: ok.length, run: all.length,
    first: median(ok.map((r) => r.firstMs).filter((v) => v != null)),
    total: median(ok.map((r) => r.totalMs)),
    max: ok.length ? Math.max(...ok.map((r) => r.totalMs)) : null,
    score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    min: scores.length ? Math.min(...scores) : null,
    fatal: all.filter((r) => r.score?.fatal).length,
  };
}).filter((s) => s.run);

const COLS = [['combo', '조합'], ['ok', '성공'], ['first', '첫 글자 중앙값(초)'], ['total', '전체 중앙값(초)'], ['max', '가장 느림(초)'], ['score', 'AI 평균'], ['min', 'AI 최저'], ['fatal', '치명적 오류']];
const DESC = ['ok', 'score', 'min'];

function Summary() {
  const [key, setKey] = useState('total');
  const rows = [...summary].sort((a, b) => {
    if (a[key] == null) return 1;
    if (b[key] == null) return -1;
    return key === 'combo' ? a.combo.localeCompare(b.combo) : (DESC.includes(key) ? -1 : 1) * (a[key] - b[key]);
  });
  return (
    <table>
      <thead><tr>{COLS.map(([k, label]) => <th key={k} aria-sort={k === key ? (DESC.includes(k) ? 'descending' : 'ascending') : undefined}><button onClick={() => setKey(k)}>{label}{k === key ? ' •' : ''}</button></th>)}</tr></thead>
      <tbody>{rows.map((s) => (
        <tr key={s.combo}><td>{s.combo}</td><td className="n">{s.ok}/{s.run}</td><td className="n">{sec(s.first)}</td><td className="n">{sec(s.total)}</td><td className="n">{sec(s.max)}</td><td className="n">{num(s.score)}</td><td className="n">{num(s.min)}</td><td className="n">{s.fatal}</td></tr>
      ))}</tbody>
    </table>
  );
}

function Questions() {
  const [id, setId] = useState(questions[0].id);
  const [sort, setSort] = useState('score');
  const [only, setOnly] = useState('');
  const q = questions.find((x) => x.id === id);
  const list = results.filter((r) => r.q === id && r.combo.includes(only))
    .sort((a, b) => (sort === 'score' ? (b.score?.total ?? 0) - (a.score?.total ?? 0) : 0) || (b.ok - a.ok) || a.totalMs - b.totalMs);
  return (
    <section>
      <nav>{questions.map((x) => <button key={x.id} aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.id} {x.level}·{x.kind}</button>)}</nav>
      <p style={{ whiteSpace: 'pre-wrap' }}>{q.text}</p>
      {q.image && <img className="input" src={`../images/${q.image}.jpg`} alt="첨부 이미지" />}
      <details><summary>채점 기준</summary>{q.rubric}</details>
      <nav>
        <label>정렬 <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="score">AI 점수</option><option value="time">속도</option></select></label>
        <label>조합 필터 <select value={only} onChange={(e) => setOnly(e.target.value)}><option value="">전체</option>{['claude_', 'codex_', 'agy_', ...combos].map((c) => <option key={c}>{c}</option>)}</select></label>
      </nav>
      <div className="cards">{list.map((r) => (
        <article key={`${r.q} ${r.combo}`}>
          <h3>{r.combo}</h3>
          <p>첫 글자 {sec(r.firstMs)}초 · 전체 {sec(r.totalMs)}초 · 토큰 {r.tokens ?? '-'}{!r.ok && <span className="fatal"> · {r.limited ? '한도' : r.timeout ? '시간 초과' : r.formatError ? '저장 형식 오류' : r.error}</span>}</p>
          {r.score && <p className={r.score.fatal ? 'fatal' : ''}>AI 종합 {r.score.total} (정확 {r.score.accuracy} · 지침 {r.score.format} · 시각 {r.score.visual}){r.score.fatal ? ' · 치명적 오류' : ''}<br />{r.score.comment}</p>}
          {r.imageChecks.map((c) => <p key={c.url}>사진 주소 {c.ok ? '열림' : `확인 실패(${c.status})`}</p>)}
          <Md text={r.answer || ''} className="" />
        </article>
      ))}</div>
    </section>
  );
}

createRoot(document.getElementById('root')).render(<><h1>모델 비교</h1><Summary /><Questions /></>);
