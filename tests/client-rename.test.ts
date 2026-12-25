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
import { clientRename } from '../src/commands/client-rename.js';

const mockedGet = vi.mocked(get);
const mockedPut = vi.mocked(put);

describe('clientRename command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([{ args: ['', 'New Name'] }, { args: ['456', ''] }])(
    'rejects an empty argument: $args',
    async ({ args }) => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('exit');
      });
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      try {
        await expect(clientRename(args)).rejects.toThrow('exit');

        expect(errorSpy).toHaveBeenCalledWith('Usage: tgp client-rename <client> "New Name"');
        expect(exitSpy).toHaveBeenCalledWith(1);
        expect(config.getWorkspaceId).not.toHaveBeenCalled();
        expect(mockedPut).not.toHaveBeenCalled();
      } finally {
        exitSpy.mockRestore();
        errorSpy.mockRestore();
      }
    }
  );

  it.each(['Acme Corp', 'ACME corp'])('resolves an exact client name once: %s', async (input) => {
    mockedGet.mockResolvedValue([
      { id: 123, name: 'Acme Corp Europe', archived: false },
      { id: 456, name: 'Acme Corp', archived: false },
    ]);
    mockedPut.mockResolvedValue({ id: 456, name: 'New' });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientRename([input, 'New']);

    expect(mockedGet).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients?status=active');
    expect(mockedPut).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients/456', { name: 'New' });
    logSpy.mockRestore();
  });

  it('does not rename a partial match', async () => {
    mockedGet.mockResolvedValue([{ id: 456, name: 'Acme Corp', archived: false }]);

    await expect(clientRename(['Acme', 'New'])).rejects.toThrow('Client "Acme" not found.');
    expect(mockedPut).not.toHaveBeenCalled();
  });

  it('requires an ID for ambiguous names even if one matches case', async () => {
    mockedGet.mockResolvedValue([
      { id: 456, name: 'Acme', archived: false },
      { id: 789, name: 'acme', archived: false },
    ]);

    await expect(clientRename(['Acme', 'New'])).rejects.toThrow(
      'Multiple clients match "Acme". Use the numeric client ID:\n  456  Acme\n  789  acme'
    );
    expect(mockedPut).not.toHaveBeenCalled();
  });

  it('renames client and prints confirmation', async () => {
    mockedPut.mockResolvedValue({ id: 456, name: 'Acme Corp' });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await clientRename(['456', 'Acme Corp']);

    expect(mockedGet).not.toHaveBeenCalled();
    expect(mockedPut).toHaveBeenCalledWith('/workspaces/123/clients/456', {
      name: 'Acme Corp',
    });
    expect(logSpy).toHaveBeenCalledWith('Client 456 renamed to "Acme Corp"');
    logSpy.mockRestore();
  });

  it('preserves the supplied ID in the request and confirmation if the response rounds it', async () => {
    const id = '9007199254740993';
    mockedPut.mockResolvedValue({ id: Number(id), name: 'New' });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await clientRename([id, 'New']);

      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedPut).toHaveBeenCalledWith(`/workspaces/123/clients/${id}`, { name: 'New' });
      expect(logSpy).toHaveBeenCalledWith(`Client ${id} renamed to "New"`);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('handles 404 error gracefully', async () => {
    mockedPut.mockRejectedValue(new ApiError(404, 'Not Found'));
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await clientRename(['999', 'New']);

    expect(logSpy).toHaveBeenCalledWith('Client 999 not found.');
    expect(process.exitCode).toBe(1);
    logSpy.mockRestore();
  });

  it('re-throws non-404 errors', async () => {
    mockedPut.mockRejectedValue(new ApiError(500, 'Server Error'));

    await expect(clientRename(['123', 'New'])).rejects.toThrow('500');
  });
});
