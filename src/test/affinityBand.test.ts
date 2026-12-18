import { bandPhrase } from '@/domain/dialogue';
import { speakerBand } from '@/domain/dialogueView';
import type { ActiveDialogue } from '@/domain/dialogueView';

const dialogue = (tone?: string): ActiveDialogue =>
  ({
    dialogueId: 'd1',
    npcId: 'class_instructor',
    lines: [],
    current: {
      dialogue_id: 'd1',
      npc_id: 'class_instructor',
      line: { text: 'x', source: 'template' },
      choices: [],
      ...(tone ? { tone } : {}),
    },
    finished: false,
  }) as unknown as ActiveDialogue;

describe('NPC affinity bands (design/35 D-155 B)', () => {
  it('turns a band id into a coarse phrase, never a number', () => {
    expect(bandPhrase('stranger')).toBe('낯선 사이');
    expect(bandPhrase('disciple')).toBe('제자로 대하는 사이');
    expect(bandPhrase('unknown_band')).toBeUndefined();
    expect(bandPhrase(undefined)).toBeUndefined();
  });

  it("prefers the line's tone over the snapshot band; shows nothing without either", () => {
    const npcs = [
      {
        npc_id: 'class_instructor',
        name: '교관',
        role: 'r',
        can_talk: true,
        bond: 'acquaintance' as const,
      },
    ];
    expect(speakerBand(dialogue('trusted'), npcs)).toBe('신뢰하는 사이');
    expect(speakerBand(dialogue(), npcs)).toBe('안면이 있는 사이');
    expect(speakerBand(dialogue(), [])).toBeUndefined();
  });
});
