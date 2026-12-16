import { expect, test, type Page } from '@playwright/test';

/**
 * Formation editor layout on the running play-test server (CLT-131): phone 390x844 and desktop
 * 1440x900. Places the player on a cell, checks nothing spills sideways, the actions are not under
 * the bottom tab bar and every button is touch-sized, saves, then restores the automatic layout.
 * Screenshots go to E2E_SHOT_DIR (default test-results/live-shots).
 */
const SHOTS = process.env.E2E_SHOT_DIR ?? 'test-results/live-shots';
const SIZES = [
  { tag: 'phone', width: 390, height: 844, mobile: true },
  { tag: 'desktop', width: 1440, height: 900, mobile: false },
] as const;

async function openArmyTab(page: Page, mobile: boolean) {
  await page.goto('/');
  if (mobile)
    await page
      .getByRole('tab', { name: '부대' })
      .or(page.getByRole('button', { name: '부대' }))
      .first()
      .click();
  else await page.getByText('부대/전술').first().click();
}

for (const size of SIZES) {
  test(`formation editor fits at ${size.tag} ${size.width}x${size.height}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.mobile,
      isMobile: size.mobile,
    });
    const page = await context.newPage();
    await openArmyTab(page, size.mobile);
    const formation = page.getByRole('region', { name: '진형' });
    await expect(formation).toBeVisible();
    await formation.getByRole('button', { name: /\(나\)/ }).click();
    await formation.getByRole('button', { name: '열 3 행 3, 비어 있음' }).click();
    await expect(formation.getByRole('status')).toContainText('열 3 행 3');
    await page.screenshot({ path: `${SHOTS}/${size.tag}-formation-placed.png` });

    const save = formation.getByRole('button', { name: '저장' });
    await save.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${size.tag}-formation-actions.png` });

    const layout = await page.evaluate(() => {
      const region = document.querySelector('section[aria-label="진형"]')!;
      const spill = [...region.querySelectorAll('*')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1);
      }).length;
      const small = [...region.querySelectorAll('button')].filter(
        (b) => b.getBoundingClientRect().height < 40,
      ).length;
      const b = [...region.querySelectorAll('button')]
        .find((x) => x.textContent?.trim() === '저장')!
        .getBoundingClientRect();
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return {
        pageSpill: document.documentElement.scrollWidth - innerWidth,
        spill,
        small,
        saveOnTop: top?.textContent?.trim() === '저장',
      };
    });
    expect(layout).toEqual({ pageSpill: 0, spill: 0, small: 0, saveOnTop: true });

    await save.click();
    await expect(formation.getByRole('status')).toContainText('1/1명 배치');
    await page.screenshot({ path: `${SHOTS}/${size.tag}-formation-saved.png` });

    // leave the shared test world as it was: automatic placement
    await formation.getByRole('button', { name: '자동 배치로 되돌리기' }).click();
    await formation.getByRole('button', { name: '저장' }).click();
    await expect(formation.getByRole('status')).toContainText('0/1명 배치');
    await context.close();
  });
}
