import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  post: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: {
    getWorkspaceId: vi.fn().mockResolvedValue(123),
  },
}));

import { post } from '../src/api.js';
import { clientAdd } from '../src/commands/client-add.js';

const mockedPost = vi.mocked(post);

describe('clientAdd command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exits with usage message when no name provided', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(clientAdd([])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Usage: tgp client-add "Client Name" [--notes "Some notes"]');
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it.each([
    { args: ['Acme', 'Backup'] },
    { args: ['Acme', '--notes', 'Some notes', 'Backup'] },
    { args: ['--notes', 'Some notes', 'Acme', 'Backup'] },
    { args: ['', 'Backup'] },
    { args: ['Acme', ''] },
    { args: ['', '', 'Backup'] },
  ])('rejects extra positional args with usage: $args', async ({ args }) => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(clientAdd(args)).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp client-add "Client Name" [--notes "Some notes"]');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedPost).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('exits on unknown flag', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(clientAdd(['Acme', '--bogus'])).rejects.toThrow('exit');

    expect(logSpy).toHaveBeenCalledWith('Unknown flag: --bogus. Valid flag: --notes');
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('creates client and prints confirmation', async () => {
    mockedPost.mockResolvedValue({ id: 123456789, name: 'Acme Corp' });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientAdd(['Acme Corp']);

    expect(mockedPost).toHaveBeenCalledWith('/workspaces/123/clients', {
      name: 'Acme Corp',
    });
    expect(logSpy).toHaveBeenCalledWith('Created: Acme Corp (id: 123456789)');
    logSpy.mockRestore();
  });

  it.each([
    { args: ['Acme Corp', '--notes', 'Some notes'], flagOrder: 'after' },
    { args: ['--notes', 'Some notes', 'Acme Corp'], flagOrder: 'before' },
  ])('passes --notes to body with flag $flagOrder name', async ({ args }) => {
    mockedPost.mockResolvedValue({ id: 1, name: 'Acme Corp' });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientAdd(args);

    expect(mockedPost).toHaveBeenCalledWith('/workspaces/123/clients', {
      name: 'Acme Corp',
      notes: 'Some notes',
    });
    logSpy.mockRestore();
  });

  it('handles 400 error (duplicate/invalid name)', async () => {
    mockedPost.mockRejectedValue(new ApiError(400, 'Bad Request'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await clientAdd(['Acme Corp']);

    expect(logSpy).toHaveBeenCalledWith(
      'Client "Acme Corp" could not be created. Check for duplicates or invalid parameters.'
    );
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-400 errors', async () => {
    mockedPost.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(clientAdd(['Acme Corp'])).rejects.toThrow('500');
  });
});
