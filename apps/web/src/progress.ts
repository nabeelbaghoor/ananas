export interface Progress {
  /** Which search the rest is about. */
  id: string;
  running: boolean;
  /** How many results have arrived, and how many of them are in the list. */
  arrived: number;
  listed: number;
}

/**
 * Screen readers say the status line aloud each time it changes, so it must not say "Nothing found"
 * too early: not before the search has begun, and not while results wait to be put in order.
 */
export function progressOf(now: Progress, id: string) {
  const busy = now.id === id ? now.running : id !== '';
  return { busy, settled: !busy && now.arrived === now.listed };
}
