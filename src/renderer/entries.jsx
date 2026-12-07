import { useState, Fragment } from 'react';
import Md from './md';
import { date, ERR_GRADE, EDIT } from './shared';
import { PanelEntry, Bubble } from './fields';

export const metaLine = (e) => <small className="meta">{date(e.createdAt)}{e.from && ` · 「${e.from}」에서 옮김`}{e.grade === 'unsure' && <b className="unsure-meta"> · 헷갈림</b>}</small>;
// editable이면(지식 창) 문답마다 수정 버튼
// subs: 자손 지식들. 제목 줄을 눌러 펴고 접는다(처음에는 접힘)
// only: '헷갈린 것만'에서 보일 문답 id. 대상이 없는 묶음은 머리도 빼고, 있는 묶음은 펴 둔다
export const Timeline = ({ entries, subs = [], only, onGrade, editable, quiz, ...rest }) => {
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
