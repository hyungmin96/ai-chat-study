const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const day = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function write(file, rows) {
  const list = rows.map((r) => ({ id: `chat-${r.id}`, date: day(r.created_at), title: r.title, question: r.question, answer: r.answer }));
  const data = `${JSON.stringify(list, null, 2)}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === data) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${randomUUID()}`;
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
  return true;
}

module.exports = { write, day };
