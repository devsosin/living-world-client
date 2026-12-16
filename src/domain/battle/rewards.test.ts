import { rewardLines } from './rewards';

const win = (experience: number, gold: number, drops: string[] = []) =>
  ({ type: 'victory', experience, gold, drops }) as const;

describe('rewardLines', () => {
  it('notes the boss share included in the experience', () => {
    expect(
      rewardLines({ type: 'victory', experience: 80, boss_experience: 50, gold: 0, drops: [] }),
    ).toEqual(['경험치 +80 (보스 +50 포함)']);
  });

  it('lists every non-zero reward with item names', () => {
    expect(rewardLines(win(30, 12, ['wolf_pelt']))).toEqual([
      '경험치 +30',
      '골드 +12',
      '드롭: 늑대 가죽',
    ]);
  });

  it('hides zero lines', () => {
    expect(rewardLines(win(0, 12))).toEqual(['골드 +12']);
    expect(rewardLines(win(30, 0))).toEqual(['경험치 +30']);
  });

  it('says nothing was gained when everything is zero', () => {
    expect(rewardLines(win(0, 0))).toEqual(['얻은 것은 없다']);
  });

  it('does not show the raw id of an unknown drop', () => {
    expect(rewardLines(win(0, 0, ['moon_stone']))).toEqual(['드롭: 알 수 없는 아이템']);
  });

  it('names drops from the catalog the server sent', () => {
    const catalog = { items: [{ id: 'moon_stone', name: '달빛 돌' }] };
    expect(rewardLines(win(0, 0, ['moon_stone']), catalog)).toEqual(['드롭: 달빛 돌']);
  });
});
