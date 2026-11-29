const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { COMBOS, QUESTIONS, OUT, resultFile } = require('./config');

const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null);
const data = {
  combos: COMBOS.map((c) => c.key),
  questions: QUESTIONS,
  results: QUESTIONS.flatMap((q) => {
    const judge = read(path.join(OUT, `judge_${q.id}.json`));
    return COMBOS.flatMap((c) => {
      const r = read(resultFile(q.id, c.key));
      return r ? [{ ...r, score: judge?.scores[c.key] }] : [];
    });
  }),
};
fs.mkdirSync(OUT, { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'report.jsx')], bundle: true, outfile: path.join(OUT, 'report.bundle.js'), jsx: 'automatic', logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: [path.join(__dirname, '..', 'node_modules')],
});
const js = fs.readFileSync(path.join(OUT, 'report.bundle.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const css = `body{background:#121316;color:#e6e6e6;font:14px/1.6 -apple-system,"Apple SD Gothic Neo",sans-serif;margin:24px}
a{color:#8ab4ff}table{border-collapse:collapse}th,td{border:1px solid #3a3d44;padding:4px 10px}
th button{all:unset;cursor:pointer}th button:focus-visible{outline:2px solid #8ab4ff}td.n{text-align:right}
button,select{background:#23252b;color:inherit;border:1px solid #444;border-radius:6px;padding:4px 10px;cursor:pointer}
button[aria-pressed=true]{background:#3556a8}nav{display:flex;gap:6px;flex-wrap:wrap;margin:24px 0 12px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(480px,1fr));gap:16px}
article{border:1px solid #34363d;border-radius:10px;padding:14px;background:#1a1c21;min-width:0}
.fatal{color:#ff8a80}pre{overflow:auto;background:#0d0e10;padding:8px}.scroll{overflow:auto}
img{max-width:100%}img.svg{background:#fff;border-radius:6px}.zimg{padding:0;border:0;background:none;display:block}
dialog{max-width:95vw;background:#1a1c21;border:1px solid #555}dialog img{min-width:60vw}.input{max-width:640px;display:block}
.askh{margin-top:20px}`;
fs.writeFileSync(path.join(OUT, 'report.html'), `<!doctype html><html lang="ko"><meta charset="utf-8"><title>모델 비교</title><style>${css}</style><body><div id="root"></div><script>window.DATA=${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`);
fs.rmSync(path.join(OUT, 'report.bundle.js'));
console.log(path.join(OUT, 'report.html'));
