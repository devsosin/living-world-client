# living-world-client

Web client (SPA) for the "Living World" AI text RPG. Public, MIT. Skeleton (layout shell, no game features) lives on branch `agent/261211-162336` until merged into `develop`.

## Stack

React 19, TypeScript (strict), Vite 8 SPA, Tailwind CSS 4, TanStack Query (server state), Zustand (UI state), Vitest + Testing Library + MSW, Playwright (e2e). pnpm with exact-pinned versions; Node >= 22.12. TypeScript is held at 6.0.3 because typescript-eslint does not support 7 yet.

## Layout

```text
src/
├── domain/   # domain types (no framework)
├── net/      # HTTPS client, GameSocket (no framework)
├── state/    # Zustand vanilla stores (no framework)
├── ui/       # React components (layout/, panels/)
├── app/      # app root, providers
├── styles/   # Tailwind entry, layout ratio CSS variables
├── mocks/    # MSW handlers
└── test/     # test setup
tests/e2e/    # Playwright
```

`domain`, `net`, `state` must not import React (enforced by ESLint). Desktop: left game screen, right news/map/bestiary stack; mobile (below `md`): bottom tabs.

## Rules

- **The server owns all state.** The client sends actions over HTTPS and subscribes to confirmed state over WebSocket; never compute authoritative results client-side.
- Specs live in `../docs/design/` (relative to the workspace): `10-ui-desktop.md`, `11-ui-mobile-and-actions.md`, `15-data-and-contracts.md`. Change docs first, then code.
- Screen/API/MSW/PWA conventions: `harness:frontend` skill.
- Do not commit `node_modules/`, `dist/`, `test-results/`.

## Commands

Host has `node` but **no `pnpm`** (not verified: none of these were run in this task).

```sh
pnpm install
pnpm dev          # /api and /ws proxy to API_PROXY_TARGET (default http://localhost:8080)
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm e2e          # Playwright
scripts/verify.sh # (planned) runs typecheck/lint/test/build; CI is local, no GitHub Actions
```

## Workflow

- Branch flow: feature branch → PR to `develop` → `develop` → `deploy` → `main` via PRs. Never commit to `develop`, `deploy` or `main` directly; no force-push.
- Run `scripts/verify.sh` (or the commands above) before opening a PR.
- Deployment is out of scope for now.

## Issues

- File issues here with `harness:github-issue` (config `.claude/github-issue.yml`, prefix CLI); one issue = one PR; larger work = epic + sub-issues. PR title = issue title, `Closes #N`.
- Labels: one `type:`, `area:`, `priority:` P0–P2, `status:` needs-decision / blocked. Milestones `PHASE 0`–`PHASE 4` (from `docs/design/17-mvp-roadmap.md`).
- Cross-repo work: one issue per repo, linked both ways, each linking the `docs/design/…` file. Templates arrive with branch `chore/github-issue-setup`.
