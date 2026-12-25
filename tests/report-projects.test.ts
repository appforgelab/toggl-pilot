import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({ get: vi.fn() }));
vi.mock('../src/config.js', () => ({
  hasConfig: () => true,
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get } from '../src/api.js';
import { main } from '../src/cli.js';
import { config } from '../src/config.js';
import type { TimeEntry } from '../src/types.js';

function entry(id: number, time: string, minutes: number, project: number | null): TimeEntry {
  const start = `2026-05-04T${time}:00Z`;
  return {
    id,
    description: `Task ${id}`,
    start,
    stop: minutes < 0 ? null : new Date(Date.parse(start) + minutes * 60_000).toISOString(),
    duration: minutes * 60,
    project_id: project,
    project_name: null,
    tags: null,
    workspace_id: 123,
  };
}

const foreign = { ...entry(5, '07:00', 120, 11), workspace_id: 456, project_name: 'Foreign' };
const entriesPath = expect.stringMatching(/^\/me\/time_entries\?/);

function lines() {
  return vi
    .mocked(console.log)
    .mock.calls.flat()
    .join('\n')
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '));
}

describe.each(['entry-list', 'week', 'week -v'])('%s project reporting', (command) => {
  const args = command.split(' ');

  // All fixtures are on Monday; verbose rows also show the weekly total.
  function projectRow(name: string, duration: string) {
    return command === 'week -v' ? `${name} ${duration} - - - - - - ${duration}` : `${name} ${duration}`;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(get).mockReset().mockResolvedValue([]);
    vi.stubEnv('TZ', 'UTC');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-04T11:00:00Z'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('separates same-name projects, unknown IDs and unassigned time in the active workspace', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([
        foreign,
        entry(1, '09:00', 60, 11),
        entry(2, '10:00', 30, 22),
        entry(3, '10:30', 15, 99),
        entry(4, '10:45', -1, null),
      ])
      .mockResolvedValueOnce([
        { id: 11, name: 'Shared' },
        { id: 22, name: 'Shared' },
      ]);

    await main(args);

    const output = lines();
    expect(output.join('\n')).not.toMatch(/Task 5|Foreign/);
    if (command === 'entry-list') {
      expect(output).toContain('1 09:00-10:00 1h00m Task 1 — Shared (#11)');
      expect(output).toContain('2 10:00-10:30 0h30m Task 2 — Shared (#22)');
      expect(output).toContain('3 10:30-10:45 0h15m Task 3 — Unknown project (#99)');
      expect(output).toContain('4 10:45-... 0h15m Task 4 — — ● running');
    }
    expect(output).toContain(projectRow('Shared (#11)', '1h00m'));
    expect(output).toContain(projectRow('Shared (#22)', '0h30m'));
    expect(output).toContain(projectRow('Unknown project (#99)', '0h15m'));
    if (command === 'week -v') {
      expect(output).toContain(projectRow('—', '0h15m'));
      expect(output).toContain('Daily Total 2h00m - - - - - - 2h00m');
    } else {
      expect(output).not.toContain('— 0h15m');
      expect(output).toContain('Total 2h00m');
    }
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(vi.mocked(get).mock.calls).toEqual([
      [entriesPath],
      ['/workspaces/123/projects?active=both&page=1&per_page=200'],
    ]);
  });

  it('labels entries from archived projects on later pages', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([entry(1, '09:00', 60, 201)])
      .mockResolvedValueOnce(Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'Other' })))
      .mockResolvedValueOnce([{ id: 201, name: 'Archived', active: false }]);

    await main(args);

    expect(lines()).toContain(projectRow('Archived', '1h00m'));
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('skips the project lookup when only another workspace has entries', async () => {
    vi.mocked(get).mockResolvedValueOnce([foreign]);

    await main(args);

    const message =
      command === 'entry-list'
        ? 'No time entries for 2026-05-04'
        : 'No time entries for week 19 (May 04 – May 10)';
    expect(console.log).toHaveBeenCalledExactlyOnceWith(message);
    expect(get).toHaveBeenCalledExactlyOnceWith(entriesPath);
  });

  it('uses one fallback name per ID and keeps unambiguous project names unchanged', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([
        entry(1, '08:00', 15, 11),
        { ...entry(2, '08:15', 45, 11), project_name: 'Archived' },
        { ...entry(3, '09:00', 30, 22), project_name: 'Old name' },
      ])
      .mockResolvedValueOnce([
        { id: 22, name: 'Client' },
        { id: 33, name: 'Client' },
      ]);

    await main(args);

    const output = lines();
    expect(output).toContain(projectRow('Archived', '1h00m'));
    expect(output).toContain(projectRow('Client', '0h30m'));
    expect(output.join('\n')).not.toMatch(/Old name|Unknown project/);
  });

  it('keeps a project named like the unassigned marker separate from unassigned time', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([entry(1, '09:00', 60, 11), entry(2, '10:00', 30, null)])
      .mockResolvedValueOnce([{ id: 11, name: '—' }]);

    await main(args);

    const output = lines();
    expect(output).toContain(projectRow('— (#11)', '1h00m'));
    if (command === 'week -v') expect(output).toContain('— 0h30m - - - - - - 0h30m');
  });

  it('disambiguates a literal project name that matches a generated label', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce([entry(1, '09:00', 60, 11), entry(2, '10:00', 30, 22)])
      .mockResolvedValueOnce([{ id: 22, name: 'Unknown project (#11)' }]);

    await main(args);

    const output = lines();
    expect(output).toContain(projectRow('Unknown project (#11)', '1h00m'));
    expect(output).toContain(projectRow('Unknown project (#11) (#22)', '0h30m'));
  });
});
