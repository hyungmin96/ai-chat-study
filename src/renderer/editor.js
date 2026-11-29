import { Editor, rootCtx, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, remarkCtx, remarkStringifyOptionsCtx, serializerCtx } from '@milkdown/core';
import * as commonmark from '@milkdown/preset-commonmark';
import * as gfm from '@milkdown/preset-gfm';
import { $inputRule, $markSchema, $nodeSchema, $prose, $remark, $view } from '@milkdown/utils';
import { setBlockType, toggleMark } from '@milkdown/prose/commands';
import { history, undo, redo } from '@milkdown/prose/history';
import { textblockTypeInputRule, wrappingInputRule } from '@milkdown/prose/inputrules';
import { keymap } from '@milkdown/prose/keymap';
import { liftListItem, wrapInList } from '@milkdown/prose/schema-list';
import { EditorState, Plugin } from '@milkdown/prose/state';
import { Decoration, DecorationSet } from '@milkdown/prose/view';
import { imgSrc, isSvg, svgSrc, underline, WIKI } from './mdshared.js';

const { headingSchema, bulletListSchema, orderedListSchema, imageSchema, strongInputRule, remarkPreserveEmptyLinePlugin } = commonmark;

const noImage = (alt) => Object.assign(document.createElement('span'), { className: 'noimg', textContent: `[이미지를 불러오지 못했어요${alt ? `: ${alt}` : ''}]` });
const picture = (src, alt, className) => {
  const dom = Object.assign(document.createElement('span'), { contentEditable: 'false' });
  if (!src) dom.append(noImage(alt));
  else {
    const img = Object.assign(document.createElement('img'), { referrerPolicy: 'no-referrer', className, alt, src });
    img.onerror = () => dom.replaceChildren(noImage(alt));
    dom.append(img);
  }
  return { dom, ignoreMutation: () => true };
};

const underlineSchema = $markSchema('underline', () => ({
  priority: 40,
  parseDOM: [{ tag: 'u' }],
  toDOM: () => ['u', 0],
  parseMarkdown: {
    match: (node) => node.type === 'underline',
    runner: (state, node, type) => { state.openMark(type); state.next(node.children); state.closeMark(type); },
  },
  toMarkdown: {
    match: (mark) => mark.type.name === 'underline',
    runner: (state, mark) => { state.withMark(mark, 'underline'); },
  },
}));

const svgSchema = $nodeSchema('svg_block', () => ({
  group: 'block', atom: true, selectable: true,
  attrs: { language: { default: 'svg' }, value: { default: '' } },
  parseDOM: [{ tag: 'pre[data-svg]', priority: 60, getAttrs: (dom) => ({ language: dom.dataset.svg, value: dom.textContent }) }],
  toDOM: (node) => ['pre', { 'data-svg': node.attrs.language }, node.attrs.value],
  parseMarkdown: {
    match: (node) => node.type === 'svgBlock',
    runner: (state, node, type) => { state.addNode(type, { language: node.lang, value: node.value }); },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'svg_block',
    runner: (state, node) => { state.addNode('code', undefined, node.attrs.value, { lang: node.attrs.language }); },
  },
}));

const svgBlocks = () => {
  const walk = (node) => {
    if (node.type === 'code' && isSvg(node.lang, node.value)) node.type = 'svgBlock';
    node.children?.forEach(walk);
  };
  return walk;
};

const views = [
  $view(svgSchema.node, () => (node) => {
    const src = svgSrc(node.attrs.value);
    return src ? picture(src, '도식', 'svg') : { dom: Object.assign(document.createElement('div'), { className: 'noimg', textContent: '도식을 그리는 중…' }) };
  }),
  $view(imageSchema.node, () => (node) => picture(imgSrc(node.attrs.src), node.attrs.alt, '')),
];

const keepWiki = (text) => (node, parent, state, info) => {
  const held = [];
  const value = node.value.replace(WIKI, (all) => `\uE000${held.push(all) - 1}\uE001`);
  return text({ ...node, value }, parent, state, info).replace(/\uE000(\d+)\uE001/g, (_, i) => held[i]);
};

const wikiMarks = (doc) => {
  const out = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isText || parent.type.spec.code || node.marks.some((m) => m.type.name === 'inlineCode')) return;
    for (const m of node.text.matchAll(WIKI)) out.push(Decoration.inline(pos + m.index, pos + m.index + m[0].length, { class: 'wl', 'data-wl': m[1] }));
  });
  return DecorationSet.create(doc, out);
};

const rules = [
  $inputRule((ctx) => textblockTypeInputRule(/^(#{1,3})\s$/, headingSchema.type(ctx), (m) => ({ level: m[1].length }))),
  $inputRule((ctx) => wrappingInputRule(/^\s*([-*])\s$/, bulletListSchema.type(ctx))),
  $inputRule((ctx) => wrappingInputRule(/^1\.\s$/, orderedListSchema.type(ctx))),
  strongInputRule,
];

const dropped = [remarkPreserveEmptyLinePlugin.plugin, remarkPreserveEmptyLinePlugin.options];

export const build = (root, markdown, onUpdate) => Editor.make()
  .config((ctx) => {
    ctx.set(rootCtx, root);
    ctx.set(defaultValueCtx, markdown);
    ctx.set(editorViewOptionsCtx, { attributes: { spellcheck: 'false', 'aria-label': '답', 'aria-multiline': 'true' } });
    ctx.set(gfm.remarkGFMPlugin.options.key, { singleTilde: false });
    ctx.update(remarkStringifyOptionsCtx, ({ handlers: { strong, emphasis, text, ...handlers }, ...o }) => ({ ...o, handlers: { ...handlers, text: keepWiki(text) }, bullet: '-', rule: '-' }));
  })
  .use([
    commonmark.schema, gfm.schema, svgSchema, underlineSchema,
    commonmark.commands, gfm.commands, commonmark.keymap, gfm.keymap,
    commonmark.plugins.filter((p) => !dropped.includes(p)), gfm.plugins,
    $remark('underline', () => underline), $remark('svgBlock', () => svgBlocks),
    rules, views,
    $prose(() => history()),
    $prose((ctx) => keymap({ 'Mod-z': undo, 'Shift-Mod-z': redo, 'Mod-y': redo, 'Mod-u': toggleMark(underlineSchema.type(ctx)) })),
    $prose(() => new Plugin({
      view: () => ({ update: () => onUpdate?.() }),
      props: {
        decorations: ({ doc }) => wikiMarks(doc),
        handleClick: (_view, _pos, e) => {
          const link = (e.metaKey || e.ctrlKey) && e.target.closest?.('a[href]');
          if (link) window.open(link.href);
          return !!link;
        },
      },
    })),
  ].flat());

const MARKS = ['delete', 'emphasis', 'strong', 'underline'];
const bare = (node) => {
  const chain = [];
  while (MARKS.includes(node.type) && node.children.length === 1 && MARKS.includes(node.children[0].type)) {
    chain.push(node.type);
    node = node.children[0];
  }
  if (chain.length) return { marks: [...chain, node.type].sort(), children: node.children.map(bare) };
  return Object.fromEntries(Object.entries(node)
    .filter(([key, v]) => !['position', 'spread', 'marker'].includes(key) && v != null && v !== '')
    .map(([key, v]) => [key, key === 'children' ? v.map(bare) : v]));
};
const tree = (remark, md) => JSON.stringify(bare(remark.runSync(remark.parse(md), md)));
export const same = (remark, a, b) => tree(remark, a) === tree(remark, b);

export async function openEditor(root, markdown, onUpdate) {
  const editor = await build(root, markdown, onUpdate).create();
  const [view, serialize, remark] = editor.action((ctx) => [editorViewCtx, serializerCtx, remarkCtx].map((key) => ctx.get(key)));
  const snap = () => ({ doc: view.state.doc, text: serialize(view.state.doc).replace(/\n+$/, '') });
  const saved = snap();
  if (!same(remark, markdown, saved.text)) {
    await editor.destroy();
    throw new Error('lossy markdown');
  }
  return {
    view,
    snap,
    load: (s) => view.updateState(EditorState.create({ doc: s.doc, plugins: view.state.plugins })),
    destroy: () => editor.destroy(),
  };
}

export const TOOLS = [
  ['strong', 'B', '굵게 (⌘B)'], ['emphasis', 'I', '기울임 (⌘I)'], ['underline', 'U', '밑줄 (⌘U)'], ['strike_through', 'S', '취소선'],
  ['heading', 'H', '제목'], ['bullet_list', '•≡', '글머리 목록'], ['ordered_list', '1≡', '번호 목록'], ['inlineCode', '<>', '코드'],
];
export const linkAt = ({ state }) => {
  const { from, to } = state.selection;
  let href = '';
  state.doc.nodesBetween(from, to, (node) => { href ||= node.marks.find((m) => m.type === state.schema.marks.link)?.attrs.href || ''; });
  return href;
};
export function setLink(view, href) {
  if (href && !/^https?:\/\/\S+$/i.test(href)) return 'http:// 또는 https:// 주소를 적어 주세요';
  const { from, to } = view.state.selection;
  const type = view.state.schema.marks.link;
  const tr = view.state.tr.removeMark(from, to, type);
  if (href) tr.addMark(from, to, type.create({ href }));
  view.dispatch(tr);
  view.focus();
  return '';
}
const LISTS = ['bullet_list', 'ordered_list'];
const listAt = ($from) => {
  for (let d = $from.depth; d > 0; d--) if (LISTS.includes($from.node(d).type.name)) return { node: $from.node(d), pos: $from.before(d) };
  return null;
};

export function activeTools({ state }) {
  const { from, to, empty, $from } = state.selection;
  const list = listAt($from)?.node.type.name;
  return new Set(TOOLS.map(([name]) => name).filter((name) => {
    const mark = state.schema.marks[name];
    if (mark) return empty ? !!mark.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, mark);
    return name === 'heading' ? $from.parent.type.name === 'heading' : name === list;
  }));
}

export function runTool(view, name) {
  const { schema } = view.state;
  const { empty, $from, $to } = view.state.selection;
  const run = (command) => command(view.state, view.dispatch, view);
  view.focus();
  if (name === 'inlineCode' && (empty || !$from.sameParent($to))) return '코드로 바꿀 글을 한 줄 안에서 골라 주세요';
  if (schema.marks[name]) run(toggleMark(schema.marks[name]));
  else if (name === 'heading') {
    if ($from.parent.type.name === 'heading') run(setBlockType(schema.nodes.paragraph));
    else {
      if (listAt($from)) run(liftListItem(schema.nodes.list_item));
      run(setBlockType(schema.nodes.heading, { level: 2 }));
    }
  } else {
    const list = listAt($from), type = schema.nodes[name];
    if (!list) {
      if ($from.parent.type.name === 'heading') run(setBlockType(schema.nodes.paragraph));
      run(wrapInList(type));
    } else if (list.node.type === type) run(liftListItem(schema.nodes.list_item));
    else {
      const ordered = name === 'ordered_list';
      const tr = view.state.tr.setNodeMarkup(list.pos, type, { spread: list.node.attrs.spread });
      list.node.forEach((item, offset, i) => tr.setNodeMarkup(list.pos + 1 + offset, undefined, { ...item.attrs, listType: ordered ? 'ordered' : 'bullet', label: ordered ? `${i + 1}.` : '•' }));
      view.dispatch(tr);
    }
  }
  return '';
}
