import { describe, expect, it, vi } from 'vitest';
import { newUuid } from './uuid';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newUuid', () => {
  it('uses crypto.randomUUID when available', () => {
    const randomUUID = vi.fn(() => 'fixed');
    expect(newUuid({ randomUUID, getRandomValues: vi.fn() } as never)).toBe('fixed');
  });

  it('falls back to getRandomValues in insecure contexts', () => {
    const getRandomValues = <T extends ArrayBufferView>(a: T): T => {
      (a as unknown as Uint8Array).fill(0xff);
      return a;
    };
    const id = newUuid({ getRandomValues } as never);
    expect(id).toMatch(V4);
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('produces distinct v4 ids with the real crypto fallback', () => {
    const real = { getRandomValues: crypto.getRandomValues.bind(crypto) };
    const a = newUuid(real);
    expect(a).toMatch(V4);
    expect(newUuid(real)).not.toBe(a);
  });
});
