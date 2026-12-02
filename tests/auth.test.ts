import { ApiError } from '../src/api-error.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  getWithToken: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  setConfigVar: vi.fn(),
}));

import { getWithToken } from '../src/api.js';
import { setConfigVar } from '../src/config.js';
import { auth, authUsage } from '../src/commands/auth.js';

const mockedGetWithToken = vi.mocked(getWithToken);
const mockedSetConfigVar = vi.mocked(setConfigVar);

function mockExit() {
  return vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit');
  });
}

describe('auth command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exits with usage when no token provided', async () => {
    const exitSpy = mockExit();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(auth([])).rejects.toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(`Usage: ${authUsage}`);
      expect(errorSpy).toHaveBeenCalledWith('Get your token at https://track.toggl.com/profile');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGetWithToken).not.toHaveBeenCalled();
      expect(mockedSetConfigVar).not.toHaveBeenCalled();
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('saves the token and prints the config path and user on success', async () => {
    mockedGetWithToken.mockResolvedValue({ fullname: 'Jane Doe', email: 'jane@example.com' });
    mockedSetConfigVar.mockReturnValue('/home/user/.config/tgp/config.env');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await auth(['DUMMY_TOKEN_A']);

      expect(mockedGetWithToken).toHaveBeenCalledWith('/me', 'DUMMY_TOKEN_A');
      expect(mockedSetConfigVar).toHaveBeenCalledWith('TOGGL_API_TOKEN', 'DUMMY_TOKEN_A');
      expect(logSpy).toHaveBeenCalledWith('Config saved to /home/user/.config/tgp/config.env');
      expect(logSpy).toHaveBeenCalledWith('Authenticated as Jane Doe (jane@example.com)');
    } finally {
      logSpy.mockRestore();
    }
  });

  it('prints Authentication failed, exits 1, and writes no config on a rejected token', async () => {
    mockedGetWithToken.mockRejectedValue(new ApiError(403, 'Forbidden'));
    const exitSpy = mockExit();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = 'DUMMY_TOKEN_B';

    try {
      await expect(auth([token])).rejects.toThrow('exit');

      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedGetWithToken).toHaveBeenCalledWith('/me', token);
      expect(mockedSetConfigVar).not.toHaveBeenCalled();
      const output = errorSpy.mock.calls.flat().join('\n');
      expect(output).toContain('Authentication failed');
      expect(output).not.toContain(token);
    } finally {
      exitSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
