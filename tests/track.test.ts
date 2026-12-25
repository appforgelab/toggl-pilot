import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: {
    getWorkspaceId: vi.fn().mockResolvedValue(123),
  },
}));

import { get, post } from '../src/api.js';
import { config } from '../src/config.js';
import { track } from '../src/commands/track.js';

const mockedGet = vi.mocked(get);
const mockedPost = vi.mocked(post);

describe('track command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates local input before any request', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const cases: Array<{ args: string[]; message: string }> = [
      {
        args: ['Work', '-p', '007', '--project-id', '7'],
        message: 'Cannot use both --project and --project-id',
      },
      { args: ['Work', '--project-id', ''], message: 'Missing value for --project-id' },
      { args: ['Work', '--project-id', '9007199254740992'], message: 'Invalid project ID' },
      { args: ['Work', '-p', 'Project', '--at', '09:00'], message: 'Both --at and --dur' },
      { args: ['Work', '-p', 'Project', '--dur', '30m'], message: 'Both --at and --dur' },
      { args: ['Work', '-p', 'Project', '--date', 'yesterday'], message: '--date requires both' },
      {
        args: ['Work', '-p', 'Project', '--at', '09:00', '--dur', '30m', '--date', 'foo'],
        message: 'Invalid date: foo',
      },
      {
        args: ['Work', '-p', 'Project', '--at', '09:00', '--dur', '30m', '--date', '2025-02-31'],
        message: 'Invalid date: 2025-02-31',
      },
      {
        args: ['Work', '-p', 'Project', '--at', '09:00', '--dur', '30m', '--date', '06-15-2025'],
        message: 'Invalid date: 06-15-2025',
      },
      { args: ['Work', '-p', 'Project', '--at', '25:00', '--dur', '30m'], message: 'Invalid time: 25:00' },
      { args: ['Work', '-p', 'Project', '--at', '09:00', '--dur', 'abc'], message: 'Invalid duration: abc' },
    ];

    try {
      for (const { args, message } of cases) {
        errorSpy.mockClear();
        exitSpy.mockClear();

        const error = await track(args).then(
          () => undefined,
          (e: Error) => e
        );

        expect(error, `args: ${args.join(' ')}`).toBeDefined();
        const printed = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
        expect(`${printed}\n${error?.message}`, `args: ${args.join(' ')}`).toContain(message);
        expect(config.getWorkspaceId).not.toHaveBeenCalled();
        expect(mockedGet).not.toHaveBeenCalled();
        expect(mockedPost).not.toHaveBeenCalled();
      }
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it.each([
    { args: ['Work', 'Extra'] },
    { args: ['Work', '-p', 'Project', 'Extra'] },
    { args: ['-p', 'Project', 'Work', 'Extra'] },
    { args: ['', 'Extra'] },
    { args: ['Work', ''] },
    { args: ['', '', 'Extra'] },
  ])('rejects extra positional args with usage: $args', async ({ args }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(track(args)).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(
        'Usage: tgp track "Description" [-p <name>|--project-id <id>] [-t tag1,tag2] [--at [H]H:MM] [--dur 1h30m] [-d YYYY-MM-DD|yesterday]'
      );
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedPost).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('starts a running timer without project', async () => {
    mockedPost.mockResolvedValue({
      id: 999,
      description: 'Test',
      start: '2025-06-15T10:00:00Z',
      duration: -1,
      project_id: null,
      project_name: null,
      tags: null,
      workspace_id: 123,
    });

    await track(['Test']);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        description: 'Test',
        duration: -1,
        workspace_id: 123,
        created_with: 'toggl-pilot',
      })
    );
  });

  it.each([
    { args: ['Fix bug', '-p', 'dev-pilot'], flagOrder: 'after' },
    { args: ['-p', 'dev-pilot', 'Fix bug'], flagOrder: 'before' },
  ])('starts a timer with project flag $flagOrder description (exact match)', async ({ args }) => {
    mockedGet.mockResolvedValue([
      { id: 10, name: 'Dev-Pilot' },
      { id: 20, name: 'Other' },
    ]);
    mockedPost.mockResolvedValue({
      id: 1000,
      description: 'Fix bug',
      start: '2025-06-15T10:00:00Z',
      duration: -1,
      project_id: 10,
      project_name: 'Dev-Pilot',
      tags: null,
      workspace_id: 123,
    });

    await track(args);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        project_id: 10,
      })
    );
  });

  it('uses an explicit project ID in the configured workspace without listing projects', async () => {
    mockedPost.mockResolvedValueOnce({ id: 1000, project_id: 7, project_name: 'Dev' });

    await track(['Work', '--project-id', '007']);

    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedPost).toHaveBeenCalledExactlyOnceWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({ workspace_id: 123, project_id: 7 })
    );
  });

  it('looks up numeric project names in the active workspace before starting the timer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T10:00:00Z'));
    mockedGet.mockImplementationOnce(async () => {
      vi.advanceTimersByTime(5000);
      return [{ id: 42, name: '007' }];
    });
    mockedPost.mockResolvedValueOnce({ id: 1000, project_id: 42, project_name: '007' });

    try {
      await track(['Work', '-p', '007']);

      expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
      expect(mockedGet).toHaveBeenCalledExactlyOnceWith(
        '/workspaces/123/projects?active=both&page=1&per_page=200'
      );
      expect(mockedPost).toHaveBeenCalledExactlyOnceWith(
        '/workspaces/123/time_entries',
        expect.objectContaining({ project_id: 42, start: '2025-06-15T10:00:05.000Z' })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('exits when project not found', async () => {
    mockedGet.mockResolvedValue([{ id: 10, name: 'Other' }]);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '-p', 'Missing'])).rejects.toThrow('exit');
    expect(mockedPost).not.toHaveBeenCalled();

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('does not use a rounded project ID from a name lookup', async () => {
    mockedGet.mockResolvedValueOnce([{ id: Number.MAX_SAFE_INTEGER + 1, name: 'Dev' }]);
    await expect(track(['Work', '-p', 'Dev'])).rejects.toThrow('Cannot safely resolve the project ID');
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('exits on ambiguous project match', async () => {
    mockedGet.mockResolvedValue([
      { id: 10, name: 'Project' },
      { id: 20, name: 'project' },
    ]);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(track(['Work', '-p', 'project'])).rejects.toThrow('exit');

      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(errorSpy).toHaveBeenCalledWith('Multiple projects match "project". Use --project-id <id>:');
      expect(errorSpy).toHaveBeenCalledWith('  10  Project');
      expect(errorSpy).toHaveBeenCalledWith('  20  project');
      expect(mockedPost).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('creates a timed entry with --at and --dur', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T12:00:00'));

    mockedPost.mockResolvedValue({
      id: 2000,
      description: 'Standup',
      start: expect.any(String),
      duration: 1800,
      project_id: null,
      project_name: null,
      tags: null,
      workspace_id: 123,
    });

    await track(['Standup', '--at', '09:00', '--dur', '30m']);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        duration: 30 * 60,
        description: 'Standup',
      })
    );

    vi.useRealTimers();
  });

  it('exits when only --at is provided without --dur', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '--at', '09:00'])).rejects.toThrow('exit');

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('exits when --date is provided without --at and --dur', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '--date', 'yesterday'])).rejects.toThrow('exit');

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('exits on invalid date value', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '--at', '09:00', '--dur', '30m', '--date', 'foo'])).rejects.toThrow('exit');

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('exits on impossible calendar date (Feb 31)', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '--at', '09:00', '--dur', '30m', '--date', '2025-02-31'])).rejects.toThrow(
      'exit'
    );

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('exits on malformed date (MM-DD-YYYY)', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });

    await expect(track(['Work', '--at', '09:00', '--dur', '30m', '--date', '06-15-2025'])).rejects.toThrow(
      'exit'
    );

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('creates a timed entry with --date for a specific date', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T12:00:00'));

    mockedPost.mockResolvedValue({
      id: 3000,
      description: 'Standup',
      start: expect.any(String),
      duration: 1800,
      project_id: null,
      project_name: null,
      tags: null,
      workspace_id: 123,
    });

    await track(['Standup', '--at', '09:00', '--dur', '30m', '--date', '2025-06-10']);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        start: new Date('2025-06-10T09:00:00').toISOString(),
        duration: 30 * 60,
        description: 'Standup',
      })
    );

    vi.useRealTimers();
  });

  it('creates a timed entry with --date yesterday', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T12:00:00'));

    mockedPost.mockResolvedValue({
      id: 3001,
      description: 'Review',
      start: expect.any(String),
      duration: 3600,
      project_id: null,
      project_name: null,
      tags: null,
      workspace_id: 123,
    });

    await track(['Review', '--at', '14:00', '--dur', '1h', '-d', 'yesterday']);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        start: new Date('2025-06-14T14:00:00').toISOString(),
        duration: 3600,
        description: 'Review',
      })
    );

    vi.useRealTimers();
  });

  it('yesterday resolves correctly around midnight (local calendar)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-06-15T00:30:00'));

    mockedPost.mockResolvedValue({
      id: 3002,
      description: 'Late work',
      start: expect.any(String),
      duration: 1800,
      project_id: null,
      project_name: null,
      tags: null,
      workspace_id: 123,
    });

    await track(['Late work', '--at', '23:30', '--dur', '30m', '-d', 'yesterday']);

    expect(mockedPost).toHaveBeenCalledWith(
      '/workspaces/123/time_entries',
      expect.objectContaining({
        start: new Date('2025-06-14T23:30:00').toISOString(),
        duration: 30 * 60,
        description: 'Late work',
      })
    );

    vi.useRealTimers();
  });
});
