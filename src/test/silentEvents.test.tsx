import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { WorldEvent } from '@/domain/events';
import { LogEntry } from '@/ui/features/play-log/LogEntry';

const started = (text: string): WorldEvent =>
  ({
    seq: 1,
    kind: 'move_started',
    text,
    payload: { redirected: true },
  }) as unknown as WorldEvent;

describe('events without text', () => {
  it('renders no log line for an empty text (move_started, redirected)', () => {
    const { container } = render(
      <ol>
        <LogEntry event={started('')} />
      </ol>,
    );
    expect(container.querySelector('li')).toBeNull();
  });

  it('still renders a line when the server sends text', () => {
    render(
      <ol>
        <LogEntry event={started('출발한다.')} />
      </ol>,
    );
    expect(screen.getByText('출발한다.')).toBeInTheDocument();
  });
});
