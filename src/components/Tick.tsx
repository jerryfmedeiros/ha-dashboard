import { useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Wraps a reading so it settles into place when its value changes (see
 * .value-tick in motion.css). The first render does not animate.
 *
 * Uses the "adjust state during render" pattern: comparing against the last
 * value seen, and remounting the span via its key when it differs.
 */
export function Tick({ value, children }: { value: unknown; children?: ReactNode }) {
  const [prev, setPrev] = useState(value);
  const [n, setN] = useState(0);
  if (!Object.is(value, prev)) {
    setPrev(value);
    setN(n + 1);
  }
  return (
    <span key={n} className={n > 0 ? 'value-tick' : undefined}>
      {children ?? String(value)}
    </span>
  );
}
