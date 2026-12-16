import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { activeDialogue } from '@/domain/dialogueView';
import type { WorldEvent } from '@/domain/events';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { createWrapper } from '@/test/queryWrapper';
import { DialogueSheet } from '@/ui/features/dialogue/DialogueSheet';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';

const line = (seq: number, id: string, ends = false): WorldEvent => ({
  seq,
  state_version: seq,
  text: 'x',
  kind: 'dialogue_line',
  payload: {
    dialogue_id: id,
    npc_id: 'npc_instructor',
    line: { text: `line ${seq}`, source: 'template' },
    choices: ends ? [] : [{ choice_id: 'a', label: 'A' }],
    ...(ends ? { ends: true } : {}),
  },
});
const ended = (seq: number, id: string): WorldEvent => ({
  seq,
  state_version: seq,
  text: '',
  kind: 'dialogue_ended',
  payload: { dialogue_id: id },
});

describe('activeDialogue (design/15)', () => {
  const open = ['dialogue_choose', 'dialogue_end'] as const;
  it('is the newest line with its earlier lines, only while the server offers the answers', () => {
    const d = activeDialogue([line(1, 'd1'), line(2, 'd1')], open);
    expect(d?.current.line.text).toBe('line 2');
    expect(d?.lines).toHaveLength(2);
    expect(activeDialogue([line(1, 'd1')], ['talk_npc'])).toBeNull();
  });
  it('is closed by dialogue_ended and a restored old conversation stays closed', () => {
    expect(activeDialogue([line(1, 'd1'), ended(2, 'd1')], open)).toBeNull();
    expect(activeDialogue([line(1, 'd1'), ended(2, 'd1'), line(3, 'd2')], open)?.dialogueId).toBe(
      'd2',
    );
  });
  it('an unrelated ended event does not close it', () => {
    expect(activeDialogue([line(1, 'd1'), ended(2, 'd0')], open)).not.toBeNull();
  });
});

describe('NPC dialogue UI (CLT-39)', () => {
  beforeEach(() => mockWorld.reset());

  function mount() {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        <PlaceCard />
        <DialogueSheet />
      </Wrapper>,
    );
    // The socket is not running in tests: hand the confirmed events to the log like the sink does.
    const feed = () => queryClient.setQueryData(EVENT_LOG_KEY, [...mockWorld.events]);
    return { feed };
  }

  it('talks via buttons only: no text field anywhere', async () => {
    const user = userEvent.setup();
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화.*교관 한/ }));
    feed();
    const dialog = await screen.findByRole('dialog', { name: '교관 한' });
    expect(dialog).toHaveTextContent('어서 오게');
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(await screen.findByRole('button', { name: '직업에 대해 물어볼래요' }));
    feed();
    // "ends" line: no choices left, only the close button.
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('아직은 때가 아닌'));
    expect(screen.queryByRole('list', { name: '대답' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    feed();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes when the server no longer offers the answers (it is the judge, not the log)', async () => {
    const user = userEvent.setup();
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화/ }));
    feed();
    await screen.findByRole('dialog');
    // The world was reset behind the client: the next snapshot has no open conversation.
    mockWorld.reset();
    await user.click(await screen.findByRole('button', { name: '대화 끝내기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers the talk button where the NPC stands', async () => {
    mockWorld.reset();
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <PlaceCard />
      </Wrapper>,
    );
    await screen.findByRole('region', { name: '장소' });
    expect(screen.getByRole('button', { name: /대화/ })).toBeInTheDocument();
  });
});
