const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('../src/store');
const vaults = require('../src/vault');

const REAL = path.join(os.homedir(), 'Library', 'Application Support', 'ai-chat-study');

const GROUPS = [
  ['요리와 식생활', 0, 0, [
    '주간 식단: 장보기 목록, 밑반찬, 냉동 보관, 제철 재료',
    '밑반찬: 멸치볶음, 계란장, 나물 무침',
    '냉동 보관: 해동 방법, 소분 요령',
    '장보기 목록: 유통기한, 원산지 표시',
    '기본 조리: 불 조절, 육수 내기, 간 맞추기',
  ]],
  ['집안 살림', 1, 0, [
    '집안일 루틴: 빨래, 욕실 청소, 분리수거, 환기',
    '빨래: 흰 옷 관리, 세탁 표시, 건조',
    '욕실 청소: 곰팡이 제거',
    '분리수거: 음식물 쓰레기',
    '가계부: 고정 지출, 구독 정리, 공과금',
  ]],
  ['여행 준비', 2, 0, [
    '여행 계획: 항공권, 숙소, 짐 싸기, 여행자 보험, 일정 짜기',
    '항공권: 수하물 규정, 마일리지',
    '숙소: 취소 규정',
    '일본 여행: 교통 패스, 환전, 현지 음식',
  ]],
  ['개인 재테크', 3, 0, [
    '이자: 단리, 복리, 기준금리',
    '기준금리: 채권 가격, 예금 금리',
    '투자: 분산 투자, 지수 추종 ETF, 위험 허용도',
    '세금: 연말정산, 소득공제, 세액공제',
    '비상금: 파킹 통장',
    '신용 점수: 대출 상환 방식',
  ]],
  ['결제·회계', 4, 0, [
    '결제 흐름: 카드 승인, 매입, 정산, 환불',
    '환불: 부분 취소, 지급 거절',
    '정산: 정산 주기, 판매자 수수료, 정산 마감',
    '회계: 복식부기, 재무상태표, 손익계산서, 현금흐름표',
  ]],
  ['근력 운동', 0, 1, [
    '운동 계획: 분할 루틴, 점진적 과부하, 휴식일, 준비 운동',
    '스쿼트: 무릎 정렬, 깊이',
    '데드리프트: 힙 힌지, 허리 중립',
    '벤치프레스: 견갑 고정',
    '점진적 과부하: 1RM 추정, 운동 일지',
    '준비 운동: 스트레칭',
  ]],
  ['러닝·유산소', 1, 1, [
    '유산소 운동: 심박수 구간, 러닝, 자전거, 수영',
    '러닝: 케이던스, 착지, 인터벌, 장거리 지속주',
    '심박수 구간: 최대 산소 섭취량',
  ]],
  ['영양과 수면', 2, 1, [
    '식습관: 단백질 섭취, 탄수화물, 지방, 수분 섭취, 카페인',
    '단백질 섭취: 권장량',
    '수면 위생: 수면 시간, 낮잠, 블루라이트',
    '회복: 근육통, 전해질',
  ]],
  ['백엔드·인프라', 3, 1, [
    '웹 서비스 구조: 클라이언트, 서버, 캐시, 로드 밸런서, API 설계',
    'API 설계: 멱등성, 인증과 인가, 속도 제한',
    '배포: 컨테이너, 무중단 배포, CI',
    '관측성: 로그, 지표, 추적',
  ]],
  ['데이터베이스', 4, 1, [
    '관계형 모델: 기본 키, 외래 키, 정규화',
    '인덱스: B+ 트리, 복합 인덱스, 커버링 인덱스, 실행 계획',
    '트랜잭션: ACID, 격리 수준, 락, MVCC',
    '격리 수준: 팬텀 리드, 반복 가능 읽기',
    '락: 데드락, 갭 락',
    '확장: 복제, 샤딩, 파티셔닝',
    '조인: 해시 조인, 중첩 루프 조인',
  ]],
  ['코테: 탐색·그래프', 0, 2, [
    '문제 풀이 순서: 입력 크기 확인, 시간 복잡도, 반례 만들기',
    '완전 탐색: 순열과 조합, 백트래킹, 비트마스크',
    '그래프 탐색: BFS, DFS, 위상 정렬, 사이클 판별',
    '최단 경로: 다익스트라, 플로이드 워셜, 벨만 포드',
    '최소 신장 트리: 크루스칼, 프림, 유니온 파인드',
  ]],
  ['코테: DP·자료구조', 1, 2, [
    '동적 계획법: 배낭 문제, LIS, 구간 DP, 트리 DP, 비트 DP',
    '정렬: 이분 탐색, 매개 변수 탐색',
    '구간 처리: 투 포인터, 누적 합, 세그먼트 트리, 슬라이딩 윈도',
    '선형 자료구조: 스택, 큐, 단조 스택',
    '힙: 우선순위 큐',
  ]],
  ['운영체제', 2, 2, [
    '프로세스: 스레드, 컨텍스트 스위칭, CPU 스케줄링, IPC',
    '스레드: 뮤텍스, 세마포어, 경쟁 상태',
    '메모리 관리: 가상 메모리, 페이징, 페이지 교체, TLB',
    '파일 시스템: 저널링, inode',
    '입출력: 논블로킹 IO, epoll',
  ]],
  ['네트워크', 3, 2, [
    'OSI 7계층: 물리 계층, 데이터 링크 계층, IP, TCP, UDP',
    'TCP: 3-way handshake, 흐름 제어, 혼잡 제어, TIME_WAIT',
    'IP: 서브넷, NAT, 라우팅',
    'HTTP: 상태 코드, HTTP 캐시, HTTP/2, HTTP/3, 쿠키',
    'DNS: CDN',
    'TLS: 인증서',
  ]],
  ['프런트엔드', 4, 2, [
    '브라우저 렌더링: DOM, CSSOM, 레이아웃, 리페인트',
    'React: 상태 관리, 렌더링 최적화, 훅',
    '훅: useEffect 정리',
    '접근성: 키보드 탐색, 대체 텍스트',
    '번들러: 코드 분할, 트리 셰이킹',
    '성능 지표: 지연 로딩',
  ]],
];

const LINKS = [
  ['캐시', 'HTTP 캐시', '응용'], ['캐시', '페이지 교체', '같은 정책'], ['로드 밸런서', 'TCP', '연결 분산'], ['TLS', '쿠키', '전송 보호'],
  ['인증과 인가', '쿠키', '세션 유지'], ['B+ 트리', '이분 탐색', '같은 원리'], ['데드락', '뮤텍스', '원인'], ['데드락', '경쟁 상태', '동시성 문제'],
  ['MVCC', '멱등성', '재시도 안전'], ['트랜잭션', '결제 흐름', '원자성 필요'], ['결제 흐름', '멱등성', '중복 방지'], ['정산', '정산 마감', '마감 단계'],
  ['인덱스', 'B+ 트리', '자료구조'], ['다익스트라', '라우팅', '활용'], ['다익스트라', '우선순위 큐', '사용'], ['위상 정렬', '번들러', '의존 순서'],
  ['유니온 파인드', '사이클 판별', '판별 도구'], ['BFS', '큐', '사용'], ['DFS', '스택', '사용'], ['크루스칼', '정렬', '선행 단계'],
  ['동적 계획법', '렌더링 최적화', '메모이제이션'], ['LIS', '이분 탐색', '가속'], ['비트 DP', '비트마스크', '상태 표현'], ['트리 DP', 'DFS', '순회 방식'],
  ['논블로킹 IO', '서버', '활용'], ['epoll', '서버', '이벤트 처리'], ['컨테이너', '프로세스', '격리 단위'], ['CDN', '캐시', '분산 캐시'],
  ['HTTP/3', 'UDP', '기반'], ['API 설계', '상태 코드', '응답 규약'], ['속도 제한', '슬라이딩 윈도', '구현 기법'], ['로그', '저널링', '같은 방식'],
  ['샤딩', '파티셔닝', '비슷한 분할'], ['복제', '로드 밸런서', '읽기 분산'], ['해시 조인', '실행 계획', '계획에 표시'], ['복리', '가계부', '저축 계산'],
  ['구독 정리', '고정 지출', '절감 대상'], ['공과금', '고정 지출', '지출 항목'], ['연말정산', '가계부', '기록 활용'], ['환전', '기준금리', '환율 영향'],
  ['여행자 보험', '위험 허용도', '위험 대비'], ['항공권', '환불', '환불 규정'], ['취소 규정', '환불', '환불 조건'], ['단백질 섭취', '주간 식단', '식단 반영'],
  ['회복', '단백질 섭취', '근육 회복'], ['휴식일', '수면 위생', '회복 조건'], ['준비 운동', '러닝', '부상 예방'], ['근육통', '점진적 과부하', '강도 조절'],
  ['전해질', '수분 섭취', '함께 보충'], ['심박수 구간', '인터벌', '강도 기준'], ['카페인', '수면 시간', '수면 방해'], ['지연 로딩', '코드 분할', '구현 수단'],
  ['현금흐름표', '비상금', '여유 자금 확인'], ['신용 점수', '기준금리', '대출 이자'], ['지방', '식습관', '균형 섭취'], ['제철 재료', '식습관', '신선 식재료'],
];

const groups = () => GROUPS.map(([name, col, row, lines]) => {
  const nodes = new Map();
  for (const line of lines) {
    const [root, list] = line.split(': ');
    if (!nodes.has(root)) nodes.set(root, null);
    for (const child of list.split(', ')) {
      assert(!nodes.get(child), `두 번 이은 지식: ${child}`);
      nodes.set(child, root);
    }
  }
  return { name, col, row, nodes };
});

function build(dbFile) {
  const db = store.open(dbFile);
  const ids = new Map();
  for (const { name, col, row, nodes } of groups()) {
    db.addGroup(name, '');
    [...nodes].forEach(([title, above], i) => {
      assert(!ids.has(title), `겹친 제목: ${title}`);
      const memo = i % 2 === 1;
      const answer = `**${title}** 시험용 정리.\n\n- 그룹: ${name}\n- 확인할 것: 정의, 예시, 헷갈리는 점${above ? `\n\n함께 보기 [[${above}]]` : ''}`;
      const x = col * 1500 + (i % 5) * 220 + (Math.floor(i / 5) % 2) * 60, y = row * 1750 + Math.floor(i / 5) * 200 + (i % 2) * 40;
      const id = db.createNode({ memo, title, question: memo ? '' : `${title} 핵심이 뭐야?`, answer, x, y });
      db.label([id], name);
      ids.set(title, id);
    });
    nodes.forEach((above, title) => above && db.setParent(ids.get(title), ids.get(above)));
  }
  for (const [a, b, name] of LINKS) {
    assert(ids.has(a) && ids.has(b), `없는 지식을 이음: ${a} - ${b}`);
    db.link({ source: ids.get(a), target: ids.get(b), sourceHandle: 'r', targetHandle: 'l' });
    db.nameLink(ids.get(a), ids.get(b), name);
  }
  return db;
}

function main(args) {
  const quiet = args.includes('--if-empty');
  const dbFile = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(os.homedir(), '.ai-chat-study-dummy', 'knowledge.db'));
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const at = path.join(fs.realpathSync(path.dirname(dbFile)), path.basename(dbFile));
  const real = fs.existsSync(at) ? fs.realpathSync(at) : at;
  if (real.toLowerCase().startsWith(`${REAL.toLowerCase()}${path.sep}`)) throw new Error('실제 DB 위치에는 만들지 않아.');
  const vaultDir = path.join(path.dirname(dbFile), 'vault');
  if (fs.existsSync(dbFile)) {
    const raw = new (require('better-sqlite3'))(dbFile, { readonly: true });
    const used = raw.prepare("select 1 from sqlite_master where name = 'nodes'").get() && raw.prepare('select 1 from nodes limit 1').get();
    raw.close();
    if (used) {
      if (quiet) return;
      throw new Error(`비어 있지 않은 DB야: ${dbFile}`);
    }
  } else if (fs.existsSync(vaultDir) && fs.readdirSync(vaultDir).length) throw new Error(`비어 있지 않은 저장 폴더야: ${vaultDir}`);
  const db = build(dbFile);
  const { rejected } = vaults.open(vaultDir, db).sync(true);
  assert.deepEqual(rejected, []);
  const map = db.listMap();
  const counts = map.groups.map((g) => map.nodes.filter((n) => n.label === g.name).length);
  assert(counts.length === 15 && counts.every((n) => n >= 10 && n <= 30) && map.nodes.length === 259, `${map.nodes.length}: ${counts.join()}`);
  assert(map.groups.every((g) => !g.parent) && map.links.filter((l) => l.name).length === LINKS.length, `연결선 ${map.links.length}`);
  console.log(`더미 지식 ${map.nodes.length}개, 그룹 ${map.groups.length}개, 연결선 ${map.links.length}개\n${dbFile}\n${vaultDir}`);
}

try { main(process.argv.slice(2)); } catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
