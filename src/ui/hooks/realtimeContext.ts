import { createContext } from 'react';
import type { RealtimeFactory } from '@/application/ports';

/** Provided by the composition root. `null` (tests, mock mode) means no live socket. */
export const RealtimeContext = createContext<RealtimeFactory | null>(null);
