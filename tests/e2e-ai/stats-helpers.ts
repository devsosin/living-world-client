import { expect, type Page } from '@playwright/test';
import { openTab, serverSnapshot } from '../e2e-real/helpers';

/** The slice of the server snapshot the stats specs read (the source of truth the UI is checked against). */
export interface CharLite {
  level: number;
  exp: number;
  unspent_points?: number;
  base_stats?: Array<{ id: string; total: number }>;
  attributes?: Array<{ id: string; value: number }>;
  training?: Array<{
    stat: string;
    progress: number;
    next_at: number;
    gained: number;
    cap: number;
    daily_left: number;
  }>;
}

export const baseStatLabel = (id: string) =>
  ({ str: '힘', vit: '체력', agi: '민첩', int: '지능' })[id as 'str'] ?? id;

export const character = async (page: Page) =>
  ((await serverSnapshot(page)) as unknown as { character: CharLite }).character;

export const shotTo = async (page: Page, name: string) => {
  const dir = process.env.E2E_SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/stats-${name}.png` });
};

/** Opens the 능력 sheet (phone: character tab, desktop: left panel) and returns it. */
export async function openAbilities(page: Page) {
  await openTab(page, '캐릭터');
  const tab = page.getByRole('tab', { name: '능력', exact: true }).filter({ visible: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
  await expect(page.getByRole('region', { name: '능력' })).toBeVisible();
  return page.getByRole('region', { name: '능력' });
}

/** A fresh stack starts with the weapon choice open; take the sword. A stack another spec used has chosen already. */
export async function chooseSwordIfOffered(page: Page) {
  await openTab(page, '캐릭터');
  const choice = page.getByRole('region', { name: '시작 무기 선택' });
  if (!(await choice.isVisible())) return;
  await choice.getByRole('listitem').filter({ hasText: /검/ }).first().getByRole('button').click();
  await choice.getByRole('button', { name: /\(으\)로 시작$/ }).click();
  await expect(choice).toBeHidden();
}
