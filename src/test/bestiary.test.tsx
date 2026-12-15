import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { decodeCodexTable } from '@/infrastructure/http/decodeCodex';
import { createWrapper } from '@/test/queryWrapper';
import { Bestiary } from '@/ui/features/bestiary/Bestiary';

function setup() {
  server.use(...createHandlers(new MockWorld()));
  const { Wrapper } = createWrapper();
  render(<Bestiary />, { wrapper: Wrapper });
}

describe('codex tab', () => {
  it('lists the discovered monsters with only server counts and no "?" slots', async () => {
    setup();
    const list = await screen.findByRole('list', { name: '몬스터 도감' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getByText('숲멧돼지')).toBeInTheDocument();
    expect(screen.queryByText('?')).not.toBeInTheDocument();
    expect(screen.queryByText('???')).not.toBeInTheDocument();
  });

  it('switches table, filters by name and opens a row for details', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('tab', { name: /아이템/ }));
    const list = await screen.findByRole('list', { name: '아이템 도감' });
    await user.type(screen.getByRole('searchbox'), '철검');
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    const row = within(rows[0]!);
    await user.click(row.getByRole('button', { name: /철검/ }));
    expect(row.getByText(/공격 \+5/)).toBeVisible();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), '없는이름');
    expect(await screen.findByText('찾는 이름이 없다.')).toBeInTheDocument();
  });

  it('says so when nothing is discovered and when the read fails', async () => {
    const user = userEvent.setup();
    setup();
    server.use(
      http.get('/api/codex/dungeons', () =>
        HttpResponse.json({ table: 'dungeons', catalog_version: 1, codex_rev: 0, entries: [] }),
      ),
      http.get('/api/codex/skills', () => HttpResponse.json({}, { status: 500 })),
    );
    await user.click(await screen.findByRole('tab', { name: /던전/ }));
    expect(await screen.findByText(/아직 발견한 것이 없다/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /스킬/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('도감을 불러오지 못했다');
  });

  it('drops rows of an unknown variant instead of failing the list', () => {
    const t = decodeCodexTable({
      table: 'species',
      catalog_version: 1,
      codex_rev: 1,
      entries: [
        { id: 'wolf', name: '늑대', discovered_rev: 1, table: 'species', capturable: true },
        { id: 'x', name: 'x', discovered_rev: 1, table: 'future_kind' },
      ],
    });
    expect(t.entries.map((e) => e.id)).toEqual(['wolf']);
  });
});
