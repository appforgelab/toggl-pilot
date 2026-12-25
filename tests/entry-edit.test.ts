import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get, put } from '../src/api.js';
import { config } from '../src/config.js';
import { entryEdit } from '../src/commands/entry-edit.js';

const mockedGet = vi.mocked(get);
const mockedPut = vi.mocked(put);

const baseEntry = {
  id: 100,
  description: 'Original',
  start: '2025-06-15T10:00:00Z',
  stop: '2025-06-15T11:00:00Z',
  duration: 3600,
  project_id: 10,
  project_name: 'Dev-Pilot',
  tags: ['dev'],
  workspace_id: 123,
  billable: false,
};

describe('entryEdit command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates local input before any request', async () => {
    const cases: Array<{ args: string[]; message: string }> = [
      { args: ['100', '--dur', 'abc'], message: 'Invalid duration: abc' },
      { args: ['100', '-p', 'Missing', '--dur', 'abc'], message: 'Invalid duration: abc' },
      { args: ['100', '--start', '2025-06-15T09:00:00Z', '--dur', 'abc'], message: 'Invalid duration: abc' },
      { args: ['100', '--start', '25:00'], message: 'Invalid time: 25:00' },
      { args: ['100', '-p', 'Dev-Pilot', '--start', '2025-06-15 09:00'], message: 'Invalid start time' },
      { args: ['100', '--start', '2025-02-30T09:00:00Z'], message: 'Invalid start time' },
    ];

    for (const { args, message } of cases) {
      const error = await entryEdit(args).then(
        () => undefined,
        (e: Error) => e
      );

      expect(error?.message, `args: ${args.join(' ')}`).toContain(message);
      expect(mockedGet, `args: ${args.join(' ')}`).not.toHaveBeenCalled();
      expect(mockedPut, `args: ${args.join(' ')}`).not.toHaveBeenCalled();
    }
  });

  it.each([
    { args: ['100', '200', '-d', 'Updated'] },
    { args: ['100', '-d', 'Updated', '200'] },
    { args: ['-d', 'Updated', '100', '200'] },
    { args: ['', '200', '-d', 'Updated'] },
    { args: ['100', '', '-d', 'Updated'] },
    { args: ['', '', '200', '-d', 'Updated'] },
  ])('rejects extra positional args with usage: $args', async ({ args }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(entryEdit(args)).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(
        'Usage: tgp entry-edit <entry_id> [-d "New desc"] [-p <name>|--project-id <id>] [-t tag1,tag2] [--dur 1h30m] [--start [H]H:MM]'
      );
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedPut).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it.each([
    { args: ['100', '-d', 'Updated'], flagOrder: 'after' },
    { args: ['-d', 'Updated', '100'], flagOrder: 'before' },
  ])('edits description with flag $flagOrder id, preserves other fields', async ({ args }) => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      description: 'Updated',
    });

    await entryEdit(args);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        description: 'Updated',
        project_id: 10,
      })
    );
    expect(mockedPut.mock.calls[0][1]).not.toHaveProperty('tags');
    expect(mockedPut.mock.calls[0][1]).not.toHaveProperty('tag_action');
  });

  it.each([
    { flags: ['--project-id=7', '--project', 'Dev'], message: 'Cannot use both --project and --project-id' },
    { flags: ['--project-id='], message: 'Missing value for --project-id' },
    { flags: ['--project-id', '0'], message: 'Invalid project ID' },
  ])('rejects $flags before fetching the entry', async ({ flags, message }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(entryEdit(['100', ...flags])).rejects.toThrow('exit');
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(message));
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedPut).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("uses an explicit project ID in the entry's workspace without listing projects", async () => {
    const entry = { ...baseEntry, workspace_id: 456 };
    mockedGet.mockResolvedValueOnce(entry);
    mockedPut.mockResolvedValueOnce({ ...entry, project_id: 123 });

    await entryEdit(['100', '--project-id=123']);

    expect(config.getWorkspaceId).not.toHaveBeenCalled();
    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/me/time_entries/100');
    expect(mockedPut).toHaveBeenCalledExactlyOnceWith(
      '/workspaces/456/time_entries/100',
      expect.objectContaining({ workspace_id: 456, project_id: 123 })
    );
  });

  it('edits project by name', async () => {
    mockedGet.mockImplementation((path: string) => {
      if (path.includes('/time_entries/')) return Promise.resolve({ ...baseEntry });
      return Promise.resolve([{ id: 20, name: 'NewProject' }]);
    });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      project_id: 20,
      project_name: 'NewProject',
    });

    await entryEdit(['100', '-p', 'NewProject']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        project_id: 20,
      })
    );
  });

  it("looks up numeric project names in the entry's workspace, not the active one", async () => {
    const entry = { ...baseEntry, workspace_id: 456 };
    mockedGet.mockResolvedValueOnce(entry).mockResolvedValueOnce([{ id: 42, name: '123' }]);
    mockedPut.mockResolvedValueOnce({ ...entry, project_id: 42, project_name: '123' });

    await entryEdit(['100', '-p', '123']);

    expect(config.getWorkspaceId).not.toHaveBeenCalled();
    expect(mockedGet.mock.calls).toEqual([
      ['/me/time_entries/100'],
      ['/workspaces/456/projects?active=both&page=1&per_page=200'],
    ]);
    expect(mockedPut).toHaveBeenCalledExactlyOnceWith(
      '/workspaces/456/time_entries/100',
      expect.objectContaining({ workspace_id: 456, project_id: 42 })
    );
  });

  it('replaces tags', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry, tags: ['dev', 'sysadm'] });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      tags: ['dev', 'dart'],
    });

    await entryEdit(['100', '-t', 'dev,dart']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        tags: ['dev', 'dart'],
      })
    );
    expect(mockedPut.mock.calls[0][1]).not.toHaveProperty('tag_action');
  });

  it('does not call update when requested tags already match', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry, tags: ['dev', 'dart'] });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await entryEdit(['100', '-t', 'dev,dart']);

    expect(mockedPut).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith('No changes.');
    logSpy.mockRestore();
  });

  it('clears tags', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry, tags: ['dev'] });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      tags: null,
    });

    await entryEdit(['100', '-t', '']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        tags: [],
      })
    );
    expect(mockedPut.mock.calls[0][1]).not.toHaveProperty('tag_action');
  });

  it('prints not found when entry does not exist', async () => {
    mockedGet.mockRejectedValue(new ApiError(404, 'Not Found'));

    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await entryEdit(['999', '-d', 'Test']);

    expect(logSpy).toHaveBeenCalledWith('Entry 999 not found.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('prints not found when the API rejects the entry ID with 400', async () => {
    mockedGet.mockRejectedValue(new ApiError(400, 'Bad Request'));

    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await entryEdit(['999', '-d', 'Test']);

    expect(logSpy).toHaveBeenCalledWith('Entry 999 not found.');
    expect(process.exitCode).toBe(1);
    expect(mockedPut).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('re-throws non-400/404 lookup errors instead of masking them as not found', async () => {
    // "1404" in the body must not pass for a 404 status.
    mockedGet.mockRejectedValue(new ApiError(402, 'quota exceeded, resets in 1404 seconds'));

    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(entryEdit(['999', '-d', 'Test'])).rejects.toThrow('Toggl API 402: quota exceeded');

    expect(logSpy).not.toHaveBeenCalled();
    expect(mockedPut).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('lists matching IDs without writing any edits for an ambiguous project name', async () => {
    mockedGet.mockResolvedValueOnce(baseEntry).mockResolvedValueOnce([
      { id: 10, name: 'Dev' },
      { id: 20, name: 'DEV' },
    ]);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(entryEdit(['100', '-p', 'dev', '-d', 'Updated'])).rejects.toThrow('exit');
      expect(errorSpy).toHaveBeenCalledWith('Multiple projects match "dev". Use --project-id <id>:');
      expect(errorSpy).toHaveBeenCalledWith('  10  Dev');
      expect(errorSpy).toHaveBeenCalledWith('  20  DEV');
      expect(mockedPut).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('exits when project not found', async () => {
    mockedGet.mockImplementation((path: string) => {
      if (path.includes('/time_entries/')) return Promise.resolve({ ...baseEntry });
      return Promise.resolve([{ id: 10, name: 'Other' }]);
    });
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(entryEdit(['100', '-p', 'Missing'])).rejects.toThrow('exit');
    expect(mockedPut).not.toHaveBeenCalled();

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('edits duration only, recomputes stop from start', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      duration: 7200,
      stop: '2025-06-15T12:00:00Z',
    });

    await entryEdit(['100', '--dur', '2h']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        duration: 7200,
        stop: '2025-06-15T12:00:00.000Z',
        start: '2025-06-15T10:00:00Z',
        description: 'Original',
        project_id: 10,
      })
    );
    expect(mockedPut.mock.calls[0][1]).not.toHaveProperty('tags');
  });

  it('edits duration combined with description', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedPut.mockResolvedValue({
      ...baseEntry,
      description: 'New desc',
      duration: 5400,
      stop: '2025-06-15T11:30:00.000Z',
    });

    await entryEdit(['100', '-d', 'New desc', '--dur', '1h30m']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        description: 'New desc',
        duration: 5400,
        stop: '2025-06-15T11:30:00.000Z',
      })
    );
  });

  it('throws on invalid duration format', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });

    await expect(entryEdit(['100', '--dur', 'abc'])).rejects.toThrow('Invalid duration: abc');
  });

  it('rejects --dur on running timer', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(entryEdit(['100', '--dur', '1h'])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith(
      'Cannot change duration of a running timer. Stop it first with: tgp stop'
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('amends start time of a running timer, keeps it running', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });
    mockedPut.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });

    await entryEdit(['100', '--start', '2025-06-15T09:00:00Z']);

    const expectedStartEpoch = Math.floor(new Date('2025-06-15T09:00:00Z').getTime() / 1000);
    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        start: '2025-06-15T09:00:00.000Z',
        stop: null,
        // Toggl's negative-duration "running" convention, relative to the new start.
        duration: -expectedStartEpoch,
      })
    );
  });

  it('amends start time of a stopped entry, recomputes duration keeping stop fixed', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedPut.mockResolvedValue({ ...baseEntry, duration: 7200 });

    await entryEdit(['100', '--start', '2025-06-15T09:00:00Z']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        start: '2025-06-15T09:00:00.000Z',
        stop: '2025-06-15T11:00:00Z',
        duration: 7200,
      })
    );
  });

  it('combines --start and --dur on a stopped entry: stop = start + dur', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedPut.mockResolvedValue({ ...baseEntry, duration: 10800, stop: '2025-06-15T12:00:00Z' });

    await entryEdit(['100', '--start', '2025-06-15T09:00:00Z', '--dur', '3h']);

    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        start: '2025-06-15T09:00:00.000Z',
        stop: '2025-06-15T12:00:00.000Z',
        duration: 10800,
      })
    );
  });

  it('rejects --start after the stop time on a stopped entry', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(entryEdit(['100', '--start', '2025-06-15T12:00:00Z'])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Start time must be before the stop time.');
    expect(mockedPut).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('amends start time using bare HH:MM (today, local tz)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 15, 12, 0, 0));
    mockedGet.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });
    mockedPut.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });

    await entryEdit(['100', '--start', '09:00']);

    const expectedISO = new Date(2025, 5, 15, 9, 0, 0).toISOString();
    const expectedDuration = -Math.floor(new Date(expectedISO).getTime() / 1000);
    expect(mockedPut).toHaveBeenCalledWith(
      '/workspaces/123/time_entries/100',
      expect.objectContaining({
        start: expectedISO,
        stop: null,
        duration: expectedDuration,
      })
    );
    vi.useRealTimers();
  });

  it('rejects future start times', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 5, 15, 12, 0, 0));
    mockedGet.mockResolvedValue({ ...baseEntry, stop: null, duration: -1 });

    await expect(entryEdit(['100', '--start', '13:00'])).rejects.toThrow('cannot be in the future');

    expect(mockedPut).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
