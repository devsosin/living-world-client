# living-world-client

Web client (SPA) for the "Living World" AI text RPG. Public, MIT. Currently a layout shell with stub adapters; no game features yet.

## Stack

React 19, TypeScript (strict), Vite 8 SPA, Tailwind CSS 4, TanStack Query (server state), Zustand (UI state), Vitest + Testing Library + MSW, Playwright (e2e). pnpm with exact-pinned versions; Node >= 22.12. TypeScript is held at 6.0.3 because typescript-eslint does not support 7 yet.

## Structure (clean architecture)

Chosen over the `harness:frontend` Vite preset layout (`routes/`, `components/`, `features/`, `lib/api`): this is a single-screen realtime game with a WebSocket and no routes, and the user wants clear layers with a free UI style. Preset rules that still apply: TanStack Query for server state, Zustand for UI state only, MSW, a11y, tests.

```text
src/
├── domain/          # pure TS: game types, presentation rules (tabs). No React, no fetch
├── application/     # use cases + ports.ts (ApiPort, RealtimePort). Depends on domain only
├── infrastructure/  # adapters implementing ports
│   ├── http/        #   fetch client (httpApi)
│   ├── realtime/    #   GameSocket (WebSocket; resume from last event seq / snapshot resync; stub)
│   └── mocks/       #   MSW handlers + node server (dev/test only)
├── state/           # Zustand vanilla stores (UI-only state). TanStack Query hooks live in ui/hooks (state must not import react-query)
├── ui/              # React. layout/ (shell, tabs), hooks/ (React bindings of stores),
│   │                #   common/scene/: scene pieces shared by the 주변 tab and the travel view (backdrop, character, marker)
│   └── features/    #   game-screen, world-news, map, bestiary (play log/actions go in game-screen)
├── app/             # composition root (composition.ts) + providers (App.tsx)
├── styles/          # Tailwind entry, layout ratio CSS variables
└── test/            # Vitest setup
tests/e2e/           # Playwright
scripts/verify.sh
```

### Dependency rule (inward only, enforced by `eslint.config.js`)

| Layer            | May import                       | Must not import                                                                      |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| `domain`         | nothing in `src/`                | React, zustand, TanStack, every other layer                                          |
| `application`    | `domain`                         | React, zustand, TanStack, infrastructure, state, ui, app                             |
| `infrastructure` | `domain`, `application`          | React, state libs, state, ui, app                                                    |
| `state`          | `domain`, `application`          | React, `zustand` hooks (use `zustand/vanilla`), react-query, infrastructure, ui, app |
| `ui`             | `domain`, `application`, `state` | infrastructure, app; a feature folder must not import another feature                |
| `app`            | everything                       | — (only place that wires adapters to ports)                                          |

- Cross-folder imports use the `@/` alias (`../../x` is rejected) so the layer stays visible.
- Use cases take ports as arguments; `app/composition.ts` builds the adapters and passes them in. UI never constructs adapters.
- Why: a rule that is not a lint error erodes; the engine contract (server authoritative) lives in `application` + `infrastructure`, so a UI rewrite does not touch it.
- Add a feature: types in `domain` → port/use case in `application` → adapter in `infrastructure` (+ MSW handler) → store/query in `state` → components in `ui/features/<name>` → wire in `app`.

Desktop: left game screen, right news/map/bestiary stack; mobile (below `md`): bottom tabs.

## Accounts (#80)

Entry flow (`ui/features/account`, gate in `app/App.tsx`): guest account → recovery code shown once → character name → game; expired session → recovery code. Spec: server `docs/accounts.md`. Off unless `VITE_ACCOUNTS=1` (a server still serving the pre-account owner character must not be put behind sign-up); `pnpm dev:mock` turns it on. The session token lives in local storage and goes out only as `Authorization: Bearer` / the `bearer.<token>` WebSocket subprotocol. The first-run guide cards mount with the game, so they start after character creation.

## Rules

- **The server owns all state.** The client sends actions over HTTPS and subscribes to confirmed state over WebSocket. No optimistic updates of game state: UI changes only after a server-confirmed event/snapshot (pending/disabled buttons are fine). Never compute authoritative results client-side.
- Server data lives in TanStack Query / the event stream, never copied into Zustand; Zustand holds UI state only.
- MSW lives in `infrastructure/mocks` and must not reach production bundles.
- Specs live in `../docs/design/` (relative to the workspace): `10-ui-desktop.md`, `11-ui-mobile-and-actions.md`, `15-data-and-contracts.md`. Change docs first, then code.
- Screen/API/MSW/PWA conventions: `harness:frontend` skill.
- Do not commit `node_modules/`, `dist/`, `test-results/`.

## Commands

Host has no `pnpm`: install into `~/.local` (`npm i -g --prefix ~/.local pnpm`, add `~/.local/bin` to PATH). Verified with pnpm 12.29.0, Node 22.

```sh
pnpm install
pnpm dev          # /api and /ws proxy to API_PROXY_TARGET (default http://localhost:8080)
pnpm dev:mock     # no server: MSW mock world in the browser (dev only), shortcuts on window.__mock (see README "목 모드")
scripts/verify.sh # typecheck, lint, unit test, build, bundle size budget (scripts/check-bundle-size.mjs; local CI, no GitHub Actions)
scripts/verify.sh --e2e   # also Playwright (first: pnpm exec playwright install chromium; e2e not run in this task)
scripts/verify.sh --quick   # per-PR: typecheck + eslint on changed files + `vitest related` (changed vs origin/develop); no build
```

Assets from `../pixel_art`: `pnpm assets:import:pixel-art` (the one importer with `--from`; the approved drafts are listed one by one in `scripts/assets/pixel-art-sources.json`, the rest still comes from `../docs` originals). Procedure and rules: README "자산 가져오기".

Battle render benchmark (dev only, `bench.html`): `pnpm bench:battle -- --sizes 1000v1000 --profiles mobile` (Playwright; mobile = 4x CPU throttle).

Individual: `pnpm typecheck | lint | test | build | e2e | format`. Clean `node_modules/`, `dist/`, `test-results/` after task runs.

## Workflow

- Branch flow: feature branch → PR to `develop` → `develop` → `deploy` → `main` via PRs. Never commit to `develop`, `deploy` or `main` directly; no force-push.
- Verification policy (verify cost is dominated by the jsdom environment; `*.test.ts` run in node, `*.test.tsx` and the `DOM_TS_TESTS` list in `vite.config.ts` run in jsdom — a new `.test.ts` that needs `document`/`window`/relative-URL `fetch` goes into that list):
  - Per PR: `scripts/verify.sh --quick` before opening it. A change to `vite.config.ts`, `src/test/setup.ts` or `src/domain` makes `related` select (nearly) every test; that is expected.
  - Full `scripts/verify.sh` (with build): once per batch on the combined branches, and once after merges into `develop`.
  - Merge tasks do not re-run per-PR checks when the branch already passed and `develop` has not moved since; if `develop` moved, run the full verify after the merge.
- Deployment is out of scope for now.

## Issues

- Follow the `harness:github-issue` skill as-is; this repo's config is `.claude/github-issue.yml` (prefix `CLT`). Large work is an epic with sub-issues (`--parent`); one issue = one PR.
- Cross-repo work: an epic in the repo that owns most of it, with a sub-issue in each repo; link the `docs/design/…` file. Design changes get their docs sub-issue first.
- Labels, milestones and templates come from the config and the repo (`.github/` arrives with branch `chore/github-issue-setup`); no separate rule set here.
