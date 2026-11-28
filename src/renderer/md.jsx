// AI 답(마크다운) 그리기. 원시 HTML은 react-markdown이 그리지 않는다.
import { memo, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// 도식 안 글자도 macOS 기본 글꼴(<img> 안의 SVG는 화면 CSS를 받지 못한다)
const SVG_FONT = '<style>*{font-family:-apple-system,"Apple SD Gothic Neo",sans-serif!important}</style>';

// SVG 도식은 <img>로 그린다: 그 안의 스크립트와 외부 요청이 실행되지 않는다.
function Svg({ code }) {
  let svg = code.trim();
  if (!svg.endsWith('</svg>')) return <span className="noimg">도식을 그리는 중…</span>;
  if (!svg.includes('xmlns=')) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return <Img className="svg" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/<\/svg>$/, `${SVG_FONT}</svg>`))}`} alt="도식" />;
}

function Img({ src, alt, className }) {
  const [bad, setBad] = useState(null); // 실패한 주소. 주소가 바뀌면 다시 시도한다
  const [big, setBig] = useState(false);
  if (!src || bad === src) return <span className="noimg">[이미지를 불러오지 못했어요{alt ? `: ${alt}` : ''}]</span>;
  return (<>
    {/* 링크 안의 이미지는 링크를 여는 대신 크게 보여 준다 */}
    <button type="button" className="zimg" aria-label={`${alt || '이미지'} 크게 보기`} onClick={(e) => { e.preventDefault(); setBig(true); }}>
      <img className={className} src={src} alt={alt || ''} referrerPolicy="no-referrer" onError={() => setBad(src)} />
    </button>
    {big && <Light className={className} src={src} alt={alt || ''} onClose={() => setBig(false)} />}
  </>);
}

// 크게 보기. Esc는 <dialog>가 닫고, 바깥(배경)과 X도 닫는다.
function Light({ src, alt, className, onClose }) {
  return createPortal(
    <dialog className="light" ref={(el) => { if (el && !el.open) el.showModal(); }} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <img className={className} src={src} alt={alt} referrerPolicy="no-referrer" />
      <button type="button" aria-label="닫기" onClick={(e) => e.currentTarget.closest('dialog').close()}>✕</button>
    </dialog>, document.body);
}

const components = {
  // ```svg 코드 블록만 그림으로, 나머지 코드는 그대로
  pre: ({ node, children }) => {
    const code = node.children[0];
    const lang = code?.properties?.className?.[0];
    const text = code?.children?.[0]?.value || '';
    return (lang === 'language-svg' || lang === 'language-xml') && text.trimStart().startsWith('<svg') ? <Svg code={text} /> : <pre>{children}</pre>;
  },
  // 웹 이미지는 https만
  img: ({ src, alt }) => <Img src={src?.startsWith('https://') ? src : ''} alt={alt} />,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  table: ({ children }) => <div className="scroll"><table>{children}</table></div>,
};

// 목록·문단 맨 앞의 개념(굵은 글씨 또는 `이름: `)에 .term을 붙인다. 번호 목록은 제외하고 저장 내용은 그대로다.
const NAME = /^[^:\n.!?]{1,30}(?=:\s)/;
const term = (n) => Object.assign(n, { data: { hProperties: { className: ['term'] } } });
function lead(p, bullet) {
  const [a, b] = p.children;
  if (a?.type === 'strong') {
    // 문단의 굵은 글씨는 콜론이 붙은 것만
    if (bullet || /:\s*$/.test(a.children.at(-1)?.value || '') || /^\s*:/.test(b?.value || '')) term(a);
  } else if (a?.type === 'text') {
    const name = a.value.match(NAME)?.[0];
    if (name) p.children.splice(0, 1, term({ type: 'strong', children: [{ type: 'text', value: name }] }), { type: 'text', value: a.value.slice(name.length) });
  }
}
function terms() {
  const walk = (node, ordered) => node.children?.forEach((c, i) => {
    const item = node.type === 'listItem';
    if (c.type === 'paragraph' && (!item || (i === 0 && !ordered))) lead(c, item);
    walk(c, c.type === 'list' ? c.ordered : ordered);
  });
  return (tree) => { ask(tree); walk(tree); };
}
// 답 끝의 되묻기 소제목(`### 함께 알아보면 좋은 내용`)에 .askh, 바로 아래 질문 목록에 .ask를 붙인다
function ask(tree) {
  tree.children.forEach((c, i) => {
    const list = tree.children[i + 1];
    if (c.type !== 'heading' || !c.children[0]?.value?.startsWith('함께 알아보면')) return;
    c.data = { hProperties: { className: ['askh'] } };
    if (list?.type === 'list') list.data = { hProperties: { className: ['ask'] } };
  });
}

export default memo(function Md({ text, className }) {
  // singleTilde: 물결표 하나(2~5일)는 범위 표기라 취소선으로 그리지 않는다
  return <div className={`md ${className}`}><ReactMarkdown remarkPlugins={[[remarkGfm, { singleTilde: false }], terms]} components={components}>{text}</ReactMarkdown></div>;
});
