import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: {
    getWorkspaceId: vi.fn().mockResolvedValue(123),
  },
}));

import { get, put } from '../src/api.js';
import { config } from '../src/config.js';
import { projectArchive } from '../src/commands/project-archive.js';

const mockedGet = vi.mocked(get);
const mockedPut = vi.mocked(put);

describe('projectArchive command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { args: ['456', '789'] },
    { args: ['Backend', 'Other'] },
    { args: ['Backend', ''] },
    { args: ['Backend', '', 'Other'] },
    { args: ['', 'Backend'] },
    { args: [''] },
  ])('rejects invalid positional args with usage: $args', async ({ args }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(projectArchive(args)).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp project-archive <project>');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(config.getWorkspaceId).not.toHaveBeenCalled();
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedPut).not.toHaveBeenCalled();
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

    await expect(projectArchive([])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Usage: tgp project-archive <project>');
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('exits when project name is not found', async () => {
    mockedGet.mockResolvedValue([{ id: 456, name: 'Backend' }]);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(projectArchive(['abc'])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Project "abc" not found.');
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('archives project and prints confirmation', async () => {
    mockedPut.mockResolvedValue({ id: 456 });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await projectArchive(['456']);

    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedPut).toHaveBeenCalledWith('/workspaces/123/projects/456', {
      active: false,
    });
    expect(logSpy).toHaveBeenCalledWith('Project 456 archived.');
    logSpy.mockRestore();
  });

  it.each(['Backend', 'Backend Service'])('archives project by name: %s', async (name) => {
    mockedGet.mockResolvedValue([{ id: 456, name }]);
    mockedPut.mockResolvedValue({ id: 456 });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await projectArchive([name]);

    expect(mockedGet).toHaveBeenCalledWith('/workspaces/123/projects');
    expect(mockedPut).toHaveBeenCalledWith('/workspaces/123/projects/456', {
      active: false,
    });
    expect(logSpy).toHaveBeenCalledWith('Project 456 archived.');
    logSpy.mockRestore();
  });

  it('exits on ambiguous project name', async () => {
    mockedGet.mockResolvedValue([
      { id: 456, name: 'Backend' },
      { id: 789, name: 'backend' },
    ]);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(projectArchive(['Backend'])).rejects.toThrow('exit');

    expect(errorSpy).toHaveBeenCalledWith(
      'Multiple projects match "Backend". Use the numeric project ID:\n  456  Backend\n  789  backend'
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('handles 404 error gracefully', async () => {
    mockedPut.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await projectArchive(['999']);

    expect(logSpy).toHaveBeenCalledWith('Project 999 not found.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-404 errors', async () => {
    mockedPut.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(projectArchive(['123'])).rejects.toThrow('500');
  });
});
