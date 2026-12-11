import type { WorldEvent } from '@/domain/events';
import type { EventSeq, StateVersion } from '@/domain/types';

export interface SeqBaseline {
  seq: EventSeq;
  state_version: StateVersion;
}

export type SeqVerdict = 'apply' | 'duplicate' | 'gap';

/**
 * Orders confirmed events by `seq`. The next event must be `last + 1`; lower or equal is a
 * replay duplicate; higher means events were missed (caller resyncs from a snapshot).
 * With no baseline yet, the first event is accepted.
 */
export class SeqTracker {
  private last: EventSeq | null = null;
  private version: StateVersion | null = null;

  get lastSeq(): EventSeq | null {
    return this.last;
  }

  /** Baseline from an HTTP snapshot: only moves forward; events at or below it are replays. */
  seed(baseline: SeqBaseline): void {
    this.advanceTo(baseline.seq, baseline.state_version);
  }

  judge(event: WorldEvent): SeqVerdict {
    if (this.version !== null && event.state_version < this.version) return 'duplicate';
    if (this.last === null || event.seq === this.last + 1) return 'apply';
    return event.seq <= this.last ? 'duplicate' : 'gap';
  }

  /** Records an applied event or a snapshot's `seq` as the new baseline. */
  advanceTo(seq: EventSeq, stateVersion?: StateVersion): void {
    if (stateVersion !== undefined && (this.version === null || stateVersion > this.version)) {
      this.version = stateVersion;
    }
    if (this.last === null || seq > this.last) this.last = seq;
  }

  /** A fresh snapshot replaces the baseline even if it is lower (server restarted). */
  resetTo(seq: EventSeq, stateVersion?: StateVersion): void {
    this.last = seq;
    if (stateVersion !== undefined) this.version = stateVersion;
  }
}
