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
import { clientDelete } from '../src/commands/client-delete.js';

const mockedGet = vi.mocked(get);
const mockedDel = vi.mocked(del);

describe('clientDelete command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects an empty argument', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(clientDelete([''])).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp client-delete <client>');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(config.getWorkspaceId).not.toHaveBeenCalled();
      expect(mockedDel).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it.each(['Acme Corp', 'ACME corp'])('resolves an exact client name once: %s', async (input) => {
    mockedGet.mockResolvedValue([
      { id: 123, name: 'Acme Corp Europe', archived: false },
      { id: 456, name: 'Acme Corp', archived: false },
    ]);
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientDelete([input]);

    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients?status=active');
    expect(mockedDel).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients/456');
    logSpy.mockRestore();
  });

  it('does not delete a partial match', async () => {
    mockedGet.mockResolvedValue([{ id: 456, name: 'Acme Corp', archived: false }]);

    await expect(clientDelete(['Acme'])).rejects.toThrow('Client "Acme" not found.');
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it('requires an ID for ambiguous names even if one matches case', async () => {
    mockedGet.mockResolvedValue([
      { id: 456, name: 'Acme', archived: false },
      { id: 789, name: 'acme', archived: false },
    ]);

    await expect(clientDelete(['Acme'])).rejects.toThrow(
      'Multiple clients match "Acme". Use the numeric client ID:\n  456  Acme\n  789  acme'
    );
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it('does not delete a rounded ID from a name lookup', async () => {
    mockedGet.mockResolvedValue([{ id: Number.MAX_SAFE_INTEGER + 1, name: 'Acme', archived: false }]);

    await expect(clientDelete(['Acme'])).rejects.toThrow('Cannot safely resolve the client ID');
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it('ignores archived clients even if returned by the API', async () => {
    mockedGet.mockResolvedValue([{ id: 456, name: 'Acme', archived: true }]);

    await expect(clientDelete(['Acme'])).rejects.toThrow('Client "Acme" not found.');
    expect(mockedDel).not.toHaveBeenCalled();
  });

  it.each(['456', '9007199254740993'])('deletes client by ID without a lookup: %s', async (id) => {
    mockedDel.mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientDelete([id]);

    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedDel).toHaveBeenCalledWith(`/workspaces/123/clients/${id}`);
    expect(logSpy).toHaveBeenCalledWith(`Client ${id} deleted.`);
    logSpy.mockRestore();
  });

  it('handles 404 error gracefully', async () => {
    mockedDel.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await clientDelete(['999']);

    expect(logSpy).toHaveBeenCalledWith('Client 999 not found.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-404 errors', async () => {
    mockedDel.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(clientDelete(['123'])).rejects.toThrow('500');
  });
});
