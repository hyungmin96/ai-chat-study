const assert = require('node:assert');
const { COMBOS, QUESTIONS, withEffort, isLimit } = require('./config');

assert.strictEqual(COMBOS.length, 19);
assert.strictEqual(new Set(COMBOS.map((c) => c.key)).size, 19);
assert.strictEqual(QUESTIONS.length, 10);
assert.deepStrictEqual(withEffort('claude', ['-p', 'x'], 'low'), ['-p', 'x', '--effort', 'low']);
assert.deepStrictEqual(withEffort('codex', ['exec', '-m', 'x'], 'low'), ['exec', '-c', 'model_reasoning_effort="low"', '-m', 'x']);
assert.deepStrictEqual(withEffort('agy', ['-p'], undefined), ['-p']);
assert.strictEqual(isLimit('{"type":"rate_limit_event"}', ''), false);
assert.strictEqual(isLimit('{"type":"result","is_error":true,"result":"You\'ve hit your usage limit"}', ''), true);
assert.strictEqual(isLimit('{"type":"turn.failed","error":{"message":"429"}}', ''), true);
assert.strictEqual(isLimit('', 'RESOURCE_EXHAUSTED'), true);
assert.strictEqual(isLimit('{"type":"result","is_error":true,"result":"model not found"}', ''), false);
console.log('check OK');
