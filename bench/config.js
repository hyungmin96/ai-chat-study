const path = require('node:path');

const grid = (cli, models, efforts) => models.flatMap((model) => efforts.map((effort) => ({ key: `${cli}_${model}_${effort}`, cli, model, effort })));
const fixed = (cli, models) => models.map((model) => ({ key: `${cli}_${model}`, cli, model }));

const COMBOS = [
  ...grid('claude', ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], ['low', 'medium']),
  ...grid('codex', ['gpt-6-luna', 'gpt-5.6-terra', 'gpt-5.6-luna'], ['low', 'medium']),
  ...fixed('agy', ['gemini-4-hydrogen-low', 'gemini-4-hydrogen-medium', 'gemini-3.8-flash-low', 'gemini-3.8-flash-medium', 'claude-sonnet-4-6', 'claude-opus-4-6-thinking', 'gpt-oss-120b-medium']),
];
const OUT = path.join(__dirname, 'results');
const resultFile = (q, combo) => path.join(OUT, `${q}__${combo}.json`);

function withEffort(cli, args, effort) {
  if (!effort) return args;
  if (cli === 'claude') return [...args, '--effort', effort];
  if (cli === 'codex') return [args[0], '-c', `model_reasoning_effort="${effort}"`, ...args.slice(1)];
  return args;
}

const isLimit = (stdout, stderr) => {
  const errors = stdout.split('\n').filter((l) => !l.includes('rate_limit_event') && /"is_error":true|"type":"(error|turn\.failed)"|"status":"(?!SUCCESS)[A-Z_]*ERROR/.test(l));
  return /\b429\b|usage limit|rate.?limit|hit your .{0,20}limit|quota|RESOURCE_EXHAUSTED/i.test([stderr, ...errors].join('\n'));
};

module.exports = { COMBOS, QUESTIONS: require('./questions'), OUT, resultFile, withEffort, isLimit };
