import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  del: vi.fn(),
}));

import { get, del } from '../src/api.js';
import { entryDelete } from '../src/commands/entry-delete.js';

const mockedGet = vi.mocked(get);
const mockedDel = vi.mocked(del);

const baseEntry = {
  id: 100,
  description: 'Test entry',
  start: '2025-06-15T10:00:00Z',
  stop: '2025-06-15T11:00:00Z',
  project_name: 'Dev-Pilot',
  workspace_id: 123,
};

describe('entryDelete command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { args: ['100', '200'] },
    { args: ['--force', '100'] },
    { args: ['100', '--force'] },
    { args: ['100', ''] },
    { args: ['100', '', '200'] },
    { args: ['', '100'] },
    { args: ['', '', '100'] },
    { args: [''] },
  ])('rejects invalid positional args with usage: $args', async ({ args }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(entryDelete(args)).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp entry-delete <entry_id>');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedDel).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('exits with usage message when no ID provided', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(entryDelete([])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Usage: tgp entry-delete <entry_id>');
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('handles 404 error during lookup', async () => {
    mockedGet.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await entryDelete(['999']);

    expect(logSpy).toHaveBeenCalledWith('Entry 999 not found.');
    expect(process.exitCode).toBe(1);
    expect(mockedDel).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('handles 400 error during lookup', async () => {
    mockedGet.mockRejectedValue(new ApiError(400, 'Bad Request'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await entryDelete(['999']);

    expect(logSpy).toHaveBeenCalledWith('Entry 999 not found.');
    expect(process.exitCode).toBe(1);
    expect(mockedDel).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('re-throws non-400/404 errors during lookup', async () => {
    // "1404" in the body must not pass for a 404 status.
    mockedGet.mockRejectedValue(new ApiError(402, 'quota exceeded, resets in 1404 seconds'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(entryDelete(['999'])).rejects.toThrow('Toggl API 402: quota exceeded');

    expect(logSpy).not.toHaveBeenCalled();
    expect(mockedDel).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('deletes entry and prints formatted output', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await entryDelete(['100']);

    expect(mockedDel).toHaveBeenCalledWith('/workspaces/123/time_entries/100');
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Deleted: Test entry'));
    logSpy.mockRestore();
  });

  it('handles 400 error during delete', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedDel.mockRejectedValue(new ApiError(400, 'Bad Request'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await entryDelete(['100']);

    expect(logSpy).toHaveBeenCalledWith('Entry 100 not found or already deleted.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('handles 404 error during delete', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedDel.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await entryDelete(['100']);

    expect(logSpy).toHaveBeenCalledWith('Entry 100 not found or already deleted.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-400/404 errors during delete', async () => {
    mockedGet.mockResolvedValue({ ...baseEntry });
    mockedDel.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(entryDelete(['100'])).rejects.toThrow('500');
  });

  it('shows fallback for entry without description or project', async () => {
    mockedGet.mockResolvedValue({
      ...baseEntry,
      description: '',
      project_name: null,
    });
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await entryDelete(['100']);

    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('(no description)'));
    expect(logSpy).toHaveBeenCalledWith(expect.not.stringContaining('['));
    logSpy.mockRestore();
  });
});
