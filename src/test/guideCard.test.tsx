import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadGuideProgress } from '@/state/guideStorage';
import { guideStore } from '@/state/guideStore';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { createWrapper } from '@/test/queryWrapper';
import { GuideCard } from '@/ui/features/game-screen/GuideCard';

function setup() {
  const { Wrapper } = createWrapper();
  render(<GuideCard />, { wrapper: Wrapper });
}

describe('GuideCard (CLT-376)', () => {
  beforeEach(() => {
    mockWorld.reset();
    localStorage.clear();
    guideStore.setState({ characterId: null });
  });

  it('shows one step at a time; 확인 moves on and is remembered per character', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '처음이라면' });
    expect(card).toHaveTextContent('1/3');
    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(card).toHaveTextContent('2/3');
    const id = String(mockWorld.snapshot().character.id);
    expect(loadGuideProgress(id).dismissed).toEqual(['move']);
  });

  it('다시 보지 않기 hides it, also after a reload', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: '다시 보지 않기' }));
    expect(screen.queryByRole('region', { name: '처음이라면' })).toBeNull();
    // reload: store forgets, storage remembers
    guideStore.setState({ characterId: null });
    await waitFor(() =>
      expect(loadGuideProgress(String(mockWorld.snapshot().character.id)).off).toBe(true),
    );
    expect(screen.queryByRole('region', { name: '처음이라면' })).toBeNull();
  });
});
