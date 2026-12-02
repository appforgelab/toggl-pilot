import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
}));

import { get } from '../src/api.js';
import { me } from '../src/commands/me.js';

const mockedGet = vi.mocked(get);

describe('me command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prints the user name, email, and default workspace', async () => {
    mockedGet.mockResolvedValue({
      id: 123,
      email: 'jane@example.com',
      fullname: 'Jane Doe',
      default_workspace_id: 456,
    });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await me();

      expect(mockedGet).toHaveBeenCalledWith('/me');
      expect(logSpy).toHaveBeenCalledWith('Authenticated as: Jane Doe (jane@example.com)');
      expect(logSpy).toHaveBeenCalledWith('Default workspace: 456');
    } finally {
      logSpy.mockRestore();
    }
  });
});
