import type { WorldEvent } from '@/domain/events';
import type { EventSeq } from '@/domain/types';

export type SeqVerdict = 'apply' | 'duplicate' | 'gap';

/**
 * Orders confirmed events by `seq`. The next event must be `last + 1`; lower or equal is a
 * replay duplicate; higher means events were missed (caller resyncs from a snapshot).
 * With no baseline yet, the first event is accepted.
 */
export class SeqTracker {
  private last: EventSeq | null = null;

  get lastSeq(): EventSeq | null {
    return this.last;
  }

  judge(event: WorldEvent): SeqVerdict {
    if (this.last === null || event.seq === this.last + 1) return 'apply';
    return event.seq <= this.last ? 'duplicate' : 'gap';
  }

  /** Records an applied event or a snapshot's `seq` as the new baseline. */
  advanceTo(seq: EventSeq): void {
    if (this.last === null || seq > this.last) this.last = seq;
  }

  /** A fresh snapshot replaces the baseline even if it is lower (server restarted). */
  resetTo(seq: EventSeq): void {
    this.last = seq;
  }
}
