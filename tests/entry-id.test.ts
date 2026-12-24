import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config.js', () => ({ hasConfig: () => true }));
vi.mock('../src/api.js', () => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(), post: vi.fn() }));

import { del, get, post, put } from '../src/api.js';
import { main } from '../src/cli.js';

describe('entry IDs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`exit ${code}`);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe.each(['entry-edit', 'entry-delete', 'resume'])('%s', (command) => {
    it.each([
      '',
      'current',
      ' ',
      ' 42',
      '42 ',
      '0',
      '000',
      '-1',
      '+1',
      '1.5',
      '1e3',
      '0x10',
      '1/2',
      '../current',
      '1?x',
      '1#x',
    ])('rejects %j before any request', async (id) => {
      const options = command === 'entry-edit' ? ['-d', 'Updated'] : [];
      // Pass negative IDs as positionals so the flag parser cannot mask a missing ID check.
      const args = id.startsWith('-') ? ['--', id] : [id];
      await expect(main([command, ...options, ...args])).rejects.toThrow('exit 1');

      expect(console.error).toHaveBeenCalledWith('Invalid entry ID. Expected a positive integer.');
      for (const request of [get, put, del, post]) expect(request).not.toHaveBeenCalled();
    });
  });

  describe.each(['00042', '9007199254740993'])('preserves entry ID %s', (id) => {
    // Simulate the numeric ID returned by JSON.parse, which can lose precision.
    const entry = {
      id: Number(id),
      workspace_id: 123,
      description: 'Test',
      start: '2025-06-15T10:00:00Z',
      stop: '2025-06-15T11:00:00Z',
      duration: 3600,
    };
    const lookup = `/me/time_entries/${id}`;
    const target = `/workspaces/123/time_entries/${id}`;

    it('uses the original ID for lookup, update and confirmation', async () => {
      vi.mocked(get).mockResolvedValueOnce(entry);
      vi.mocked(put).mockResolvedValueOnce({ ...entry, description: 'Review' });
      await main(['entry-edit', id, '-d', 'Review']);
      expect(get).toHaveBeenCalledExactlyOnceWith(lookup);
      expect(put).toHaveBeenCalledExactlyOnceWith(target, expect.anything());
      expect(console.log).toHaveBeenCalledWith(`Updated: Review (id: ${id})`);
    });

    it('uses the original ID for lookup and deletion', async () => {
      vi.mocked(get).mockResolvedValueOnce(entry);
      await main(['entry-delete', id]);
      expect(get).toHaveBeenCalledExactlyOnceWith(lookup);
      expect(del).toHaveBeenCalledExactlyOnceWith(target);
    });

    it('looks up the original ID after checking for a running timer', async () => {
      vi.mocked(get).mockResolvedValueOnce(null).mockResolvedValueOnce(entry);
      vi.mocked(post).mockResolvedValueOnce({ ...entry, id: 999 });
      await main(['resume', id]);
      expect(vi.mocked(get).mock.calls).toEqual([['/me/time_entries/current'], [lookup]]);
      expect(post).toHaveBeenCalledTimes(1);
    });
  });
});
