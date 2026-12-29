import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  put: vi.fn(),
}));

import { get, put } from '../src/api.js';
import { stop } from '../src/commands/stop.js';

const mockedGet = vi.mocked(get);
const mockedPut = vi.mocked(put);

const runningEntry = {
  id: 100,
  description: 'Working on feature',
  start: '2025-06-15T06:30:00Z',
  stop: null,
  duration: -1,
  project_name: null,
  workspace_id: 123,
};

describe('stop command', () => {
  const now = '2025-06-15T08:00:00.000Z';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reports an idle timer without failing or writing', async () => {
    mockedGet.mockResolvedValue(null);

    await stop();

    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/me/time_entries/current');
    expect(mockedPut).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith('No running timer.');
    expect(console.log).not.toHaveBeenCalled();
    expect(process.exitCode ?? 0).toBe(0);
  });

  it.each(['2025-06-15T08:00:05Z', '2025-06-15T08:00:00.001Z'])(
    'leaves a timer starting in the future at %s running',
    async (start) => {
      mockedGet.mockResolvedValue({ ...runningEntry, start });
      mockedPut.mockResolvedValue(runningEntry);

      await stop();

      expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/me/time_entries/current');
      expect(mockedPut).not.toHaveBeenCalled();
      expect(console.log).not.toHaveBeenCalled();
      expect(vi.mocked(console.error).mock.calls.flat().join('\n')).toBe(
        "Cannot stop timer: its start time is in the future.\nCheck your system clock or correct the entry's start time."
      );
      expect(process.exitCode).toBe(1);
    }
  );

  it.each([
    { start: now, duration: 0, label: '0h00m' },
    { start: '2025-06-15T07:59:59.001Z', duration: 0, label: '0h00m' },
    { start: '2025-06-15T07:58:58.100Z', duration: 61, label: '0h01m' },
    { start: runningEntry.start, duration: 5400, label: '1h30m' },
  ])('stops a timer started at $start after $duration whole seconds', async ({ start, duration, label }) => {
    const entry = { ...runningEntry, start, tags: ['feature'] };
    const stopped = { ...entry, stop: now, duration };
    mockedGet.mockResolvedValue(entry);
    mockedPut.mockResolvedValue(stopped);

    await stop();

    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/me/time_entries/current');
    expect(mockedPut).toHaveBeenCalledExactlyOnceWith('/workspaces/123/time_entries/100', stopped);
    expect(console.log).toHaveBeenCalledExactlyOnceWith(`Stopped: Working on feature (${label})`);
    expect(console.error).not.toHaveBeenCalled();
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('handles entry with no description', async () => {
    mockedGet.mockResolvedValue({ ...runningEntry, description: '' });
    mockedPut.mockResolvedValue({
      ...runningEntry,
      description: '',
      stop: now,
      duration: 5400,
    });
    await stop();

    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('(no description)'));
  });

  it('handles entry with project name', async () => {
    mockedGet.mockResolvedValue({ ...runningEntry, project_name: 'DevPilot' });
    mockedPut.mockResolvedValue({
      ...runningEntry,
      project_name: 'DevPilot',
      stop: now,
      duration: 5400,
    });
    await stop();

    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('[DevPilot]'));
  });
});
