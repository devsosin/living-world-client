import { expect, test, type Page } from '@playwright/test';
import {
  battleRegion,
  fight,
  moveUntilBattle,
  openTab,
  resultDialog,
  serverSnapshot,
} from '../e2e-real/helpers';

/**
 * PHASE 3 on the server's e2e stack (engine + ai-worker + scheduler-worker, `AI_MODE=mock`, high time scale; CLT-41, #78).
 * One serial story against one world: NPC talk with AI lines (✎) and template lines, a quest offer (accept / decline),
 * staging text that arrives after the event, the "AI degraded" line, a real battle with floating combat text,
 * its replay, and the nearby / travel scenes. Every wait polls what the server confirmed; nothing is mocked except the
 * one case that says so. Cases that need a recorded LLM snapshot are skipped (server #374).
 */
test.describe.configure({ mode: 'serial' });

let page: Page;
const trail: string[] = [];

const shot = async (name: string) => {
  const dir = process.env.E2E_SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/phase3-${name}.png` });
};
const aiMarks = () => page.locator('[data-staging-source="ai"]');
const dialog = () => page.getByRole('dialog', { name: /./ });
const answers = () => dialog().getByRole('list', { name: '대답' });

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.getByRole('region', { name: '캐릭터' }).first()).toContainText('레온');
});
test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus)
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
});

/**
 * The server moves on fast (high time scale): a click that races a state change is answered with a stale-version
 * rejection and the UI stays as it was. Click again until the confirmed result shows.
 */
async function clickUntil(click: () => Promise<void>, done: () => Promise<void>, timeout = 40_000) {
  await expect(async () => {
    await click();
    await done();
  }).toPass({ timeout, intervals: [300, 600, 1000] });
}

async function talkTo(npcName: string) {
  await closeTalk();
  await openTab(page, '플레이');
  await clickUntil(
    async () => {
      if (await dialog().isVisible()) return;
      await page
        .getByRole('button', { name: new RegExp(`^대화.*${npcName}`) })
        .click({ timeout: 4000 });
    },
    async () => expect(dialog()).toBeVisible({ timeout: 4000 }),
  );
  await expect(dialog().getByRole('heading', { name: npcName })).toBeVisible();
}

async function choose(label: string | RegExp, expectText: string | RegExp) {
  await clickUntil(
    async () => {
      // the answers are gone once the server has moved on (the click went through)
      if (await dialog().getByText(expectText).first().isVisible()) return;
      await answers().getByRole('button', { name: label }).click({ timeout: 4000 });
    },
    async () => expect(dialog().getByText(expectText).first()).toBeVisible({ timeout: 4000 }),
  );
}

async function closeTalk() {
  if (!(await dialog().isVisible())) return;
  await clickUntil(
    async () => {
      if (await dialog().isVisible())
        await dialog()
          .getByRole('button', { name: /^(대화 끝내기|닫기)$/ })
          .click({ timeout: 4000 });
    },
    async () => expect(dialog()).toBeHidden({ timeout: 4000 }),
  );
  await expect
    .poll(
      async () =>
        ((await serverSnapshot(page)) as unknown as { dialogue?: unknown }).dialogue ?? null,
    )
    .toBeNull();
}

test('AI 상태: 서버가 mock AI 로 켜져 있고 스냅샷이 그대로 알려 준다', async () => {
  const res = await page.request.get('/api/ai/status');
  expect(res.ok()).toBe(true);
  const status = (await res.json()) as { mode: string; breaker: string };
  expect(status.mode).toBe('mock');
  const snap = (await serverSnapshot(page)) as unknown as {
    ai?: { mode: string; degraded: boolean };
  };
  expect(snap.ai).toMatchObject({ mode: 'mock', degraded: false });
  await expect(page.locator('[data-ai-degraded]')).toHaveCount(0);
});

test('시작 무기를 고른다(검)', async () => {
  await closeTalk(); // a stack that is already running may still have a talk open
  await openTab(page, '캐릭터');
  const choice = page.getByRole('region', { name: '시작 무기 선택' });
  if (!(await choice.isVisible())) return; // an already running stack may have chosen one
  await choice.getByRole('listitem').filter({ hasText: /검/ }).first().getByRole('button').click();
  await choice.getByRole('button', { name: /\(으\)로 시작$/ }).click();
  await expect(choice).toBeHidden();
});

test('NPC 대화: 템플릿 대사로 열리고, 서버가 AI 대사로 바꾸면 다시 불러온 화면에 ✎ 가 붙는다. 대답은 템플릿이다', async () => {
  test.setTimeout(180_000);
  await closeTalk();
  const line = () => dialog().locator('p[aria-live="polite"]');
  await talkTo('경비 대장 브란');
  // the talk opens at once with the server's template line: no mark
  await expect(line()).toBeVisible();
  await expect(line().locator('[data-staging-source]')).toHaveCount(0);
  const template = (await line().innerText()).trim();
  expect(template.length).toBeGreaterThan(5);
  await shot('dialogue-template-line');
  // the AI (mock) restages the line a few seconds later; the snapshot of the open talk carries it (docs 15)
  await expect
    .poll(
      async () =>
        (
          (await serverSnapshot(page)) as unknown as {
            dialogue?: { line?: { source: string; text: string } };
          }
        ).dialogue?.line?.source,
      { timeout: 60_000, intervals: [1000] },
    )
    .toBe('ai');
  // a reconnect (reload) shows it: a quiet ✎ plus words for screen readers, same choices
  await page.reload();
  await expect(line().locator('[data-staging-source="ai"]')).toHaveCount(1);
  await expect(line().getByText('(AI 연출)')).toBeAttached();
  expect((await line().innerText()).trim()).not.toBe(template);
  await expect(line()).toContainText('성문은 내가 지킨다');
  await expect(answers().getByRole('button')).not.toHaveCount(0);
  await shot('dialogue-ai-line');
  await closeTalk();
});

// Not yet true: the client ignores the live `staging_updated` (client #287), so the ✎ only shows after a reload.
test.fixme('NPC 대화: 서버가 AI 대사로 바꾸면 새로고침 없이 그 자리에서 ✎ 로 바뀐다 (client #287)', async () => {
  await closeTalk();
  await talkTo('경비 대장 브란');
  await expect(dialog().locator('p[aria-live="polite"] [data-staging-source="ai"]')).toHaveCount(
    1,
    {
      timeout: 60_000,
    },
  );
  await closeTalk();
});

test('NPC 대화: 대답으로 이어지는 줄은 서버 템플릿 문장이다', async () => {
  await closeTalk();
  await talkTo('경비 대장 브란');
  await choose('바깥 길은 안전한가?', '순찰이 돈다');
  await expect(dialog().locator('p[aria-live="polite"]')).toContainText('순찰이 돈다');
  await closeTalk();
});

test('퀘스트 제안: 거절하면 대화가 닫히고 제안이 남지 않으며, 다시 청하면 수락할 수 있다', async () => {
  const questKinds = async () =>
    (
      (await (await page.request.get('/api/worlds/dev/events?limit=300')).json()) as {
        events: Array<{ kind: string }>;
      }
    ).events
      .map((e) => e.kind)
      .filter((k) => k.startsWith('quest'));
  const before = await questKinds();
  await talkTo('경비 대장 브란');
  await choose('도울 만한 일이 있나?', '맡겠다.');
  // the offer is the server's template text (the AI only phrases it); the choices are the server's
  await expect(dialog()).toContainText('골드'); // the reward is the server's number
  await expect(answers().getByRole('button', { name: '맡겠다.' })).toBeVisible();
  await expect(answers().getByRole('button', { name: '지금은 어렵다.' })).toBeVisible();
  await shot('quest-offer');
  // decline: nothing is accepted, the talk ends with the NPC's farewell
  await choose('지금은 어렵다.', /마음이 서면 다시 찾아와라/);
  await expect(answers().getByRole('button', { name: '맡겠다.' })).toHaveCount(0);
  await shot('quest-declined');
  expect(await questKinds()).toEqual(before);
  await closeTalk();
  // the declined offer is not pushed again at once: the captain no longer lists it
  await talkTo('경비 대장 브란');
  await expect(
    answers().getByRole('button', { name: '성문 순찰을 도울 일이 있나?' }),
  ).toBeVisible();
  await expect(answers().getByRole('button', { name: '도울 만한 일이 있나?' })).toHaveCount(0);
  await closeTalk();
  // another NPC's offer: accept
  await talkTo('주점 주인 마르타');
  await choose('도울 만한 일이 있나?', '맡겠다.');
  await expect(dialog()).toContainText('골드');
  const accept = answers().getByRole('button', { name: '맡겠다.' });
  await clickUntil(
    async () => {
      if ((await accept.count()) > 0) await accept.click({ timeout: 4000 });
    },
    async () => expect(accept).toHaveCount(0, { timeout: 4000 }),
  );
  await shot('quest-accepted');
  await closeTalk();
  await expect.poll(questKinds).not.toEqual(before);
});

/** Newest page the client loads at start (HISTORY_LIMIT): the events whose AI text the server has already swapped in. */
const newestStaged = async () => {
  const res = await page.request.get('/api/worlds/dev/events?limit=50');
  const { events } = (await res.json()) as {
    events: Array<{ seq: number; kind: string; staging?: { source: string } }>;
  };
  return events.filter(
    (e) => /^(world_event_|war_report)/.test(e.kind) && e.staging?.source === 'ai',
  );
};

test('연출 문구가 늦게 도착한다(서버 계약): 사건은 템플릿 문장으로 나가고, 뒤따르는 staging_updated 로 AI 문장이 붙는다', async () => {
  test.setTimeout(240_000);
  await page.reload();
  await openTab(page, '플레이');
  // 1. events go out as template text and the AI text follows as a new `staging_updated` event (new seq)
  await expect
    .poll(
      async () => {
        const res = await page.request.get('/api/worlds/dev/events?limit=100');
        const { events } = (await res.json()) as {
          events: Array<{ kind: string; payload: { event_seq?: number } }>;
        };
        return events.filter((e) => e.kind === 'staging_updated').length;
      },
      { timeout: 120_000, intervals: [1000] },
    )
    .toBeGreaterThan(0);
  // 2. the stored event now carries the AI text (source ai) next to the plain template text
  await expect
    .poll(async () => (await newestStaged()).length, { timeout: 120_000, intervals: [1000] })
    .toBeGreaterThan(0);
  await shot('staging-late');
});

// The client applies the AI text only through a re-read of the newest page (useStagingRefresh, every ~30 s snapshot refresh).
// At e2e speed the newest 50 events turn over in seconds, so the live `staging_updated` push has to be applied (client #287).
test.fixme('연출 문구가 늦게 도착한다: 새로고침 없이 템플릿 줄이 그 자리에서 ✎ 로 바뀐다 (client #287)', async () => {
  await page.reload();
  const before = await aiMarks().count();
  await expect.poll(() => aiMarks().count(), { timeout: 120_000 }).toBeGreaterThan(before);
});

test('AI 장애 문구: degraded 이면 한 줄 안내가 뜨고 이야기는 계속된다', async () => {
  // Faked on the wire: the stack cannot be made to fail on demand (a real one needs a replay miss, see the skipped case).
  await page.route('**/api/worlds/dev/snapshot*', async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { ai?: { mode: string; degraded: boolean } };
    body.ai = { mode: body.ai?.mode ?? 'mock', degraded: true };
    await route.fulfill({ response: res, json: body });
  });
  await page.reload();
  await openTab(page, '플레이');
  const note = page.locator('[data-ai-degraded]');
  await expect(note).toBeVisible();
  await expect(note).toContainText('기본 문구로 이어 갑니다');
  await shot('ai-degraded');
  // the log keeps going with template text; the actions stay available
  await expect(page.getByRole('button', { name: /^대화/ }).first()).toBeEnabled();
  await page.unroute('**/api/worlds/dev/snapshot*');
  await page.reload();
  await expect(page.locator('[data-ai-degraded]')).toHaveCount(0);
});

test.skip('AI 장애(실제): 재생 스냅샷에 없는 요청은 템플릿으로 진행하고 degraded 안내가 뜬다 — 녹화 필요(server #374)', () => {});
test.skip('AI 문장(재생): 녹화한 대사가 그대로 ✎ 로 나온다 — 녹화 필요(server #374)', () => {});

const WALKS: Array<[number, number]> = [
  [24, 60],
  [20, 64],
  [26, 58],
  [22, 56],
  [28, 62],
];

test('이동 장면과 주변 장면: 걷는 동안 이동 장면이 서버 이동을 따라 그려진다', async () => {
  test.setTimeout(300_000);
  await openTab(page, '주변');
  const scene = page.getByRole('region', { name: '주변' });
  await expect(scene).toBeVisible();
  await expect(scene.getByRole('group', { name: '방위별 목록' })).toBeVisible();
  await shot('surroundings-idle');
  await openTab(page, '플레이');
  let sawTravel = false;
  const watch = setInterval(() => {
    void page
      .getByRole('region', { name: '이동 장면' })
      .isVisible()
      .then((v) => (sawTravel ||= v))
      .catch(() => undefined);
  }, 200);
  try {
    await moveUntilBattle(page, WALKS);
  } finally {
    clearInterval(watch);
  }
  expect(sawTravel).toBe(true);
  await expect(battleRegion(page)).toBeVisible();
});

test('전투: 떠오르는 전투 글자(피해·스킬 피해·빗나감)와 결과 패널', async () => {
  test.setTimeout(300_000);
  // collect the kinds of floating text the field draws while the fight runs
  await page.evaluate(() => {
    const w = window as unknown as { __pops: Set<string> };
    w.__pops = new Set();
    new MutationObserver(() => {
      document.querySelectorAll('[data-testid="damage-fx"]').forEach((n) => {
        w.__pops.add(`${n.getAttribute('data-kind')}:${n.textContent}`);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await expect(battleRegion(page)).toBeVisible();
  await shot('battle');
  const log = await fight(page, { skill: 'repeat' });
  const pops = await page.evaluate(() => [
    ...(window as unknown as { __pops: Set<string> }).__pops,
  ]);
  trail.push(`floating texts: ${pops.join(', ')}`);
  expect(pops.some((p) => /^(hit|crit|miss|skill):/.test(p))).toBe(true);
  // the number is the server's damage; a hit reads "-N", a skill hit "-N" too (sky blue), a crit has a word
  for (const p of pops)
    expect(p).toMatch(/^(hit|crit|miss|heal|skill):(-\d+|치명타 -\d+|빗나감|힐 \+\d+)$/);
  if (log.usedSkill) expect(pops.some((p) => p.startsWith('skill:'))).toBe(true);
  await shot('battle-result');
  await resultDialog(page)
    .getByRole('button', { name: /확인|닫기|계속/ })
    .first()
    .click();
  await expect(battleRegion(page)).toBeHidden();
});

// The stack saves no battle record although `replay_available` is true (server #380); the replay UI itself is covered
// against fixtures by tests/e2e-real/replay.spec.ts.
test.fixme('전투 다시 보기: 끝난 전투가 기록 목록에 오르고 서버 기록 그대로 재생된다 (server #380)', async () => {
  test.setTimeout(120_000);
  const me = ((await serverSnapshot(page)) as unknown as { character: { id: number } }).character
    .id;
  await expect
    .poll(
      async () =>
        (
          (await (await page.request.get(`/api/characters/${me}/battles?limit=5`)).json()) as {
            battles: unknown[];
          }
        ).battles.length,
      { timeout: 60_000, intervals: [500] },
    )
    .toBeGreaterThan(0);
  await openTab(page, '플레이');
  await clickUntil(
    async () => {
      if (!(await page.getByRole('dialog', { name: '전투 기록' }).isVisible()))
        await page.getByRole('button', { name: '지난 전투 기록' }).click({ timeout: 4000 });
    },
    async () =>
      expect(page.getByRole('dialog', { name: '전투 기록' })).toBeVisible({ timeout: 4000 }),
  );
  const records = page.getByRole('dialog', { name: '전투 기록' });
  await records
    .getByRole('list', { name: '전투 기록 목록' })
    .getByRole('button', { name: /다시 보기/ })
    .first()
    .click();
  const slider = page.getByRole('slider', { name: '재생 위치' });
  await expect(slider).toBeVisible();
  expect(Number(await slider.getAttribute('max'))).toBeGreaterThan(0);
  await slider.fill((await slider.getAttribute('max')) as string);
  await shot('replay');
});
