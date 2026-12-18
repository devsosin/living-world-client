import { render, screen, within } from '@testing-library/react';
import { QuestList } from '@/ui/features/character/QuestList';
import { eventTag } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';

const npcs = [{ npc_id: 'gate_captain', name: '경비 대장 브란', role: 'watch', can_talk: true }];

describe('QuestList', () => {
  it('shows nothing without quests', () => {
    const { container } = render(<QuestList quests={[]} npcs={npcs} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists quests and part-time jobs apart, with the daily limit and no affinity value', () => {
    render(
      <QuestList
        npcs={npcs}
        quests={[
          {
            quest_id: 'heidel_posture',
            title: '자세 교정',
            npc_id: 'heidel',
            progress: 100,
            goal: 200,
          },
          {
            quest_id: 'rat_cull',
            title: '성문 밖 쥐잡이',
            npc_id: 'gate_captain',
            progress: 1,
            goal: 2,
            repeatable: true,
            daily_limit: 3,
            done_today: 1,
          },
        ]}
      />,
    );
    const quests = screen.getByRole('list', { name: '의뢰 목록' });
    expect(within(quests).getByText('자세 교정')).toBeInTheDocument();
    expect(within(quests).getByText('100/200')).toBeInTheDocument();
    const jobs = screen.getByRole('list', { name: '아르바이트 목록' });
    expect(within(jobs).getByText('성문 밖 쥐잡이')).toBeInTheDocument();
    expect(within(jobs).getByText(/경비 대장 브란 · 오늘 1\/3건/)).toBeInTheDocument();
    expect(screen.queryByText(/호감/)).not.toBeInTheDocument();
  });
});

describe('growth log chips', () => {
  it('does not call a stat gain 수련', () => {
    const e = {
      kind: 'stat_trained',
      seq: 1,
      text: '민첩이 1 올랐습니다.',
      payload: {},
    } as unknown as WorldEvent;
    expect(eventTag(e)).not.toMatch(/수련/);
  });
});
