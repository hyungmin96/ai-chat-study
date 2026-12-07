import { useState, useEffect } from 'react';
import MODELS from '../models';

export const api = window.api;
export const MODEL_NAMES = Object.keys(MODELS);
export const EXAMPLES = ['몬스테라 물은 얼마나 자주 줘요?', '김치는 왜 겨울에 더 천천히 익어요?', '커피는 왜 식으면 더 써요?'];
export const ERR_ASK = '답을 받지 못했어요. 잠시 후 다시 보내 주세요.';
export const ERR_MOVE = '옮기지 못했어요. 창을 닫고 다시 열어 주세요.';
export const ERR_PANEL = '저장하지 못했어요. 쓴 글은 남겨 뒀어요. 그 칸을 눌렀다 벗어나면 다시 저장해요.';
export const ERR_SAVE = '저장하지 못했어요. 질문을 다시 보내 주세요.';
export const ERR_GRADE = '기록하지 못했어요. 창을 닫고 다시 열어 주세요.';
export const ERR_DEL = '지우지 못했어요. 앱을 다시 켜고 확인해 주세요.';
export const NO_WIKI = '그 제목의 지식이 없어요';
export const TREE_DRAG = 'application/x-tree-key';
export const date = (iso) => new Date(iso).toLocaleDateString('ko-KR');
export const icon = (children) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;
export const CHECK = icon(<path d="M5 12l5 5 9-10" />);
export const DOWN = icon(<path d="M7 10l5 5 5-5" />);
export const XI = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const FIND = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
export const PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>);
export const WINDOW = icon(<><rect x="3" y="7" width="14" height="14" rx="2" /><path d="M13 11l8-8M15 3h6v6" /></>);
export const CHAT_PANEL = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>);
export const GEAR = icon(<><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4.4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4.4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" /></>);
export const PLUS = icon(<path d="M12 5v14M5 12h14" />);
export const UP = icon(<path d="M12 19V5M6 11l6-6 6 6" />);
export const EDIT = icon(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />);
export const TRASH = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />);
export const MORE = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" />);
export const NODES = icon(<><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M11 7.3 6.2 15.8M13 7.3l4.8 8.5" /></>);
export const IMPORT = icon(<path d="M12 15V4M7 9l5-5 5 5M4 17v3h16v-3" />);
export const FILTER = icon(<path d="M4 5h16l-6 7v6l-4 2v-8z" />);
export const LEGEND = icon(<path d="M3 6h5M3 12h5M3 18h5M12 6h9M12 12h9M12 18h9" />);
export const RELATE = icon(<><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" /></>);
export const BOOK = 'M0-5C-2-7-5-7-7-6V5C-5 4-2 4 0 6C2 4 5 4 7 5V-6C5-7 2-7 0-5ZM0-5V6';
export const bookIcon = (name) => <svg viewBox="-9 -9 18 18" role={name && 'img'} aria-label={name} aria-hidden={!name}><path d={BOOK} /></svg>;
export const LINE_KINDS = [['tier', '상하위'], ['flow', '흐름'], ['rel', '연관'], ['vs', '대립'], ['solve', '해결']];
export const LOOP_ERR = '순환이 되는 상하위 선은 만들 수 없어';
export const UNFILTERED = { kinds: [], concept: false };
export const LINK_ON = icon(<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />);
export const LINK_OFF = icon(<path d="M9 7l1-1a4 4 0 0 1 6 6l-1 1M15 17l-1 1a4 4 0 0 1-6-6l1-1M4 4l16 16" />);
// 마우스로 누른 버튼에 초점이 남으면 Shift를 누를 때 강조 테두리가 생긴다(키보드 초점은 그대로)
export const noFocus = (e) => e.preventDefault();
export const clamp = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));
// 받침 있는 한글로 끝나면 '을', 아니면 '를'

// 다시 켜도 남는 화면 설정(영역 폭·메뉴 접힘·모델)
export function useStored(key, initial) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) ?? initial; } catch { return initial; } });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)); }, [v]);
  return [v, setV];
}
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
