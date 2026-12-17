# 구현 57
## 시안과 다른 점
- 없음
## 설계와 다른 점
- src/vault.js: 기본 경로(origin)에서도 .trash·_images를 base_data_sys/ai-chat-study로 옮김(사용자 결정 2026-12-17)
- src/renderer/panel.jsx: 연관 추천 카드는 패널 펴기·접기와 작은 창 열기로 닫히지 않음(사용자 결정). 노드 한 번 클릭은 0.4초 뒤 닫음
- 테스트: 폴더 분류 T150·T157~T160·T163·T164 삭제(사용자 결정), 저장 위치 테스트를 origin 기준으로, withApp에 APP_PROFILE_DIR 격리
## 남은 문제
- T134 시드 점수가 0.7 기준에 붙어 있음(0.705·0.700)
