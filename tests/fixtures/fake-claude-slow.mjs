#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.FAKE_CLI_DIR;
const prompt = process.argv.slice(2).join('\n');
const list = JSON.parse(fs.readFileSync(path.join(dir, 'responses.json'), 'utf8'));
const r = list.find((x) => x.match && prompt.includes(x.match)) || {};
const log = (name) => fs.appendFileSync(path.join(dir, name), JSON.stringify({ pid: process.pid, match: r.match ?? null }) + '\n');
log('started.jsonl');
if (r.delay) await new Promise((ok) => setTimeout(ok, r.delay));
log('finished.jsonl');
await import('./fake-claude.mjs');
