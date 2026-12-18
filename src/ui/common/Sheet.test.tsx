import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Meter } from './Meter';
import { Sheet } from './Sheet';

describe('Sheet', () => {
  it('names the dialog by its title, focuses 닫기 and closes by button, Escape and backdrop', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="상점" onClose={onClose} extra={<span>골드</span>}>
        <p>내용</p>
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: '상점' })).toHaveTextContent('내용');
    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await user.click(container.querySelector('[aria-hidden]')!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('can drop the 닫기 button and the backdrop dismissal (a conversation has its own exit)', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container } = render(
      <Sheet title="브란" onClose={onClose} closeButton={false} backdropDismiss={false}>
        <p>대사</p>
      </Sheet>,
    );
    expect(screen.queryByRole('button', { name: '닫기' })).toBeNull();
    await user.click(container.querySelector('[aria-hidden]')!);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Meter', () => {
  it('clamps the fill and keeps the labelled meter in each layout', () => {
    render(
      <>
        <Meter label="HP" value={150} max={100} barClass="bg-red-500" />
        <Meter layout="stacked" label="MP" value={5} max={10} barClass="bg-sky-400" />
        <Meter layout="bar" label="하린 HP" value={0} max={0} barClass="bg-rose-500" />
      </>,
    );
    expect(screen.getByRole('meter', { name: 'HP' }).firstElementChild).toHaveStyle({
      width: '100%',
    });
    expect(screen.getByRole('meter', { name: 'MP' }).firstElementChild).toHaveStyle({
      width: '50%',
    });
    expect(screen.getByRole('meter', { name: '하린 HP' }).firstElementChild).toHaveStyle({
      width: '0%',
    });
  });
});
