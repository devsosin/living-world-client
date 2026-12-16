import { mockReplay } from '@/infrastructure/mocks/replay';
import { ReplayPlayer, clockText, sideCounts } from '@/domain/battle';

describe('ReplayPlayer', () => {
  it('starts paused at tick 0 with every unit present', () => {
    const p = new ReplayPlayer(mockReplay(60));
    expect(p.tick).toBe(0);
    expect(p.playing).toBe(false);
    expect(p.lastTick).toBe(60);
    expect(sideCounts(p)).toEqual({ allied: 3, hostile: 4 });
  });

  it('advances by real time × speed and stops at the end', () => {
    const p = new ReplayPlayer(mockReplay(60));
    p.play();
    p.advance(1000); // 5 ticks at 200 ms
    expect(p.tick).toBeCloseTo(5);
    p.speed = 4;
    p.advance(1000);
    expect(p.tick).toBeCloseTo(25);
    p.advance(60_000);
    expect(p.tick).toBe(60);
    expect(p.playing).toBe(false);
    expect(p.ended).toBe(true);
  });

  it('does not move while paused', () => {
    const p = new ReplayPlayer(mockReplay(60));
    p.advance(5000);
    expect(p.tick).toBe(0);
  });

  it('seeking forward and back gives the same state as playing there', () => {
    const played = new ReplayPlayer(mockReplay(60));
    played.play();
    for (let i = 0; i < 100; i++) played.advance(100); // 10 s = tick 50
    played.timeline.sample(played.timeMs);
    const jumped = new ReplayPlayer(mockReplay(60));
    jumped.seek(50);
    jumped.timeline.sample(jumped.timeMs);
    expect(Array.from(jumped.timeline.cur!.hp)).toEqual(Array.from(played.timeline.cur!.hp));
    expect(Array.from(jumped.timeline.x)).toEqual(Array.from(played.timeline.x));
    jumped.seek(3);
    expect(sideCounts(jumped)).toEqual({ allied: 3, hostile: 4 });
    expect(sideCounts(played)).toEqual({ allied: 3, hostile: 2 });
  });

  it('play at the end restarts from tick 0', () => {
    const p = new ReplayPlayer(mockReplay(30));
    p.seek(30);
    p.play();
    expect(p.tick).toBe(0);
    expect(p.playing).toBe(true);
  });

  it('formats the clock', () => {
    expect(clockText(0, 200)).toBe('0:00');
    expect(clockText(300, 200)).toBe('1:00');
  });
});
