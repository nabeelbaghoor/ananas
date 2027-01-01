import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browserMemory } from '../src/memory.ts';

const DAY = 24 * 60 * 60 * 1000;
const known = { text: 'kimchi yapımı', confidence: 0.8 };

function disk() {
  const saved = new Map<string, string>();
  return { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
}

describe('browserMemory', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is still there on the next visit, and forgets after a week', () => {
    const storage = disk();
    const first = browserMemory(storage);
    first.set('a', known);
    first.set('b', null);
    vi.advanceTimersByTime(1000);
    expect(browserMemory(storage).get('a')).toEqual(known);
    expect(browserMemory(storage).get('b')).toBeNull();
    expect(browserMemory(storage).get('c')).toBeUndefined();
    vi.advanceTimersByTime(8 * DAY);
    expect(first.get('a')).toBeUndefined();
    expect(browserMemory(storage).get('a')).toBeUndefined();
  });

  it('keeps what another tab has saved', () => {
    const storage = disk();
    const [one, two] = [browserMemory(storage), browserMemory(storage)];
    one.set('a', known);
    vi.advanceTimersByTime(1000);
    two.set('b', known);
    vi.advanceTimersByTime(1000);
    expect(browserMemory(storage).get('a')).toEqual(known);
    expect(browserMemory(storage).get('b')).toEqual(known);
  });

  it('works when the browser does not let us save, or the saved text is broken', () => {
    const full = {
      getItem: () => '{"half',
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const memory = browserMemory(full);
    memory.set('a', known);
    vi.advanceTimersByTime(1000);
    expect(memory.get('a')).toEqual(known);
  });
});
