import { loadDismissedOutcome, saveDismissedOutcome } from './dismissedOutcome';

describe('dismissed dungeon outcome storage', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('survives a reload', () => {
    expect(loadDismissedOutcome()).toBe('');
    saveDismissedOutcome('12:dungeon_cleared:abandoned_mine');
    expect(loadDismissedOutcome()).toBe('12:dungeon_cleared:abandoned_mine');
  });

  it('does not throw when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadDismissedOutcome()).toBe('');
    expect(() => saveDismissedOutcome('x')).not.toThrow();
  });
});
