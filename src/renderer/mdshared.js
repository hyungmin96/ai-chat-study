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
