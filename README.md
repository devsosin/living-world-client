# 살아 있는 세계 (Living World) 클라이언트

지속되는 공유 세계를 가진 AI 텍스트 RPG 의 웹 클라이언트입니다. 모든 상태는 Rust 서버가 소유하며, 클라이언트는 HTTPS 로 행동을 보내고 WebSocket 으로 확정된 상태를 구독합니다. 현재는 레이아웃 골격만 있고 게임 기능은 없습니다.

## 스택

- React 19, TypeScript (strict), Vite 8 SPA
- Tailwind CSS 4
- TanStack Query (서버 상태), Zustand (UI 상태)
- WebSocket 은 React 밖의 순수 TS 모듈 (`src/infrastructure/realtime/GameSocket.ts`, 현재 스텁)
- 지도: SVG + d3-zoom 예정 (미구현)
- 테스트: Vitest, Testing Library, MSW, Playwright
- 패키지 매니저: pnpm (버전은 모두 정확히 고정)

TypeScript 는 typescript-eslint 가 7 을 아직 지원하지 않아 6.0.3 으로 고정했습니다.

## 구조

클린 아키텍처 형태의 계층 구조이며, 의존은 안쪽으로만 향합니다 (ESLint 로 강제).

```text
src/
├── domain/          # 순수 TS: 게임 타입, 표시 규칙 (React·fetch 없음)
├── application/     # 유스케이스와 포트 (ApiPort, RealtimePort) — domain 에만 의존
├── infrastructure/  # 포트 구현: http/ (fetch), realtime/ (GameSocket), mocks/ (MSW)
├── state/           # Zustand vanilla 스토어 (UI 상태)
├── ui/              # React: layout/, hooks/, features/ (game-screen, world-news, map, bestiary)
├── app/             # 컴포지션 루트 (어댑터를 포트에 연결), 프로바이더
├── styles/          # Tailwind 진입 CSS, 레이아웃 비율 CSS 변수
└── test/            # 테스트 공통 설정
tests/e2e/           # Playwright
```

| 계층             | import 가능                                          |
| ---------------- | ---------------------------------------------------- |
| `domain`         | 없음                                                 |
| `application`    | domain                                               |
| `infrastructure` | domain, application                                  |
| `state`          | domain, application                                  |
| `ui`             | domain, application, state (feature 폴더끼리는 불가) |
| `app`            | 전부                                                 |

서버가 모든 상태를 소유하므로 게임 상태는 낙관적으로 바꾸지 않고, 서버가 확정한 이벤트·스냅샷이 도착해야 화면이 바뀝니다.

레이아웃은 데스크톱에서 좌우 1:1 로 나뉩니다. 왼쪽은 게임 화면이며, 오른쪽은 세계 소식, 지도, 도감이 1:3:2 로 쌓입니다. 비율은 `src/styles/index.css` 의 CSS 변수로 조정합니다. 모바일 (`md` 미만) 에서는 하단 탭 (게임 / 소식 / 지도 / 도감) 으로 전환합니다.

## 스크립트

| 명령                 | 설명                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev`           | 개발 서버 (`/api`, `/ws` 는 `API_PROXY_TARGET` 으로 프록시, 기본 `http://localhost:8080`) |
| `pnpm dev:mock`      | 서버 없이 브라우저 MSW 목 월드로 개발 서버 실행 (개발 빌드 전용, 아래 "목 모드")          |
| `pnpm build`         | 타입 검사 후 프로덕션 빌드                                                                |
| `pnpm lint`          | ESLint                                                                                    |
| `pnpm typecheck`     | `tsc -b`                                                                                  |
| `pnpm test`          | Vitest 단위·컴포넌트 테스트                                                               |
| `pnpm e2e`           | Playwright 스모크 테스트 (데스크톱·모바일)                                                |
| `pnpm e2e:real`      | 실서버(world-engine) 연결 PHASE 0~2 시나리오 (아래 "실서버 e2e")                          |
| `pnpm e2e:ai`        | 서버 e2e 스택(엔진+ai-worker+scheduler-worker) 연결 PHASE 3 시나리오 (아래 "PHASE 3 e2e") |
| `pnpm assets:import` | docs 원본 → `public/assets` + `manifest.json` (아래 "자산 가져오기")                      |
| `pnpm format`        | Prettier 적용                                                                             |
| `scripts/verify.sh`  | typecheck, lint, test, build 일괄 실행 (`--e2e` Playwright, `--e2e-real` 실서버 e2e 포함) |

처음 한 번은 `pnpm exec playwright install chromium` 이 필요합니다.

## 목 모드 (`pnpm dev:mock`)

서버 없이 `vite --mode mock` 으로 MSW 서비스 워커가 `/api` 를 목 월드(`src/infrastructure/mocks`)로 응답합니다. 실시간은 소켓 대신 `MockRealtime` 이 목 월드의 새 이벤트를 밀어 줍니다.

- 개발 서버에서만 켜집니다. `main.tsx` 의 `import.meta.env.DEV && MODE === 'mock'` 분기 안에서만 목 모듈을 동적으로 불러오므로 프로덕션 번들에는 msw 코드가 들어가지 않습니다 (`pnpm build` 후 `dist` 에서 msw·`mockServiceWorker` 를 찾아 확인). 워커 스크립트는 vite 플러그인이 개발 서버에서만 내려 주며 `public/` 에 복사하지 않습니다.
- 콘솔의 `window.__mock` 으로 개발용 지름길을 부릅니다: `gainLevels(n)`, `growTamed(n)`, `winBattle()`, `setProgress(level, gold)`, `setSupplies(gold, food)`, `startBattle()`(목 전투 재생), `replaceSession()`(다른 곳에서 접속한 상황: 안내 화면), `pushChat(channel, name, text)`(다른 이용자의 채팅 글 수신), `chat`(목 채팅 서버: 글·차단·신고·음소거), `world`(`MockWorld` 전체: `discoverSkill`, `settleUpkeep` 등).
- 폰 화면 확인: 브라우저 뷰포트를 390x844 로 두고 `pnpm dev:mock` 주소를 엽니다.
- 새로고침하면 목 월드가 처음 상태로 돌아갑니다.
- 운영 화면: `/admin` 을 열고 토큰 `mock-admin` 을 넣습니다(`MOCK_ADMIN_TOKEN`). 토큰은 탭 세션 저장소에만 남고 `Authorization: Bearer` 로 보냅니다. `/api/ai/usage`·`/api/ai/proposals` 는 서버에 있는 경로이고, `/api/admin/*`(일시정지·사건 취소·감사 로그)는 서버에 아직 없어 목이 임시 계약(design/15)대로 응답합니다. `/api/admin/chat/*`(신고 목록·음소거·정지·해제)는 서버 PR 543 의 계약이며 화면은 `/admin` 의 "채팅 신고"·"채팅 제한 중" 이다. 화면은 별도 청크라 일반 플레이 번들에 들어가지 않고, 플레이 화면에는 링크가 없습니다.
- 스탯 배분 화면 확인: `__mock.gainLevels(3)` 한 번이면 스탯 포인트 알림과 능력 화면의 배분이 열립니다. 서버 e2e 스택에서는 같은 일에 사냥으로 경험치 280 가량(약 4분)이 필요합니다. 서버에 e2e 전용 지급 수단이 생기면(devsosin/living-world-server#473) `stats-allocation.spec.ts` 의 사냥 반복을 그 호출로 바꿉니다. 그 수단은 e2e 환경변수가 있을 때만 열려야 하며, 클라이언트에는 운영에서 닿는 경로를 만들지 않습니다.

## 자산 가져오기

`pnpm assets:import [--docs <dir>] [--out <dir>] [--palette <file.gpl>] [--no-palette] [--skip <그룹/id,...>] [--skill-icons <file.json>] [--dry-run]` — `../docs/design/assets/src/<그룹>/<id>.png`(자산 하나당 원본 한 장, 크기 무관, 약 1254px)를 `../docs/design/prompts/assets.json` 의 크기로 줄여 `public/assets/` 와 `manifest.json` 에 씁니다. docs 경로는 `--docs` 또는 `LW_DOCS_DIR`(기본 `../docs`). 의존성 없이 Node 만 씁니다.

- **축소**(design/25 "축소 방법"): 마젠타·단색(흰색 등) 배경 → 알파(가장자리에서 flood fill, 안쪽 흰 하이라이트는 유지) → **원본 고유 픽셀 격자 감지**(칸 수 무관, 칸 폭이 고르지 않아도 됨, 칸마다 최빈색) → 아이콘은 불투명 영역으로 자르고 32×32 중앙에 **들어가는 가장 큰 정수 배율**로 배치(목표보다 크면 칸 최빈색 정수 축소, 평균 없음) → 알파 0/255 → 디더링 없는 팔레트 매핑(기본 `public/assets/palette/living-world-32.gpl`, `--no-palette` 로 끔) → 검사. 격자를 못 찾으면 목표 크기 격자, 그것도 안 되면 box 평균(번짐, 경고 출력). 줄이는 방법을 줄마다 출력합니다. 목표 크기 파일은 그대로 통과, 목표보다 작거나 `assets.json` 에 없는 그룹·id 면 오류(종료 코드 1), 원본이 없거나 빈 파일이면 건너뜀(앱은 폴백).
- **아이콘 아틀라스**: `items`·`skills`·`ui`·`jobs`·`nearby`·`map` 노드·`rooms` 는 그룹마다 `icons/<그룹>.png` 한 장(열 16, 패딩 없음, 이름 오름차순). 매니페스트 `icons.<그룹>` = `atlas`·`atlas_size`·`frame`·`frames{이름:[x,y]}`. 시트·fx·타일·배너·`world_base` 는 단일 파일. 아틀라스는 로컬에 원본이 있는 자산만 담으므로 같은 원본에서 다시 실행하면 같은 결과입니다(멱등).
- **스킬**: 원본은 스킬 id 로 저장합니다(`src/skills/fireball.png`). 프레임 이름은 id 가 아니라 12자리 해시입니다(해시 순, `skill_generic` 만 고정 이름·마지막). id → 해시 표는 커밋된 `scripts/assets/skill-icons.json`(서버 카탈로그가 이 표를 채택할 것)이고 `--skill-icons <file.json>` 로 바꿀 수 있습니다. 표에 없는 스킬은 `sha256("living-world/skill-icon/<id>")` 앞 12자리를 쓰고 출력합니다(항상 같은 값). 산출물에는 스킬 id 가 없습니다. 임시: 소유자의 `guard` 원본이 `shield.png` 로 저장돼 있으면 경고와 함께 `guard` 로 읽습니다.
- **렌더러**: `ui/common/AtlasIcon` 이 `frames` 좌표를 CSS `background-position`(정수 배율, `image-rendering: pixelated`)으로 자릅니다. 프레임이 없으면 기존 글자·SVG 폴백(아이템은 분류별 대체 프레임 → 글자). 매니페스트는 시작 때 한 번 읽습니다(`/assets/manifest.json`, 없으면 폴백).
- **소유자가 하는 일**(자동화 안 함): 시도 중 고르기, 마젠타가 아닌 배경 제거, 시트 프레임 정렬·기준점, 외곽선 픽셀 손질, 눈으로 확인.
- **pixel_art 완성본(두 번째 원본 출처)**: `pnpm assets:import:pixel-art` = `import-assets.mjs --from ../pixel_art` + `manifest.json` prettier(커밋된 형식은 prettier 출력이고 가져오기는 평범한 JSON 으로 씀). `--from <pixel_art 폴더>` 는 `scripts/assets/pixel-art-sources.json`(`"그룹/id": "pixel_art 안 경로"`, 자산마다 명시, "가장 새 것" 탐색 없음)에 적힌 자산만 docs 원본 대신 그 파일에서 읽고 나머지는 그대로 docs 원본을 씁니다(`--from-list` 로 목록 교체). 어느 파일에서 왔는지 `source 그룹/id <- pixel_art/경로` 로 출력합니다. 목록의 파일이 없거나 `assets.json` 에 없는 id 면 오류. 새 pixel_art 묶음을 들이는 절차: pixel_art `main` 을 pull → `docs/asset-list.md` 에서 승인된 초안 경로를 확인 → 목록에 줄 추가(같은 id 는 한 줄, 고친 판은 새 경로로 교체) → `pnpm assets:import:pixel-art` → 변경된 생성물만 커밋. 목록에 없는 초안(예: 아직 승인 전 batch4)은 들어오지 않습니다.
- **원본 `design/assets/src/` 는 소유자 컴퓨터 로컬 파일**(git 에 올리지 않음)이라 백업되지 않습니다. 소유자가 따로 백업하세요. 생성물(`public/assets/**`)은 손으로 고치지 않습니다.

## 실서버 e2e

`pnpm e2e:real` (`scripts/e2e-real.sh`) 은 서버 저장소의 `world-engine` 을 빌드해 띄우고(`cargo build -p world-engine`), 같은 월드를 처음부터 끝까지 플레이합니다. 개발 전용이며 `scripts/verify.sh` 기본 실행에는 들어가지 않습니다(`--e2e-real` 로 선택).

- 스펙 파일·뷰포트마다 엔진과 Vite 개발 서버를 따로 띄웁니다(프로젝트 `desktop`/`mobile` = phase0, `phase1-desktop`/`phase1-mobile` = phase1, `phase2-desktop`/`phase2-mobile` = phase2, `jobs-desktop`/`jobs-mobile` = jobs, `catchup-desktop`/`catchup-mobile` = 재시작; 엔진 18181~18190, 웹 4191~4200). `--project=x` 를 주면 그 프로젝트의 서버만 뜹니다. 엔진은 매번 새로 시작하므로 메모리 월드가 초기 상태에서 출발합니다. 엔진은 `WORLD_ENGINE_SEED`(기본 7), `WORLD_ENGINE_TIME_SCALE`(기본 600)로 뜹니다.
- 시나리오(`tests/e2e-real/phase0.spec.ts`): 로드 → 지도에서 이동(미리보기 → 확인, 더블 클릭은 한 번만 반영) → 조우 → 전투 화면(전투 중 새로고침 복구, 게임 시각 정지) → 화염구·탭 이동·포획 → 결과 패널 → 부대 패널에 편입 → 새로고침 → 부대 유닛과 함께 전투 → 가장자리 도주.
- PHASE 1(`phase1.spec.ts`, 뷰포트당 직렬 5개): 주변 목록 표시·`nearby_updated` 갱신 → 이동 서술(narration)과 이동 중 달리기 전환(스태미나 감소) → 조우·전투·승리 후 이동 이어가기 → 도주/낮은 HP 로 멈춘 이동에서 휴식 선택(캐릭터·부상 부대 유닛 HP 상승, "휴식 중" 표시) → 세력 틱 뒤 세계 소식 줄. 기다림은 모두 서버 스냅샷·이벤트 폴링이며 고정 sleep 이 없습니다.
- PHASE 2(`phase2.spec.ts`, 뷰포트당 직렬 9개, 뷰포트당 약 8분, 엔진 시간 배율 1000배): 시작 무기 선택 → 주점 고용(부대 탭에 전투 가능) → 출발 전 상점에서 체력 물약 구매 → 자동 발견(살피기 버튼 없이 흔적 반경 안에 서 있기만: 힌트 1단계 → 2단계 방위 → 흔적 노출, 행동 패널 특수 행동) → 흔적 조사 3번 → 숨은 던전 발견 → 입구에서 입장해 방을 지나 클리어(전투는 화염구, 방 사이 체력 물약) → 재료 판매·방어구 구매·장착 → 하루 정산 줄 → 새로고침 복원. 흔적 지점이 장소 마커의 탭 반경 안이라 이동 시작만 지도 대신 같은 `move_to_point` 요청으로 보냅니다.
- 재시작(`catchup.spec.ts`)은 일회용 Postgres 가 필요합니다: 스크립트가 컨테이너(`E2E_PG_NAME`, 기본 `lw-e2e-pg-<pid>`)를 띄우고 뷰포트별 DB 를 만든 뒤 종료 때 지웁니다. 이동 중 엔진을 내렸다가(SIGTERM) 30초 뒤 다시 띄우면 따라잡기 뒤 "자리를 비운 동안" 카드가 뜨는지 확인합니다. docker 가 없거나 `E2E_REAL_PG=0` 이면 건너뜁니다. 참고: 도커 호스트의 게시 포트에 닿지 않으면(`DOCKER_HOST`) 컨테이너 IP 로 접속합니다.
- 시드는 조우·전투 난수를 고정하지만 전투는 실시간이라 입력 타이밍에 따라 포획이 실패하거나 적이 먼저 쓰러질 수 있습니다. 시나리오는 이 경우 다음 조우로 다시 시도합니다(최대 5회).
- 직업 경로(`jobs.spec.ts`, 뷰포트당 직렬 7개, 뷰포트당 약 3분, 엔진 1000배속): 시작 무기(검) → 교관 대화(요건 전에는 직업 선택지 없음, 닫으면 서버 대화도 닫힘) → 전투로 검 숙련을 올려 전사 제안 알림 → 성문에서 교관 대화로 전사 선택 → 경비 대장 순찰 수락 → "전직이 가능합니다" 알림·파수꾼 제안 → 직업 시트에서 전직 → 새로고침 복원. 파수꾼은 기본 직업이 있어야 열리므로 전사가 먼저입니다. 레인 둘을 한꺼번에 돌리면(워커 2) 부하로 전투 루프가 느려질 수 있어 `--project=jobs-desktop`, `--project=jobs-mobile` 을 따로 돌리는 편이 안정적입니다. `E2E_SHOT_DIR` 를 주면 핵심 화면을 저장합니다.
- phase2 레인은 엔진을 1000배속(`WORLD_ENGINE_TIME_SCALE_PHASE2`, 기본 1000)으로 띄웁니다. 특수 행동 제안은 게임 2시간(1000배속에서 실제 7초)만 유지돼서, 배율을 3000배로 올리면(2.4초) 브라우저 클릭이 제안 만료와 경쟁해 불안정했습니다. 다른 레인은 `WORLD_ENGINE_TIME_SCALE`(기본 600).
- 환경변수: `SERVER_DIR`(서버 체크아웃, 기본 `../server`; 깨끗한 `develop` 권장), `CARGO_TARGET_DIR`(서버 빌드 캐시), `WORLD_ENGINE_BIN`(빌드 생략), `CHROMIUM_PATH`(번들 Chromium 이 없을 때 미리 설치된 Chromium 실행 파일). 추가 인자는 `playwright test` 로 전달됩니다(예: `pnpm e2e:real --project=desktop`).
- 실패 시 스크린샷·trace 는 `test-results/real/` 에, 서버 이벤트 기록은 테스트 출력(`trail`)에 남습니다. 단계별 스크린샷도 같은 폴더에 저장됩니다(커밋하지 않음).

### PHASE 3 e2e (서버 e2e 스택, AI 켠 시나리오)

`pnpm e2e:ai` (`scripts/e2e-ai.sh`, CLT-41) 는 서버 저장소의 `scripts/e2e-server.sh`(일회용 PostgreSQL + world-engine + ai-worker + scheduler-worker, 시간 배율 2000, 포트 8710)를 띄우고 Vite 개발 서버를 그쪽에 붙여 Playwright 를 돌린 뒤 스택을 내립니다. docker 와 `cargo` 가 필요하고 `verify.sh` 기본 실행에는 들어가지 않습니다. 소유자 서버(8701)는 스크립트와 설정이 거부합니다.

- 시나리오(`tests/e2e-ai/phase3.spec.ts`, 직렬, 약 1분): mock AI 상태 → NPC 대화(템플릿 대사로 열림, 서버가 AI 대사로 바꾼 뒤 다시 불러오면 ✎, 대답은 템플릿) → NPC 의뢰 제안 거절·수락 → 연출 문구 지연 도착(서버 계약) → AI 장애 한 줄 안내 → 이동 장면·주변 장면 → 실제 전투의 떠오르는 전투 글자(피해·스킬 피해·빗나감)와 결과 패널.
- 스탯 시나리오(#273): `tests/e2e-ai/phase2-stats-training.spec.ts` 가 phase3 앞에(치명타·이동 속도·공격 속도 표시와 구성; 수련은 `training-ground.spec.ts`, 막대·횟수 없음), `tests/e2e-ai/stats-allocation.spec.ts` 가 phase3 뒤에(전투로 레벨업 → 스탯 포인트 알림 → 서버 미리보기를 보고 한 점 배분) 돕니다. 시작 캐릭터는 레벨 4 에 포인트가 없어 레벨업에 전투가 여러 번 필요하고(약 2분), 파일 이름 순서에 기대므로 이름을 바꾸지 마세요.
- 새 월드로 시작할 때만 결정적입니다. 이미 떠 있는 스택을 쓰려면 `E2E_AI_URL` 을 줍니다(그 월드의 상태가 이어집니다).
- 건너뛴 것: 녹화가 필요한 항목(재생 모드의 실제 AI 대사, 재생 미스로 인한 실제 장애)은 server#374, 전투 다시 보기는 서버가 전투 기록을 저장하지 않아(server#380) fixme 입니다. 실시간 `staging_updated` 적용(client#287)은 통과합니다. AI 장애 줄은 스냅샷 응답의 `ai.degraded` 를 고쳐서 확인합니다(스택을 장애로 만들 수 없음).
- 환경변수: `SERVER_DIR`(서버 체크아웃, 기본 `../server`), `E2E_AI_MODE`(mock 기본, replay), `E2E_AI_URL`, `E2E_SHOT_DIR`, `CHROMIUM_PATH`. 추가 인자는 `playwright test` 로 전달됩니다.

### 테스트 서버(8702) 대상 PHASE 2 e2e

`pnpm e2e:live` (`scripts/e2e-live.sh`) 는 **이미 떠 있는** 테스트 서버(`../play-test`, 포트 8702, 시간 60배)에 브라우저로 붙어 PHASE 2 핵심 루프를 확인합니다. 엔진을 띄우지 않으므로 `verify.sh` 기본 실행에는 들어가지 않습니다. 소유자 서버(8701)는 스크립트와 설정이 거부합니다.

- 먼저 `../play-test/refresh.sh` 로 서버·클라이언트 develop 을 최신으로 맞춥니다. 월드는 유지되므로 시나리오는 시작 상태를 가정하지 않고 서버 스냅샷을 읽어 이어갑니다.
- 시나리오(`tests/e2e-live/phase2.spec.ts`, 직렬 7개): 정착지(아르덴 성문)로 이동 → 장소 카드 상점 → 판매(인라인 확인) → 구매(거래 확인) → 이동 중 전투(지형 배경, 스킬당 버튼 하나) → 던전(알려진 입구·`던전 입장` → 방 → 보스 → 클리어 요약은 확인 뒤 새로고침해도 다시 뜨지 않음) → 부대 탭(사기·지휘 슬롯·정산 예상·급식) → 도감 → 아이템 상세 카드.
- 진형 편집기 레이아웃 확인(CLT-131): `pnpm e2e:live -g "formation editor"` 가 폰 390x844·데스크탑 1440x900 에서 배치·저장·자동 배치 복원과 가로 넘침·버튼 크기·하단 탭 가림을 확인하고 스크린샷을 `E2E_SHOT_DIR` 에 남깁니다.
- 흔적 기반 발견(주변 둘러보기·자동 발견)은 아직 없어, 던전은 서버가 이미 알려준 입구(`places.discovered_places`)로 들어갑니다. 발견 단계는 해당 이슈가 들어오면 앞에 추가합니다.
- 기다림은 서버 스냅샷 폴링이며 고정 sleep 이 없습니다. 전투가 끼어들면 자동으로 끝까지 플레이하고, 서버가 멈춘 이동은 휴식 뒤 이어갑니다. 한 번 돌리는 데 15~30분(게임 속도 60배, 던전 재입장 대기 약 23분)이 걸릴 수 있습니다.
- 환경변수: `E2E_LIVE_URL`(기본 http://localhost:8702), `E2E_SHOT_DIR`(핵심 스크린샷 저장 위치, 기본 `test-results/live-shots`), `CHROMIUM_PATH`. 추가 인자는 `playwright test` 로 전달됩니다(예: `pnpm e2e:live -g 던전`).

## 라이선스

MIT (`LICENSE` 참고)

## 에셋 팔레트

`public/assets/palette/living-world-32.gpl` 은 프로젝트 공용 32색(소유자 결정 2026-12-15)이며 **승인된 원본에서 직접 뽑은 자체 팔레트**입니다(외부 팔레트·라이선스 없음). `node scripts/assets/make-palette.mjs`(`pnpm assets:palette`)가 만듭니다: 모든 원본을 팔레트 없이 가져와 불투명 색을 모으고(아이콘 하나·스프라이트 시트는 아이콘 4개 몫, 색 가중치 = 점유율의 제곱근이라 포션 빨강·마나 파랑·약초 연두·금화 노랑·피부·어두운 외곽선 같은 작은 색상도 남음), 가중 median cut 으로 32색, 가중 k-means 12회로 다듬습니다. 원본이 바뀌면 다시 실행한 뒤 `pnpm assets:import` 로 재가져옵니다. 가져오기는 기본으로 이 팔레트에 디더링 없이 매핑하며 `--no-palette` 로 끌 수 있습니다.
