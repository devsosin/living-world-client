import { mockWorld } from '@/infrastructure/mocks/handlers';
import { buyRows, bulkPreview, ratePercent, sellPrice, sellRows } from '@/domain/shopView';

describe('shopView', () => {
  beforeEach(() => mockWorld.reset());

  it('floors once on the total, with the server rate', () => {
    expect(sellPrice({ id: 'x', name: 'x', kind: 'material', value: 7 }, 3, 0.4)).toBe(8);
    expect(sellPrice({ id: 'x', name: 'x', kind: 'material', value: 7 }, 1, 0.44)).toBe(3);
    expect(sellPrice(undefined, 5, 0.4)).toBe(0);
    expect(ratePercent(0.4)).toBe('40%');
  });

  it('lists the stock with affordability and the bag with sell prices', () => {
    const s = mockWorld.snapshot();
    const buy = buyRows(s);
    expect(buy.map((r) => r.item)).toContain('health_potion');
    expect(buy.every((r) => r.affordable === s.character.gold >= r.price)).toBe(true);
    expect(sellRows(s)).toHaveLength(s.character.inventory.stacks.length);
    expect(bulkPreview(s).total).toBeGreaterThanOrEqual(0);
  });
});
