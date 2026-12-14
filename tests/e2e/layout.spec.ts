import { expect, test } from '@playwright/test';

// The app fits the viewport (no page scrollbar); only inner panels scroll. Layout by width:
// phone < 1024 (bottom tabs), medium 1024..1699 (reference tabs), wide >= 1700 (stacked, 21:9).
const SIZES = [
  { w: 1280, h: 800, mode: 'medium' },
  { w: 1440, h: 900, mode: 'medium' },
  { w: 1512, h: 982, mode: 'medium' },
  { w: 1920, h: 1080, mode: 'wide' },
  { w: 2560, h: 1080, mode: 'wide' },
  { w: 390, h: 844, mode: 'phone' },
] as const;

for (const { w, h, mode } of SIZES) {
  test(`${w}x${h} (${mode}): no page scroll, right panels follow the layout`, async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'mobile', 'sets its own viewport sizes');
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeVisible();

    // Stress: a long play log full of visually hidden (sr-only, absolutely positioned) text, the
    // thing that used to stretch the document past the viewport.
    await page.evaluate(() => {
      const scroller = document.querySelector('[aria-label="플레이 로그"] > div[tabindex]')!;
      for (let i = 0; i < 300; i += 1) {
        const row = document.createElement('p');
        row.innerHTML = `<span class="sr-only">여정: </span>줄 ${i}`;
        scroller.appendChild(row);
      }
    });

    const m = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      sw: document.documentElement.scrollWidth,
      bsh: document.body.scrollHeight,
      ih: innerHeight,
      iw: innerWidth,
    }));
    expect(m.sh).toBeLessThanOrEqual(m.ih);
    expect(m.bsh).toBeLessThanOrEqual(m.ih);
    expect(m.sw).toBeLessThanOrEqual(m.iw);

    const refTabs = page.getByRole('tablist', { name: '자료 전환' });
    const phoneTabs = page.getByRole('tablist', { name: '화면 전환' });
    const map = page.getByRole('region', { name: '지도' });
    const news = page.getByRole('region', { name: '세계 소식' });
    if (mode === 'wide') {
      await expect(refTabs).toBeHidden();
      await expect(phoneTabs).toBeHidden();
      await expect(news).toBeVisible();
      await expect(map).toBeVisible();
      await expect(page.getByRole('region', { name: '도감' })).toBeVisible();
    } else if (mode === 'medium') {
      await expect(phoneTabs).toBeHidden();
      await expect(refTabs).toBeVisible();
      await expect(news).toBeVisible();
      await expect(map).toBeHidden();
      await refTabs.getByRole('tab', { name: '지도' }).click();
      await expect(map).toBeVisible();
      await expect(news).toBeHidden();
      // The play log stays visible next to the tabs.
      await expect(page.getByRole('region', { name: '플레이 로그' })).toBeVisible();
    } else {
      await expect(refTabs).toBeHidden();
      await expect(phoneTabs).toBeVisible();
      await expect(map).toBeHidden();
    }
  });
}
