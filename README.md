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

| 명령                | 설명                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev`          | 개발 서버 (`/api`, `/ws` 는 `API_PROXY_TARGET` 으로 프록시, 기본 `http://localhost:8080`) |
| `pnpm build`        | 타입 검사 후 프로덕션 빌드                                                                |
| `pnpm lint`         | ESLint                                                                                    |
| `pnpm typecheck`    | `tsc -b`                                                                                  |
| `pnpm test`         | Vitest 단위·컴포넌트 테스트                                                               |
| `pnpm e2e`          | Playwright 스모크 테스트 (데스크톱·모바일)                                                |
| `pnpm e2e:real`     | 실서버(world-engine) 연결 PHASE 0 시나리오 (아래 "실서버 e2e")                            |
| `pnpm format`       | Prettier 적용                                                                             |
| `scripts/verify.sh` | typecheck, lint, test, build 일괄 실행 (`--e2e` Playwright, `--e2e-real` 실서버 e2e 포함) |

처음 한 번은 `pnpm exec playwright install chromium` 이 필요합니다.

## 실서버 e2e

`pnpm e2e:real` (`scripts/e2e-real.sh`) 은 서버 저장소의 `world-engine` 을 빌드해 띄우고(`cargo build -p world-engine`), 같은 월드를 처음부터 끝까지 플레이합니다. 개발 전용이며 `scripts/verify.sh` 기본 실행에는 들어가지 않습니다(`--e2e-real` 로 선택).

- 데스크톱·폰 뷰포트마다 엔진과 Vite 개발 서버를 따로 띄웁니다(엔진 18181/18182, 웹 4191/4192). 엔진은 매번 새로 시작하므로 메모리 월드가 초기 상태에서 출발합니다. 엔진은 `WORLD_ENGINE_SEED`(기본 7), `WORLD_ENGINE_TIME_SCALE`(기본 600)로 뜹니다.
- 시나리오(`tests/e2e-real/phase0.spec.ts`): 로드 → 지도에서 이동(미리보기 → 확인, 더블 클릭은 한 번만 반영) → 조우 → 전투 화면(전투 중 새로고침 복구, 게임 시각 정지) → 화염구·탭 이동·포획 → 결과 패널 → 부대 패널에 편입 → 새로고침 → 부대 유닛과 함께 전투 → 가장자리 도주.
- 시드는 조우·전투 난수를 고정하지만 전투는 실시간이라 입력 타이밍에 따라 포획이 실패하거나 적이 먼저 쓰러질 수 있습니다. 시나리오는 이 경우 다음 조우로 다시 시도합니다(최대 5회).
- 환경변수: `SERVER_DIR`(서버 체크아웃, 기본 `../server`; 깨끗한 `develop` 권장), `CARGO_TARGET_DIR`(서버 빌드 캐시), `WORLD_ENGINE_BIN`(빌드 생략), `CHROMIUM_PATH`(번들 Chromium 이 없을 때 미리 설치된 Chromium 실행 파일). 추가 인자는 `playwright test` 로 전달됩니다(예: `pnpm e2e:real --project=desktop`).
- 실패 시 스크린샷·trace 는 `test-results/real/` 에, 서버 이벤트 기록은 테스트 출력(`trail`)에 남습니다. 단계별 스크린샷도 같은 폴더에 저장됩니다(커밋하지 않음).

## 라이선스

MIT (`LICENSE` 참고)
