import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../src/config.js', () => ({
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get, post } from '../src/api.js';
import { entryList } from '../src/commands/entry-list.js';
import { resume } from '../src/commands/resume.js';
import { week } from '../src/commands/week.js';
import type { TimeEntry } from '../src/types.js';

function entry(id: number, start: string, duration = 3600): TimeEntry {
  return {
    id,
    description: `Task ${id}`,
    start,
    stop: new Date(Date.parse(start) + duration * 1000).toISOString(),
    duration,
    project_id: null,
    project_name: null,
    tags: null,
    workspace_id: 123,
  };
}

describe('local time-entry windows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    ['Asia/Bangkok', '2026-05-04T01:00:00', '2026-05-03T17:00:00.000Z', '2026-05-04T17:00:00.000Z'],
    ['Europe/Rome', '2026-03-28T23:30:00', '2026-03-27T23:00:00.000Z', '2026-03-28T23:00:00.000Z'],
    ['Europe/Rome', '2026-03-29T12:00:00', '2026-03-28T23:00:00.000Z', '2026-03-29T22:00:00.000Z'],
    ['Europe/Rome', '2026-10-25T00:30:00', '2026-10-24T22:00:00.000Z', '2026-10-25T23:00:00.000Z'],
  ])('entry-list and -d 0 agree in %s at %s', async (tz, now, start, end) => {
    vi.stubEnv('TZ', tz);
    vi.setSystemTime(new Date(now));
    vi.mocked(get).mockResolvedValue([entry(1, start), entry(2, end)]);

    await entryList([]);
    await entryList(['-d', '0']);

    const path = `/me/time_entries?start_date=${start}&end_date=${end}`;
    expect(vi.mocked(get).mock.calls).toEqual([[path], [path]]);
    expect(console.log).toHaveBeenCalledWith(`\nTime entries for ${now.slice(0, 10)}\n`);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Task 1'));
    expect(console.log).not.toHaveBeenCalledWith(expect.stringContaining('Task 2'));
  });

  it('puts early Bangkok Monday in the Monday column but excludes next Monday', async () => {
    vi.stubEnv('TZ', 'Asia/Bangkok');
    vi.mocked(get).mockResolvedValueOnce([
      entry(1, '2026-05-03T16:59:59Z'),
      entry(2, '2026-05-03T17:01:00Z', 1800),
      entry(3, '2026-05-10T17:00:00Z'),
      entry(4, '2026-05-10T17:01:00Z'),
    ]);

    await week(['-d', '2026-05-04', '-v']);

    expect(get).toHaveBeenCalledExactlyOnceWith(
      '/me/time_entries?start_date=2026-05-03T17:00:00.000Z&end_date=2026-05-10T17:00:00.000Z'
    );
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Week 19 (May 04 – May 10)'));
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/Daily Total\s+0h30m(\s+-){6}\s+0h30m/));
  });

  it('queries Monday to Monday across the spring transition in Rome', async () => {
    vi.stubEnv('TZ', 'Europe/Rome');
    vi.mocked(get).mockResolvedValueOnce([]);

    await week(['-d', '2026-03-29']);

    expect(get).toHaveBeenCalledExactlyOnceWith(
      '/me/time_entries?start_date=2026-03-22T23:00:00.000Z&end_date=2026-03-29T22:00:00.000Z'
    );
  });

  it.each([
    ['Asia/Bangkok', '2026-05-04T12:00:00', '2026-05-02T17:00:00.000Z', '2026-05-04T17:00:00.000Z'],
    ['Europe/Rome', '2026-10-26T12:00:00', '2026-10-24T22:00:00.000Z', '2026-10-26T23:00:00.000Z'],
  ])('resume includes yesterday from local midnight in %s', async (tz, now, start, end) => {
    vi.stubEnv('TZ', tz);
    vi.setSystemTime(new Date(now));
    const yesterday = entry(1, start);
    vi.mocked(get).mockResolvedValueOnce(null).mockResolvedValueOnce([yesterday]);
    vi.mocked(post).mockResolvedValueOnce({ ...yesterday, id: 2, stop: null, duration: -1 });

    await resume([]);

    expect(vi.mocked(get).mock.calls).toEqual([
      ['/me/time_entries/current'],
      [`/me/time_entries?start_date=${start}&end_date=${end}`],
    ]);
    expect(console.log).toHaveBeenCalledWith("No stopped task found today; resuming yesterday's last:");
    expect(post).toHaveBeenCalledTimes(1);
  });
});
