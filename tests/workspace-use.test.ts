import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
}));

vi.mock('../src/config.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/config.js')>()),
  setConfigVar: vi.fn(),
}));

import { get } from '../src/api.js';
import { setConfigVar } from '../src/config.js';
import { workspaceUse } from '../src/commands/workspace-use.js';

const mockedGet = vi.mocked(get);
const mockedSetConfigVar = vi.mocked(setConfigVar);

function mockExit() {
  return vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit');
  });
}

describe('workspaceUse command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { args: ['12345', '67890'] },
    { args: ['12345', ''] },
    { args: ['12345', '', '67890'] },
    { args: ['', '12345'] },
    { args: [''] },
  ])('rejects invalid positional args with usage: $args', async ({ args }) => {
    const exitSpy = mockExit();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(workspaceUse(args)).rejects.toThrow('exit');

      expect(errSpy).toHaveBeenCalledWith('Usage: tgp workspace-use <workspace_id>');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGet).not.toHaveBeenCalled();
      expect(mockedSetConfigVar).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errSpy.mockRestore();
    }
  });

  it('exits with usage when no id provided', async () => {
    const exitSpy = mockExit();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(workspaceUse([])).rejects.toThrow('exit');

    expect(errSpy).toHaveBeenCalledWith('Usage: tgp workspace-use <workspace_id>');
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(mockedGet).not.toHaveBeenCalled();
    exitSpy.mockRestore();
    errSpy.mockRestore();
  });

  it.each(['abc', ' ', ' 12', '12 ', '0', '-1', '+1', '1.5', '1.0', '1e3', '0x10', '9007199254740993'])(
    'rejects %j before checking membership or saving config',
    async (raw) => {
      const exitSpy = mockExit();
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockedGet.mockResolvedValue([]);

      try {
        await expect(workspaceUse([raw])).rejects.toThrow('exit');
        expect(mockedGet).not.toHaveBeenCalled();
        expect(mockedSetConfigVar).not.toHaveBeenCalled();
        expect(errSpy).toHaveBeenCalledWith(
          'Invalid workspace ID. Use decimal digits only (1 to 9007199254740991).'
        );
        expect(exitSpy).toHaveBeenCalledWith(1);
      } finally {
        exitSpy.mockRestore();
        errSpy.mockRestore();
      }
    }
  );

  it('exits when workspace id is not found', async () => {
    mockedGet.mockResolvedValue([{ id: 12345, name: 'My Workspace' }]);
    const exitSpy = mockExit();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(workspaceUse(['99999'])).rejects.toThrow('exit');

    expect(mockedGet).toHaveBeenCalledWith('/me/workspaces');
    expect(errSpy).toHaveBeenCalledWith(
      "Workspace 99999 not found. Run 'tgp workspace-list' to see available workspaces."
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(mockedSetConfigVar).not.toHaveBeenCalled();
    exitSpy.mockRestore();
    errSpy.mockRestore();
  });

  it.each(['67890', '00067890'])(
    'saves the matching workspace ID for %s and prints confirmation',
    async (raw) => {
      mockedGet.mockResolvedValue([
        { id: 12345, name: 'My Workspace' },
        { id: 67890, name: 'Client Workspace' },
      ]);
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      await workspaceUse([raw]);

      expect(mockedGet).toHaveBeenCalledWith('/me/workspaces');
      expect(mockedSetConfigVar).toHaveBeenCalledWith('TOGGL_WORKSPACE_ID', '67890');
      expect(logSpy).toHaveBeenCalledWith('Active workspace set to: Client Workspace (67890)');
      logSpy.mockRestore();
    }
  );
});
