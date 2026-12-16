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
  state_version: 1,
  text: '',
  kind: 'dialogue_line',
  payload: {
    dialogue_id: id,
    npc_id: 'class_instructor',
    line: { text: `line ${seq}`, source: 'template' },
    choices: ends ? [] : [{ choice_id: 'a', label: 'A' }],
    ...(ends ? { ends: true } : {}),
  },
});
const ended = (seq: number, id: string, outcome?: string): WorldEvent => ({
  seq,
  state_version: 1,
  text: '',
  kind: 'dialogue_ended',
  payload: { dialogue_id: id, ...(outcome ? { outcome } : {}) },
});

describe('activeDialogue (design/15)', () => {
  const open = ['dialogue_choose', 'dialogue_end'] as const;
  const fresh = { sessionSeq: 0, dismissedSeq: 0 };

  it('is the newest line with its earlier lines, only while the server offers the answers', () => {
    const d = activeDialogue([line(1, 'd1'), line(2, 'd1')], open, fresh);
    expect(d?.current.line.text).toBe('line 2');
    expect(d?.lines).toHaveLength(2);
    expect(d?.finished).toBe(false);
    expect(activeDialogue([line(1, 'd1')], ['talk_npc'], fresh)).toBeNull();
  });

  it('left and interrupted close it at once; so does a completed talk without an ends line', () => {
    for (const outcome of ['left', 'interrupted', 'completed', undefined]) {
      expect(activeDialogue([line(1, 'd1'), ended(2, 'd1', outcome)], open, fresh)).toBeNull();
    }
    expect(
      activeDialogue([line(1, 'd1'), ended(2, 'd1'), line(3, 'd2')], open, fresh)?.dialogueId,
    ).toBe('d2');
  });

  it('an ends line followed by completed stays readable until dismissed, this session only', () => {
    const log = [line(5, 'd1', true), ended(6, 'd1', 'completed')];
    expect(activeDialogue(log, [], fresh)).toMatchObject({ finished: true, endedSeq: 6 });
    expect(activeDialogue(log, [], { sessionSeq: 0, dismissedSeq: 6 })).toBeNull();
    // Ended before this session began (restored history): nothing is open after a reconnect.
    expect(activeDialogue(log, [], { sessionSeq: 6, dismissedSeq: 0 })).toBeNull();
  });

  it('an unrelated ended event does not close it', () => {
    expect(activeDialogue([line(1, 'd1'), ended(2, 'd0', 'left')], open, fresh)).not.toBeNull();
  });
});

describe('activeDialogue from the snapshot (CLT-147, #247)', () => {
  const open = ['dialogue_choose', 'dialogue_end'] as const;
  const snap = {
    dialogue_id: 'dlg_7',
    npc_id: 'class_instructor',
    line: { text: '모험가인가.', source: 'template' },
    choices: [{ choice_id: 'bye', label: '그럼 이만.' }],
  };

  it('brings the open talk back when the log holds no line of it', () => {
    const d = activeDialogue([], open, { sessionSeq: 5, dismissedSeq: 0, open: snap });
    expect(d).toMatchObject({ dialogueId: 'dlg_7', finished: false });
    expect(d?.current.line.text).toBe('모험가인가.');
  });

  it('stays closed when the server offers no answer, or the log shows the talk ended', () => {
    expect(
      activeDialogue([], ['talk_npc'], { sessionSeq: 5, dismissedSeq: 0, open: snap }),
    ).toBeNull();
    expect(
      activeDialogue([ended(3, 'dlg_7', 'left')], open, {
        sessionSeq: 5,
        dismissedSeq: 0,
        open: snap,
      }),
    ).toBeNull();
    expect(activeDialogue([], open, { sessionSeq: 5, dismissedSeq: 0, open: null })).toBeNull();
  });

  it('takes over from an older, finished talk in the log', () => {
    const d = activeDialogue([line(1, 'old'), ended(2, 'old', 'left')], open, {
      sessionSeq: 0,
      dismissedSeq: 0,
      open: snap,
    });
    expect(d?.dialogueId).toBe('dlg_7');
  });

  it('the event log wins when it knows the talk', () => {
    const d = activeDialogue([line(1, 'dlg_7'), line(2, 'dlg_7')], open, {
      sessionSeq: 0,
      dismissedSeq: 0,
      open: snap,
    });
    expect(d?.dialogueId).toBe('dlg_7');
    expect(d?.current.line.text).toBe('line 2');
    expect(d?.lines).toHaveLength(2);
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
    await user.click(await screen.findByRole('button', { name: /대화.*교관 하이델/ }));
    feed();
    const dialog = await screen.findByRole('dialog', { name: '교관 하이델' });
    expect(dialog).toHaveTextContent('모험가인가. 무엇이 궁금한가?');
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(await screen.findByRole('button', { name: '직업이 무엇인지 알고 싶다.' }));
    feed();
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('아직은 때가 아니군'));
    await user.click(screen.getByRole('button', { name: '그럼 이만.' }));
    feed();
    // A leaf choice closes the talk (completed, no ends line): the panel goes at once.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('"대화 끝내기" ends the talk on the server (left) and closes the panel', async () => {
    const user = userEvent.setup();
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화.*교관/ }));
    feed();
    await user.click(await screen.findByRole('button', { name: '대화 끝내기' }));
    feed();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mockWorld.events.at(-1)).toMatchObject({ payload: { outcome: 'left' } });
  });

  it('an NPC proposal is plain choices: AI-worded line marked, accept waits for the server (CLT-137, #230)', async () => {
    const user = userEvent.setup();
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화.*경비 대장/ }));
    feed();
    await user.click(await screen.findByRole('button', { name: '도울 일이 있나?' }));
    feed();
    const dialog = await screen.findByRole('dialog', { name: '경비 대장 브란' });
    await waitFor(() => expect(dialog).toHaveTextContent('순찰이 하나 비었어'));
    expect(dialog.querySelector('[data-staging-source=ai]')).not.toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    // Declining goes back to the start of the talk; nothing is accepted.
    await user.click(screen.getByRole('button', { name: '지금은 곤란하다.' }));
    feed();
    await waitFor(() => expect(dialog).toHaveTextContent('성문은 내가 지킨다'));
    expect(dialog.querySelector('[data-staging-source=ai]')).toBeNull();
    await user.click(screen.getByRole('button', { name: '도울 일이 있나?' }));
    feed();
    await user.click(await screen.findByRole('button', { name: '맡겠다.' }));
    feed();
    expect(await screen.findByText(/순찰을 마치면/)).toBeInTheDocument();
  });

  it('the last line (ends) stays readable after dialogue_ended until 닫기', async () => {
    const user = userEvent.setup();
    mockWorld.discoverSkill('scouting');
    mockWorld.trainWeapon('sword');
    mockWorld.trainWeapon('sword');
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화.*교관/ }));
    feed();
    await user.click(await screen.findByRole('button', { name: '직업이 무엇인지 알고 싶다.' }));
    feed();
    await user.click(await screen.findByRole('button', { name: /전사의 길을 걷겠다/ }));
    feed();
    expect(await screen.findByText(/좋은 선택이다/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '대답' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes when the server no longer offers the answers (it is the judge, not the log)', async () => {
    const user = userEvent.setup();
    const { feed } = mount();
    await user.click(await screen.findByRole('button', { name: /대화.*교관/ }));
    feed();
    await screen.findByRole('dialog');
    // The world was reset behind the client: the next snapshot has no open conversation.
    mockWorld.reset();
    await user.click(await screen.findByRole('button', { name: '대화 끝내기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers one talk button per NPC the server lets us talk to', async () => {
    mount();
    expect(await screen.findByRole('button', { name: /대화.*교관 하이델/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /대화.*경비 대장 브란/ })).toBeInTheDocument();
  });
});
