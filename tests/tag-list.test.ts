import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
}));

vi.mock('../src/config.js', () => ({
  config: {
    getWorkspaceId: vi.fn().mockResolvedValue(123),
  },
}));

import { get } from '../src/api.js';
import { tagList } from '../src/commands/tag-list.js';

const mockedGet = vi.mocked(get);

describe('tagList command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists tags with IDs and names', async () => {
    mockedGet.mockResolvedValue([
      { id: 456, name: 'Bug' },
      { id: 789, name: 'Feature' },
    ]);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await tagList();

      expect(mockedGet).toHaveBeenCalledWith('/workspaces/123/tags');
      expect(logSpy).toHaveBeenCalledWith('\nTags in workspace 123\n');
      expect(logSpy).toHaveBeenCalledWith('  ID           Name');
      expect(logSpy).toHaveBeenCalledWith('  ──────────── ────────────────────');
      expect(logSpy).toHaveBeenCalledWith('  456          Bug');
      expect(logSpy).toHaveBeenCalledWith('  789          Feature');
    } finally {
      logSpy.mockRestore();
    }
  });

  it('prints a message when no tags are found', async () => {
    mockedGet.mockResolvedValue([]);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      await tagList();

      expect(mockedGet).toHaveBeenCalledWith('/workspaces/123/tags');
      expect(logSpy).toHaveBeenCalledWith(
        'No tags found. Tags are created automatically when you use them in a time entry.'
      );
    } finally {
      logSpy.mockRestore();
    }
  });
});
