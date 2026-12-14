import { expect, test } from '@playwright/test';

test('shell renders; desktop shows all panels, mobile switches by tab', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveTitle('살아 있는 세계');

  if (info.project.name === 'desktop') {
    // 1280 px is a medium desktop: the reference column is tabs (see layout.spec.ts for wide).
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeVisible();
    await expect(page.getByRole('region', { name: '세계 소식' })).toBeVisible();
    await expect(page.getByRole('region', { name: '지도' })).toBeHidden();
    await expect(page.getByRole('tablist', { name: '화면 전환' })).toBeHidden();
    await page.getByRole('tab', { name: '지도' }).click();
    await expect(page.getByRole('region', { name: '지도' })).toBeVisible();
  } else {
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeVisible();
    await expect(page.getByRole('region', { name: '지도' })).toBeHidden();
    await page.getByRole('tab', { name: '지도' }).click();
    await expect(page.getByRole('region', { name: '지도' })).toBeVisible();
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeHidden();
  }
});
