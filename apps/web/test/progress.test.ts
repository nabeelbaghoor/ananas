import { describe, expect, it } from 'vitest';
import { progressOf } from '../src/progress.ts';

const done = { id: 'library', running: false, arrived: 0, listed: 0 };

describe('progressOf', () => {
  it('counts a search as busy from the moment it is asked for', () => {
    expect(progressOf({ ...done, id: '' }, 'library')).toEqual({ busy: true, settled: false });
    expect(progressOf(done, 'bridge')).toEqual({ busy: true, settled: false });
  });

  it('is not settled while results wait to be put in order', () => {
    expect(progressOf({ ...done, arrived: 1 }, 'library')).toEqual({ busy: false, settled: false });
    expect(progressOf({ ...done, arrived: 1, listed: 1 }, 'library')).toEqual({ busy: false, settled: true });
  });

  it('is settled when a search really found nothing, and on the start page', () => {
    expect(progressOf(done, 'library')).toEqual({ busy: false, settled: true });
    expect(progressOf(done, '')).toEqual({ busy: false, settled: true });
  });
});
