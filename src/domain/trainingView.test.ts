import { passiveLabel, stopReasonText } from './trainingView';

describe('training view rules', () => {
  it('names the 단련', () => {
    expect(passiveLabel({ id: 'walking' })).toBe('걷기');
    expect(passiveLabel({ id: 'zzz' })).toBe('활동');
  });

  it('gives every stop reason a plain line and unknown codes a neutral one', () => {
    expect(stopReasonText('manual')).toBe('직접 멈췄다.');
    expect(stopReasonText('new_reason')).toBe('수련이 멈췄다.');
  });
});
