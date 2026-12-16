const SVG_FONT = '<style>*{font-family:-apple-system,"Apple SD Gothic Neo",sans-serif!important}</style>';

export const isSvg = (lang, text = '') => (lang === 'svg' || lang === 'xml') && text.trimStart().startsWith('<svg');

export function svgSrc(code) {
  let svg = code.trim();
  if (!svg.endsWith('</svg>')) return '';
  if (!svg.includes('xmlns=')) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/<\/svg>$/, `${SVG_FONT}</svg>`))}`;
}

export function underline() {
  const data = this.data();
  (data.toMarkdownExtensions ||= []).push({
    handlers: { underline: (node, _, state, info) => `<u>${state.containerPhrasing(node, { ...info, before: '>', after: '<' })}</u>` },
  });
  const pair = (node) => {
    if (!node.children) return;
    const out = [], open = [];
    for (const child of node.children) {
      const tag = child.type === 'html' && child.value.toLowerCase();
      if (tag === '<u>') open.push(out.length);
      if (tag === '</u>' && open.length) out.push({ type: 'underline', data: { hName: 'u' }, children: out.splice(open.pop()).slice(1) });
      else out.push(child);
    }
    node.children = out;
    out.forEach(pair);
  };
  return pair;
}

export const WIKI = /\[\[([^[\]\n]+)\]\]/g;

export const imgSrc = (src = '') => {
  if (src.startsWith('https://')) return src;
  const local = src.match(/^_images\/([\w-]+\.(?:png|jpe?g|gif|webp|svg))$/)?.[1];
  return local ? `vaultimg://i/${local}` : '';
};

export function wikilinks() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== 'text') { walk(child); return child; }
      return child.value.split(/(\[\[[^[\]\n]+\]\])/).filter(Boolean).map((part) => {
        const to = part.match(/^\[\[([^[\]\n]+)\]\]$/)?.[1];
        if (!to) return { type: 'text', value: part };
        return { type: 'wikilink', data: { hName: 'span', hProperties: { className: ['wl'], 'data-wl': to, role: 'link', tabIndex: 0 } }, children: [{ type: 'text', value: part }] };
      });
    });
  };
  return walk;
}

export function splitAsk(text) {
  const lines = text.split('\n');
  let fence = '', from = -1, depth = 0, to = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const mark = lines[i].match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (mark) { if (!fence) fence = mark; else if (mark.startsWith(fence)) fence = ''; continue; }
    const head = !fence && lines[i].match(/^ {0,3}(#{1,6})\s+(.*)/);
    if (!head) continue;
    if (from < 0) {
      if (head[2].replace(/[*_]/g, '').startsWith('함께 알아보면')) { from = i; depth = head[1].length; }
    } else if (head[1].length <= depth) { to = i; break; }
  }
  const body = [...lines.slice(0, from), ...lines.slice(to)].join('\n').trimEnd();
  return from < 0 || !body.trim() ? [text, ''] : [body, lines.slice(from, to).join('\n').trimEnd()];
}
export function splitMeta(text) {
  const head = text.match(/^(?:(?:카테고리|갱신):[^\n]*(?:\n|$))+\n*/)?.[0] || '';
  const tags = head.split('\n').flatMap((l) => { const m = l.match(/^(카테고리|갱신):\s*(.*)$/); return m && m[2].trim() ? [m[1] === '갱신' ? `#갱신 ${m[2].trim()}` : `#${m[2].trim()}`] : []; });
  return [head, text.slice(head.length), tags];
}
export const joinAsk = (body, ask) => (ask ? `${body.trimEnd()}\n\n${ask}` : body);

export function edgeSpot({ x, y }, w, h) {
  if (x >= 0 && x <= w && y >= 0 && y <= h) return null;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const at = { x: clamp(x, 28, w - 28), y: clamp(y, 64, h - 64) };
  return { ...at, deg: Math.round(Math.atan2(y - at.y, x - at.x) * 180 / Math.PI) };
}
