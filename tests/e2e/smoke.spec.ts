import { expect, test } from '@playwright/test';

test('shell renders; desktop shows all panels, mobile switches by tab', async ({ page }, info) => {
  await page.goto('/');
  await expect(page).toHaveTitle('살아 있는 세계');

  if (info.project.name === 'desktop') {
    for (const name of ['게임 화면', '세계 소식', '지도', '도감']) {
      await expect(page.getByRole('region', { name: name })).toBeVisible();
    }
    await expect(page.getByRole('tablist')).toBeHidden();
  } else {
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeVisible();
    await expect(page.getByRole('region', { name: '지도' })).toBeHidden();
    await page.getByRole('tab', { name: '지도' }).click();
    await expect(page.getByRole('region', { name: '지도' })).toBeVisible();
    await expect(page.getByRole('region', { name: '게임 화면' })).toBeHidden();
  }
});
