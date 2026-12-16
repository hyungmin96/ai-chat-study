import { joinAsk, splitAsk, splitMeta } from './mdshared.js';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import Md from './md';
import { openEditor, TOOLS, activeTools, runTool, linkAt, setLink } from './editor';
import { TextSelection } from '@milkdown/prose/state';
import { ERR_PANEL, api, LINK_ON, LINK_OFF } from './shared';

function keeper(label, io, tell, blank) {
  let saved = io.snap(), queue = Promise.resolve();
  const dirty = () => io.snap().text !== saved.text;
  const fail = () => { tell(ERR_PANEL, true); return false; };
  return {
    dirty,
    reset: (next) => { io.load(next); saved = io.snap(); },
    revert: () => { io.load(saved); tell('수정을 취소했어요'); },
    flush: () => {
      const now = io.snap(), before = saved;
      if (now.text !== before.text && !now.text.trim() && !blank?.()) {
        io.load(before);
        tell(`${label} 칸은 비워 둘 수 없어요. 원래 내용을 남겼어요.`, true);
      } else if (now.text !== before.text) {
        saved = now;
        queue = queue.then(() => io.save(now.text)).then(
          () => { tell('저장했어요'); return true; },
          () => { if (saved === now) saved = before; return fail(); });
        return queue;
      }
      return queue.then(() => !dirty());
    },
    flushNow: () => {
      const now = io.snap();
      if (now.text === saved.text || (!now.text.trim() && !blank?.())) return true;
      if (!io.saveNow(now.text)) return fail();
      saved = now;
      return true;
    },
  };
}
export function PlainField({ label, value, className = '', save, saveNow, ctx }) {
  const el = useRef(null), keep = useRef(null), shown = useRef(value);
  const io = useRef(null);
  io.current = { save, saveNow };
  useLayoutEffect(() => {
    const node = el.current;
    node.textContent = shown.current;
    const field = keeper(label, {
      snap: () => ({ text: node.innerText.replace(/\n$/, '') }),
      load: ({ text }) => { node.textContent = text; },
      save: (text) => { shown.current = text; return io.current.save(text); },
      saveNow: (text) => io.current.saveNow(text),
    }, ctx.tell, ctx.blank);
    keep.current = field;
    ctx.fields.add(field);
    return () => { field.flush(); ctx.fields.delete(field); };
  }, []);
  useLayoutEffect(() => {
    if (value === shown.current || document.activeElement === el.current || keep.current.dirty()) return;
    shown.current = value;
    keep.current.reset({ text: value });
  }, [value]);
  return <span ref={el} className={`ed ${className}`} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-label={label} spellCheck={false}
    onFocus={() => ctx.focus(null)} onBlur={() => keep.current.flush()}
    onKeyDown={(e) => {
      if (e.nativeEvent.isComposing || (e.key !== 'Escape' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (e.key === 'Escape') keep.current.revert();
      e.currentTarget.blur();
    }} />;
}
export function RichField({ value, save, saveNow, ctx }) {
  const host = useRef(null), keep = useRef(null), editor = useRef(null), shown = useRef(value);
  const io = useRef(null);
  io.current = { save, saveNow };
  const [version, setVersion] = useState(0);
  const [locked, setLocked] = useState(false);
  useLayoutEffect(() => {
    let gone = false;
    const root = host.current.appendChild(document.createElement('div'));
    setLocked(false);
    openEditor(root, shown.current, ctx.tick).then((opened) => {
      if (gone) return opened.destroy();
      editor.current = opened;
      keep.current = keeper('답', {
        snap: opened.snap,
        load: opened.load,
        save: (text) => { shown.current = text; return io.current.save(text); },
        saveNow: (text) => io.current.saveNow(text),
      }, ctx.tell, ctx.blank);
      ctx.fields.add(keep.current);
    }).catch(() => { if (!gone) setLocked(true); });
    return () => {
      gone = true;
      if (editor.current) {
        keep.current.flush();
        ctx.fields.delete(keep.current);
        ctx.drop(editor.current.view);
        editor.current.destroy();
        keep.current = editor.current = null;
      }
      root.remove();
    };
  }, [version]);
  useEffect(() => {
    if (value === shown.current || host.current.contains(document.activeElement) || keep.current?.dirty()) return;
    shown.current = value;
    setVersion((v) => v + 1);
  }, [value]);
  return (<>
    <div className="md a ed" ref={host} hidden={locked}
      onFocus={() => ctx.focus(editor.current?.view || null)}
      onMouseDown={(e) => {
        const view = editor.current?.view;
        if (!view || view.dom.contains(e.target)) return;
        e.preventDefault();
        const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
        const pos = at ? at.pos : view.state.doc.content.size;
        view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
        view.focus();
      }}
      onBlur={(e) => {
        if (!e.relatedTarget?.closest?.('.bubble')) ctx.tick();
        if (!e.currentTarget.contains(e.relatedTarget)) keep.current?.flush();
      }}
      onKeyDownCapture={(e) => {
        if (e.key !== 'Escape' || e.nativeEvent.isComposing || !keep.current) return;
        e.preventDefault(); e.stopPropagation();
        keep.current.revert();
        e.target.blur();
      }} />
    {locked && <><Md className="a" text={value} wiki /><p className="status">편집하면 내용이 달라질 수 있는 답이라 읽기만 돼요.</p></>}
  </>);
}
export function PanelEntry({ e, ctx }) {
  const sent = useRef({ question: e.question, answer: e.answer });
  useLayoutEffect(() => { sent.current = { ...sent.current, question: e.question }; }, [e.question]);
  useLayoutEffect(() => { sent.current = { ...sent.current, answer: e.answer }; }, [e.answer]);
  const [whole, ask] = splitAsk(e.answer);
  const [meta, body, tags] = splitMeta(whole);
  const next = (text) => ({ ...sent.current, answer: joinAsk(meta + text, ask) });
  return (<>
    {tags.length > 0 && <div className="tags">{tags.map((t) => <span className="tag" key={t}>{t}</span>)}</div>}
    <RichField value={body} ctx={ctx}
      save={async (text) => {
        const before = sent.current, after = next(text);
        sent.current = after;
        try { await api.editEntry(e.id, after); } catch (err) { sent.current = before; throw err; }
      }}
      saveNow={(text) => {
        const after = next(text), ok = api.saveNow('editEntry', e.id, after);
        if (ok) sent.current = after;
        return ok;
      }} />
  </>);
}
export function Bubble({ view, ctx }) {
  const [link, setField] = useState(null);
  const [bad, setBad] = useState('');
  const [inside, setInside] = useState(false);
  const [gone, setGone] = useState(null);
  const box = useRef(null);
  const sel = view?.state.selection;
  const key = sel && !sel.empty ? `${sel.from}:${sel.to}` : null;
  const open = !!key && gone !== key && (link !== null || inside || view.hasFocus());
  useEffect(() => { setField(null); setBad(''); setGone(null); }, [view, key]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const a = view.coordsAtPos(sel.from), b = view.coordsAtPos(sel.to);
    const left = Math.min(a.left, b.left), right = Math.max(a.right, b.right), top = Math.min(a.top, b.top), bottom = Math.max(a.bottom, b.bottom);
    el.style.left = `${Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, (left + right) / 2 - el.offsetWidth / 2))}px`;
    el.style.top = `${top - el.offsetHeight - 8 > 40 ? top - el.offsetHeight - 8 : Math.min(innerHeight - el.offsetHeight - 8, bottom + 8)}px`;
  });
  const hide = () => { setGone(key); setField(null); setInside(false); };
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault(); e.stopPropagation();
      view.focus(); hide();
    };
    const scroll = (e) => { if (!box.current?.contains(e.target)) hide(); };
    window.addEventListener('keydown', esc, true);
    window.addEventListener('scroll', scroll, true);
    return () => { window.removeEventListener('keydown', esc, true); window.removeEventListener('scroll', scroll, true); };
  });
  if (!open) return null;
  const on = activeTools(view), href = linkAt(view);
  const apply = (e) => {
    e.preventDefault();
    const message = link.trim() ? setLink(view, link.trim()) : 'http:// 또는 https:// 주소를 적어 주세요';
    if (message) setBad(message); else hide();
  };
  return (
    <div className="bubble" role="toolbar" aria-label="서식" ref={box} onMouseDown={(e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }}
      onFocus={() => setInside(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setInside(false); setField(null); ctx.tick(); } }}>
      <div>
        {TOOLS.map(([name, text, tip]) => <button type="button" key={name} data-tool={name} aria-label={tip} title={tip} aria-pressed={on.has(name)}
          onClick={() => { const message = runTool(view, name); if (message) ctx.tell(message, true); }}>{text}</button>)}
        <button type="button" aria-label="링크 추가" title="링크 추가" onClick={() => { setBad(''); setField(href); }}>{LINK_ON}</button>
        <button type="button" aria-label="링크 삭제" title="링크 삭제" disabled={!href} onClick={() => { setLink(view, ''); hide(); }}>{LINK_OFF}</button>
      </div>
      {link !== null && <form onSubmit={apply}>
        <input type="text" autoFocus placeholder="https://" aria-label="링크 주소" aria-invalid={!!bad} autoComplete="off" value={link} onChange={(e) => { setField(e.target.value); setBad(''); }} />
        <button className="btn">적용</button>
      </form>}
      {bad && <span className="err" role="alert">{bad}</span>}
    </div>
  );
}
