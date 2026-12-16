import { MOBILE_TABS, shownTab } from './tabs';

describe('shownTab', () => {
  it('keeps the selected tab outside a battle', () => {
    for (const t of MOBILE_TABS) expect(shownTab(t.id, false)).toBe(t.id);
  });

  it('marks the play tab for every game-column tab during a battle', () => {
    expect(shownTab('play', true)).toBe('play');
    expect(shownTab('character', true)).toBe('play');
    expect(shownTab('army', true)).toBe('play');
  });

  it('leaves map, 주변 and bestiary alone during a battle', () => {
    expect(shownTab('map', true)).toBe('map');
    expect(shownTab('surroundings', true)).toBe('surroundings');
    expect(shownTab('bestiary', true)).toBe('bestiary');
  });
});
