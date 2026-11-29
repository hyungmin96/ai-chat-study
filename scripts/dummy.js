const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('../src/store');
const vaults = require('../src/vault');

const REAL = path.join(os.homedir(), 'Library', 'Application Support', 'ai-chat-study');

const ROWS = [
  [
    ['일상', '', [
      '주간 식단: 장보기 목록, 밑반찬, 냉동 보관',
      '밑반찬: 멸치볶음, 계란장',
      '냉동 보관: 해동 방법',
      '집안일 루틴: 빨래 구분, 욕실 청소, 분리수거',
      '빨래 구분: 흰 옷 관리',
      '아침 루틴: 수면 시간, 스트레칭',
      '가계부: 고정 지출, 구독 정리',
    ]],
    ['건강', '', [
      '운동 계획: 근력 운동, 유산소 운동, 휴식일',
      '근력 운동: 스쿼트 자세, 데드리프트 자세, 점진적 과부하',
      '유산소 운동: 심박수 구간',
      '식습관: 단백질 섭취, 수분 섭취, 카페인',
      '수면 위생: 낮잠',
    ]],
    ['여행', '', [
      '여행 준비: 항공권, 숙소, 짐 싸기, 여행자 보험',
      '항공권: 수하물 규정',
      '숙소: 취소 규정',
      '일본 여행: 교통 패스, 환전, 현지 음식',
    ]],
  ],
  [
    ['도메인 지식', '', [
      '업무 용어: 고객, 계약, 정산 주기',
      '고객: 고객 생애 가치, 이탈률',
      '지표 설계: 전환율, 재방문율, 코호트 분석',
    ]],
    ['금융', '도메인 지식', [
      '이자: 단리, 복리, 기준금리',
      '기준금리: 채권 가격',
      '결제: 카드 승인, 매입, 정산, 환불',
      '환불: 부분 취소',
      '회계: 복식부기, 재무상태표, 손익계산서',
      '위험 관리: 분산 투자, 유동성',
    ]],
    ['커머스', '도메인 지식', [
      '주문 흐름: 장바구니, 재고 차감, 배송 상태, 반품',
      '재고 차감: 동시 주문',
      '상품: 옵션 조합, 가격 정책, 쿠폰',
      '쿠폰: 중복 할인',
      '정산 업무: 판매자 수수료, 정산 마감',
      '검색 노출: 랭킹 기준',
    ]],
  ],
  [
    ['IT', '', [
      '웹 서비스 구조: 클라이언트, 서버, 캐시, 로드 밸런서',
      '배포: 컨테이너, 무중단 배포',
      '관측성: 로그',
    ]],
    ['네트워크', 'IT', [
      'OSI 7계층: 물리 계층, 데이터 링크 계층, IP, TCP, UDP',
      'TCP: 3-way handshake, 흐름 제어, 혼잡 제어',
      'IP: 서브넷, NAT, 라우팅',
      'HTTP: HTTP 상태 코드, HTTP 캐시, HTTP/2, HTTP/3, 쿠키',
      'DNS: TLS',
    ]],
    ['데이터베이스', 'IT', [
      '관계형 모델: 기본 키, 외래 키, 정규화',
      '인덱스: B+ 트리, 복합 인덱스, 커버링 인덱스, 실행 계획',
      '트랜잭션: ACID, 격리 수준, 락, MVCC',
      '격리 수준: 팬텀 리드',
      '락: 데드락',
      '확장: 복제, 샤딩, 파티셔닝',
    ]],
    ['프런트엔드', 'IT', [
      '브라우저 렌더링: DOM, CSSOM, 레이아웃, 리페인트',
      'React: 상태 관리, 렌더링 최적화, 훅',
      '훅: useEffect 정리',
      '접근성: 키보드 탐색, 대체 텍스트',
      '번들러: 코드 분할',
    ]],
    ['운영체제', 'IT', [
      '프로세스: 스레드, 컨텍스트 스위칭, CPU 스케줄링',
      '스레드: 뮤텍스, 세마포어',
      '메모리 관리: 가상 메모리, 페이징, 페이지 교체',
      '파일 시스템: 저널링',
      '입출력: 논블로킹 IO',
    ]],
  ],
  [
    ['코딩테스트', '', [
      '문제 풀이 순서: 입력 크기 확인, 시간 복잡도, 반례 만들기',
      '완전 탐색: 순열과 조합, 백트래킹, 비트마스크',
      '그래프 탐색: BFS, DFS, 위상 정렬',
      '최단 경로: 다익스트라, 플로이드 워셜',
      '최소 신장 트리: 유니온 파인드, 크루스칼',
      '동적 계획법: 배낭 문제, 가장 긴 증가 부분 수열, 구간 DP',
      '정렬: 이분 탐색, 매개 변수 탐색',
      '구간 처리: 투 포인터, 누적 합',
    ]],
  ],
];

const LINKS = [
  ['캐시', 'HTTP 캐시', '응용'], ['캐시', '페이지 교체', '같은 정책'], ['로드 밸런서', 'TCP', '기반'], ['TLS', '쿠키', '보호'],
  ['B+ 트리', '이분 탐색', '같은 원리'], ['데드락', '뮤텍스', '원인'], ['MVCC', '동시 주문', '해결 후보'], ['재고 차감', '트랜잭션', '필요'],
  ['결제', '트랜잭션', '필요'], ['정산', '정산 마감', '연결'], ['환불', '반품', '뒤따름'], ['쿠폰', '가격 정책', '영향'],
  ['검색 노출', '인덱스', '사용'], ['다익스트라', '라우팅', '활용'], ['위상 정렬', '번들러', '의존 순서'], ['논블로킹 IO', '서버', '활용'],
  ['고객 생애 가치', '전환율', '함께 봄'], ['코호트 분석', '이탈률', '측정'], ['복리', '가계부', '적용'], ['구독 정리', '정산 주기', '비슷'],
  ['환전', '기준금리', '영향'], ['여행자 보험', '위험 관리', '사례'], ['수면 시간', '수면 위생', '같은 주제'], ['주간 식단', '단백질 섭취', '반영'],
  ['스트레칭', '운동 계획', '준비'], ['컨테이너', '프로세스', '격리 단위'], ['동적 계획법', 'React', '메모이제이션'], ['항공권', '환불', '규정'],
];

const groups = () => ROWS.flat().map(([name, parent, lines]) => {
  const nodes = new Map();
  for (const line of lines) {
    const [root, list] = line.split(': ');
    if (!nodes.has(root)) nodes.set(root, null);
    for (const child of list.split(', ')) {
      assert(!nodes.get(child), `두 번 이은 지식: ${child}`);
      nodes.set(child, root);
    }
  }
  return { name, parent, nodes };
});

function build(dbFile) {
  const db = store.open(dbFile);
  const ids = new Map();
  const info = new Map(groups().map((g) => [g.name, g]));
  let top = 0;
  for (const row of ROWS) {
    let left = 0, height = 0;
    for (const [name] of row) {
      const { parent, nodes } = info.get(name);
      db.addGroup(name, parent);
      [...nodes].forEach(([title, above], i) => {
        assert(!ids.has(title), `겹친 제목: ${title}`);
        const memo = i % 2 === 1;
        const answer = `**${title}** 시험용 정리.\n\n- 그룹: ${name}\n- 확인할 것: 정의, 예시, 헷갈리는 점${above ? `\n\n함께 보기 [[${above}]]` : ''}`;
        const id = db.createNode({ memo, title, question: memo ? '' : `${title} 핵심이 뭐야?`, answer, x: left + (i % 5) * 220, y: top + Math.floor(i / 5) * 200 });
        db.label([id], name);
        ids.set(title, id);
      });
      nodes.forEach((above, title) => above && db.setParent(ids.get(title), ids.get(above)));
      left += 5 * 220 + 400;
      height = Math.max(height, Math.ceil(nodes.size / 5) * 200);
    }
    top += height + 500;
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
  assert(counts.every((n) => n >= 10 && n <= 30) && map.nodes.length >= 180 && map.nodes.length <= 220, counts.join());
  console.log(`더미 지식 ${map.nodes.length}개, 그룹 ${map.groups.length}개, 연결선 ${map.links.length}개\n${dbFile}\n${vaultDir}`);
}

try { main(process.argv.slice(2)); } catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
