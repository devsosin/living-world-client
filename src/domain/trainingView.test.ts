import { passiveLabel, stopReasonText } from './trainingView';

describe('training view rules', () => {
  it('names the 단련', () => {
    expect(passiveLabel({ id: 'walking' })).toBe('걷기');
    expect(passiveLabel({ id: 'zzz' })).toBe('활동');
  });

  it('gives every stop reason a plain line and unknown codes a neutral one', () => {
    expect(stopReasonText('manual')).toBe('직접 멈췄다.');
    expect(stopReasonText('window_closed')).toMatch(/지나서 멈췄다/);
    expect(stopReasonText('hidden_capped')).toMatch(/멈췄다/);
    expect(stopReasonText('new_reason')).toBe('수련이 멈췄다.');
  });
});

describe('stop reasons keep the hidden training hidden', () => {
  it('names no stat, score or cap number', () => {
    for (const r of ['window_closed', 'hidden_capped']) {
      expect(stopReasonText(r)).not.toMatch(/힘|점수|\d|상한|단계/);
    }
  });
});
