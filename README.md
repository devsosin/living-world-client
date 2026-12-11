# 살아 있는 세계 (Living World) 클라이언트

지속되는 공유 세계를 가진 AI 텍스트 RPG 의 웹 클라이언트입니다. 모든 상태는 Rust 서버가 소유하며, 클라이언트는 HTTPS 로 행동을 보내고 WebSocket 으로 확정된 상태를 구독합니다. 현재는 레이아웃 골격만 있고 게임 기능은 없습니다.

## 스택

- React 19, TypeScript (strict), Vite 8 SPA
- Tailwind CSS 4
- TanStack Query (서버 상태), Zustand (UI 상태)
- WebSocket 은 React 밖의 순수 TS 모듈 (`src/net/GameSocket.ts`, 현재 스텁)
- 지도: SVG + d3-zoom 예정 (미구현)
- 테스트: Vitest, Testing Library, MSW, Playwright
- 패키지 매니저: pnpm (버전은 모두 정확히 고정)

TypeScript 는 typescript-eslint 가 7 을 아직 지원하지 않아 6.0.3 으로 고정했습니다.

## 구조

```text
src/
├── domain/   # 도메인 타입 (프레임워크 비의존)
├── net/      # HTTPS 클라이언트, GameSocket (프레임워크 비의존)
├── state/    # Zustand vanilla 스토어 (프레임워크 비의존)
├── ui/       # React 컴포넌트 (layout/, panels/) — 프레임워크 교체 시 바뀌는 영역
├── app/      # 앱 루트와 프로바이더
├── styles/   # Tailwind 진입 CSS, 레이아웃 비율 CSS 변수
├── mocks/    # MSW 핸들러
└── test/     # 테스트 공통 설정
tests/e2e/    # Playwright
```

`domain`, `net`, `state` 는 React 를 import 할 수 없습니다 (ESLint 로 강제). 프레임워크를 바꿔도 `ui`, `app` 만 교체하면 됩니다.

레이아웃은 데스크톱에서 좌우 1:1 로 나뉩니다. 왼쪽은 게임 화면이며, 오른쪽은 세계 소식, 지도, 도감이 1:3:2 로 쌓입니다. 비율은 `src/styles/index.css` 의 CSS 변수로 조정합니다. 모바일 (`md` 미만) 에서는 하단 탭 (게임 / 소식 / 지도 / 도감) 으로 전환합니다.

## 스크립트

| 명령             | 설명                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev`       | 개발 서버 (`/api`, `/ws` 는 `API_PROXY_TARGET` 으로 프록시, 기본 `http://localhost:8080`) |
| `pnpm build`     | 타입 검사 후 프로덕션 빌드                                                                |
| `pnpm lint`      | ESLint                                                                                    |
| `pnpm typecheck` | `tsc -b`                                                                                  |
| `pnpm test`      | Vitest 단위·컴포넌트 테스트                                                               |
| `pnpm e2e`       | Playwright 스모크 테스트 (데스크톱·모바일)                                                |
| `pnpm format`    | Prettier 적용                                                                             |

처음 한 번은 `pnpm exec playwright install chromium` 이 필요합니다.

## 라이선스

MIT (`LICENSE` 참고)
