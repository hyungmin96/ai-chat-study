import { useState, useRef } from 'react';

const ERR_VOICE = '받아쓰지 못했어요. whisper.cpp 설치와 모델 파일을 확인해 주세요.';
const ERR_MIC = '마이크를 쓸 수 없어요. 시스템 설정 → 개인정보 보호 및 보안 → 마이크에서 허용해 주세요.';
const LABEL = { idle: '음성으로 입력', rec: '녹음 멈추기', busy: '음성 처리 중' };

// 녹음 → whisper.cpp가 읽는 16kHz 모노 16비트 WAV. 거의 무음이면 null(무음에는 없는 말을 지어낸다)
async function toWav(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 }); // decodeAudioData가 이 속도로 바꿔 준다
  let pcm;
  try { pcm = (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0); } finally { ctx.close(); }
  if (!pcm.some((v) => Math.abs(v) > 0.01)) return null;
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const ascii = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); ascii(8, 'WAVEfmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); // PCM, 모노
  out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  ascii(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Uint8Array(out.buffer);
}

// 눌러서 녹음하고 다시 눌러 멈추면 받아쓴 글을 onText로 넘긴다. onNote(안내문, 오류 여부)
export default function Mic({ onText, onNote }) {
  const [state, setState] = useState('idle');
  const rec = useRef(null);

  const finish = async (parts) => {
    setState('busy'); onNote('받아쓰는 중…');
    try {
      const wav = await toWav(new Blob(parts));
      const text = wav && await window.api.transcribe(wav);
      if (text) { onText(text); onNote(''); } else onNote('말소리가 들리지 않았어요. 다시 녹음해 주세요.', true);
    } catch { onNote(ERR_VOICE, true); }
    setState('idle');
  };

  const start = async () => {
    setState('busy'); onNote('마이크를 준비하는 중… 권한 확인창이 뜨면 허용해 주세요.');
    try {
      if (!await window.api.askMic()) throw new Error('denied');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const parts = [];
      const limit = setTimeout(() => r.stop(), 300000); // 켜 둔 채 잊어도 5분에서 멈춘다
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { clearTimeout(limit); stream.getTracks().forEach((t) => t.stop()); finish(parts); };
      r.start();
      rec.current = r;
      setState('rec'); onNote('녹음 중… 다시 누르면 멈춰요.');
    } catch { onNote(ERR_MIC, true); setState('idle'); }
  };

  return (
    <button type="button" className={'mic' + (state === 'rec' ? ' on' : '')} id="mic" aria-label={LABEL[state]} title={LABEL[state]}
      disabled={state === 'busy'} onClick={() => (state === 'rec' ? rec.current.stop() : start())}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{state === 'rec'
        ? <rect x="7" y="7" width="10" height="10" rx="2" />
        : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}</svg>
    </button>
  );
}
