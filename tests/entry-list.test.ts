import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({ get: vi.fn() }));
vi.mock('../src/config.js', () => ({
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get } from '../src/api.js';
import { entryList } from '../src/commands/entry-list.js';
import { config } from '../src/config.js';
import type { TimeEntry } from '../src/types.js';

const hour: TimeEntry = {
  id: 1,
  description: 'Planning',
  start: '2026-05-04T09:00:00Z',
  stop: '2026-05-04T10:00:00Z',
  duration: 3600,
  project_id: null,
  project_name: null,
  tags: null,
  workspace_id: 123,
};

describe('entry-list daily totals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('TZ', 'UTC');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-04T10:30:00Z'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const entriesPath = expect.stringMatching(/^\/me\/time_entries\?/);

  it('prints a grand total even when no entries have a project', async () => {
    vi.mocked(get).mockResolvedValueOnce([hour]);

    await entryList([]);

    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\s*Total\s+1h00m$/));
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledExactlyOnceWith(entriesPath);
  });

  it('includes unassigned running time in the grand total but not the project subtotal', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([
        { ...hour, project_id: 42 },
        { ...hour, id: 2, start: '2026-05-04T10:00:00Z', stop: null, duration: -1 },
      ])
      .mockResolvedValueOnce([{ id: 42, name: 'Client' }]);

    await entryList([]);

    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\s*Client\s+1h00m$/));
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\s*Total\s+1h30m$/));
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(vi.mocked(get).mock.calls).toEqual([
      [entriesPath],
      ['/workspaces/123/projects?active=both&page=1&per_page=200'],
    ]);
  });

  it('prints only the empty-day message when there are no entries', async () => {
    vi.mocked(get).mockResolvedValueOnce([]);

    await entryList([]);

    expect(console.log).toHaveBeenCalledExactlyOnceWith('No time entries for 2026-05-04');
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledExactlyOnceWith(entriesPath);
  });
});
