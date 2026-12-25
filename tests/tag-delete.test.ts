import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
  del: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: {
    getWorkspaceId: vi.fn().mockResolvedValue(123),
  },
}));

import { get, del } from '../src/api.js';
import { config } from '../src/config.js';
import { tagDelete } from '../src/commands/tag-delete.js';

const mockedGet = vi.mocked(get);
const mockedDel = vi.mocked(del);

describe('tagDelete command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects an empty argument', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(tagDelete([''])).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp tag-delete <tag>');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(config.getWorkspaceId).not.toHaveBeenCalled();
      expect(mockedDel).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it.each(['Acme Corp', 'ACME corp'])('resolves an exact tag name once: %s', async (input) => {
    mockedGet.mockResolvedValue([
      { id: 123, name: 'Acme Corp Europe' },
      { id: 456, name: 'Acme Corp' },
    ]);
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await tagDelete([input]);

    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/workspaces/123/tags');
    expect(mockedDel).toHaveBeenCalledExactlyOnceWith('/workspaces/123/tags/456');
    logSpy.mockRestore();
  });

  it('does not delete a partial match', async () => {
    mockedGet.mockResolvedValue([{ id: 456, name: 'Acme Corp' }]);

    await expect(tagDelete(['Acme'])).rejects.toThrow('Tag "Acme" not found.');
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it('requires an ID for ambiguous names even if one matches case', async () => {
    mockedGet.mockResolvedValue([
      { id: 456, name: 'Acme' },
      { id: 789, name: 'acme' },
    ]);

    await expect(tagDelete(['Acme'])).rejects.toThrow(
      'Multiple tags match "Acme". Use the numeric tag ID:\n  456  Acme\n  789  acme'
    );
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it('does not delete a rounded ID from a name lookup', async () => {
    mockedGet.mockResolvedValue([{ id: Number.MAX_SAFE_INTEGER + 1, name: 'Acme' }]);

    await expect(tagDelete(['Acme'])).rejects.toThrow('Cannot safely resolve the tag ID');
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it.each(['456', '9007199254740993'])('deletes tag by ID without a lookup: %s', async (id) => {
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await tagDelete([id]);

    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedDel).toHaveBeenCalledWith(`/workspaces/123/tags/${id}`);
    expect(logSpy).toHaveBeenCalledWith(`Tag ${id} deleted.`);
    logSpy.mockRestore();
  });

  it('handles 404 error gracefully', async () => {
    mockedDel.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await tagDelete(['999']);

    expect(logSpy).toHaveBeenCalledWith('Tag 999 not found.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-404 errors', async () => {
    mockedDel.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(tagDelete(['123'])).rejects.toThrow('500');
  });
});
