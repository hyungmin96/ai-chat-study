// 음성 받아쓰기: 로컬 whisper.cpp(whisper-cli). 녹음은 컴퓨터 밖으로 나가지 않고, 임시 파일은 바로 지운다.
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX = 12 * 1024 * 1024; // 16kHz 모노 16비트로 약 6분(화면은 5분에서 녹음을 멈춘다)

async function transcribe(wav, model) {
  if (!(wav instanceof Uint8Array) || wav.length > MAX) throw new Error('bad audio');
  const file = path.join(os.tmpdir(), `voice-${randomUUID()}.wav`);
  await fs.writeFile(file, wav, { mode: 0o600 });
  try {
    return await new Promise((resolve, reject) => {
      // -nt -np: 시간표시·진행 로그 없이 글자만, -sns: 말이 아닌 소리의 표시는 뺀다
      execFile(process.env.WHISPER_BIN || 'whisper-cli', ['-m', model, '-f', file, '-l', 'ko', '-nt', '-np', '-sns'],
        { timeout: 120000 }, (e, out) => (e ? reject(e) : resolve(out.replace(/\s+/g, ' ').trim())));
    });
  } finally { await fs.unlink(file); }
}

module.exports = { transcribe };
