import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemDef } from '@/domain/items';
import { createWrapper } from '@/test/queryWrapper';
import { ItemHint, useItemHint } from './ItemHint';

const sword: ItemDef = {
  id: 'iron_sword',
  name: '철검',
  kind: 'equipment',
  value: 50,
  slot: 'weapon',
  weapon_type: 'sword',
  rarity: 'common',
  required_level: 2,
  bonus: { max_hp: 0, max_mp: 0, attack: 5, defense: 0, accuracy: 0, evasion: 0 },
  description: '잘 벼린 검.',
};

function Row({ onBuy }: { onBuy(): void }) {
  return (
    <div>
      <ItemHint def={sword} count={3} price={120}>
        <span>철검</span>
      </ItemHint>
      <button type="button" onClick={onBuy}>
        구매
      </button>
    </div>
  );
}

function GridButton({ onPick }: { onPick(): void }) {
  const { bind, card } = useItemHint({ def: sword, count: 2 });
  return (
    <>
      <button type="button" {...bind} onClick={onPick}>
        칸
      </button>
      {card}
    </>
  );
}

const wrap = (ui: React.ReactNode) => {
  const { Wrapper } = createWrapper();
  return render(<Wrapper>{ui}</Wrapper>);
};

describe('ItemHint', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens on mouse hover with all fields and closes on leave', () => {
    wrap(<Row onBuy={() => {}} />);
    const anchor = screen.getByRole('button', { name: '철검 상세 보기' });
    fireEvent.pointerEnter(anchor, { pointerType: 'mouse' });
    act(() => void vi.advanceTimersByTime(300));
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toContain('철검');
    expect(tip.textContent).toContain('공격 +5');
    expect(tip.textContent).toContain('잘 벼린 검.');
    expect(tip.textContent).toContain('×3');
    expect(tip.textContent).toContain('120 G');
    expect(tip.textContent).toContain('50 G');
    expect(tip.className).toContain('pointer-events-none');
    fireEvent.pointerLeave(anchor, { pointerType: 'mouse' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not block the buy button next to it', () => {
    const onBuy = vi.fn();
    wrap(<Row onBuy={onBuy} />);
    fireEvent.pointerEnter(screen.getByRole('button', { name: '철검 상세 보기' }), {
      pointerType: 'mouse',
    });
    act(() => void vi.advanceTimersByTime(300));
    fireEvent.click(screen.getByRole('button', { name: '구매' }));
    expect(onBuy).toHaveBeenCalled();
  });

  it('tap on the icon toggles, Escape and outside tap close', () => {
    wrap(<Row onBuy={() => {}} />);
    const anchor = screen.getByRole('button', { name: '철검 상세 보기' });
    fireEvent.click(anchor);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(anchor);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(anchor);
    fireEvent.scroll(window);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('long-press opens the card and swallows the click that follows', () => {
    const onPick = vi.fn();
    wrap(<GridButton onPick={onPick} />);
    const b = screen.getByRole('button', { name: '칸' });
    fireEvent.pointerDown(b, { pointerType: 'touch', clientX: 5, clientY: 5 });
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole('tooltip').textContent).toContain('철검');
    fireEvent.pointerUp(b, { pointerType: 'touch' });
    fireEvent.click(b);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('a short tap still performs the button action and opens no card', () => {
    const onPick = vi.fn();
    wrap(<GridButton onPick={onPick} />);
    const b = screen.getByRole('button', { name: '칸' });
    fireEvent.pointerDown(b, { pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerUp(b, { pointerType: 'touch' });
    fireEvent.click(b);
    act(() => void vi.advanceTimersByTime(600));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
