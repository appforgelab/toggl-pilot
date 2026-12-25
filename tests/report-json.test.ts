import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({ get: vi.fn() }));
vi.mock('../src/config.js', () => ({
  hasConfig: () => true,
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get } from '../src/api.js';
import { ApiError } from '../src/api-error.js';
import { run } from '../src/cli.js';
import { config } from '../src/config.js';

const entry = {
  id: 42,
  workspace_id: 123,
  description: 'Full description with "quotes"\nand Unicode: 🛠',
  start: '2025-12-28T17:00:00Z',
  stop: '2025-12-28T17:30:08Z',
  duration: 1808,
  project_id: 11,
  project_name: null,
  tags: ['one', 'two'],
  unrelated: 'not part of the contract',
};
const running = {
  ...entry,
  id: 43,
  description: null,
  tags: null,
  project_id: null,
  start: '2025-12-28T18:00:00Z',
  stop: null,
  duration: -1,
};
const projects = [
  { id: 11, name: 'Shared' },
  { id: 22, name: 'Shared' },
];
const data = [running, { ...entry, workspace_id: 456 }, entry];
const metadata = { workspace_id: '123', timezone: 'Asia/Bangkok' };
const assigned = { project_id: '11', project_name: 'Shared', duration_seconds: 1808 };
const unassigned = { project_id: null, project_name: null, duration_seconds: 3601 };
const week = { ...metadata, week: 1, year: 2026, start_date: '2025-12-29', end_date: '2026-01-04' };

function days(monday: number) {
  return {
    '2025-12-29': monday,
    '2025-12-30': 0,
    '2025-12-31': 0,
    '2026-01-01': 0,
    '2026-01-02': 0,
    '2026-01-03': 0,
    '2026-01-04': 0,
  };
}

async function report(command: string, ...args: string[]) {
  vi.mocked(console.log).mockClear();
  await run([command, '--json', ...args]);
  expect(console.error).not.toHaveBeenCalled();
  expect(process.exitCode ?? 0).toBe(0);
  expect(console.log).toHaveBeenCalledTimes(1);
  const [line] = vi.mocked(console.log).mock.calls[0];
  expect(console.log).toHaveBeenCalledWith(JSON.stringify(JSON.parse(line)));
  return JSON.parse(line);
}

describe('JSON reports through the CLI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('TZ', 'Asia/Bangkok');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-28T19:00:01.900Z'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.mocked(get).mockReset();
  });

  it('returns chronological, allowlisted entries with local offsets and exact subtotals', async () => {
    vi.mocked(get).mockResolvedValueOnce(data).mockResolvedValueOnce(projects);
    expect(await report('entry-list')).toEqual({
      ...metadata,
      date: '2025-12-29',
      entries: [
        {
          ...assigned,
          id: '42',
          description: entry.description,
          tags: entry.tags,
          start: '2025-12-29T00:00:00+07:00',
          stop: '2025-12-29T00:30:08+07:00',
          running: false,
        },
        {
          ...unassigned,
          id: '43',
          description: '',
          tags: [],
          start: '2025-12-29T01:00:00+07:00',
          stop: null,
          running: true,
        },
      ],
      projects: [assigned, unassigned],
      total_seconds: 5409,
    });
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('uses the ISO week-year and keeps seven local dates even without -v', async () => {
    const expected = {
      ...week,
      projects: [
        { ...assigned, daily_seconds: days(1808) },
        { ...unassigned, daily_seconds: days(3601) },
      ],
      daily_seconds: days(5409),
      total_seconds: 5409,
    };
    for (const flags of [[], ['-v']]) {
      vi.mocked(get).mockResolvedValueOnce(data).mockResolvedValueOnce(projects);
      expect(await report('week', ...flags)).toEqual(expected);
    }
    expect(get).toHaveBeenCalledTimes(4);
  });

  it('reconciles daily reports with weekly totals for a repeated project across days', async () => {
    const entries = [
      entry,
      { ...entry, id: 44, start: '2025-12-28T18:00:00Z', stop: '2025-12-28T18:30:08Z' },
      { ...entry, id: 45, start: '2026-01-04T16:30:00Z', stop: '2026-01-04T17:00:08Z' },
    ];
    vi.mocked(get).mockImplementation(async (path) => (path.startsWith('/me/') ? entries : projects));
    const monday = await report('entry-list', '-d', '2025-12-29');
    const sunday = await report('entry-list', '-d', '2026-01-04');
    const weekly = await report('week', '-d', '2026-01-01');
    expect(monday.total_seconds).toBe(3616);
    expect(sunday.total_seconds).toBe(1808);
    expect(weekly.daily_seconds).toEqual({
      ...days(monday.total_seconds),
      '2026-01-04': sunday.total_seconds,
    });
    expect(weekly.total_seconds).toBe(monday.total_seconds + sunday.total_seconds);
    expect(weekly.projects).toEqual([
      { ...assigned, daily_seconds: weekly.daily_seconds, duration_seconds: weekly.total_seconds },
    ]);
  });

  it('preserves metadata and zero totals for empty reports without looking up projects', async () => {
    vi.mocked(get).mockResolvedValue([]);
    expect(await report('entry-list', '-d', 'yesterday')).toEqual({
      ...metadata,
      date: '2025-12-28',
      entries: [],
      projects: [],
      total_seconds: 0,
    });
    expect(await report('week')).toEqual({
      ...week,
      projects: [],
      daily_seconds: days(0),
      total_seconds: 0,
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('uses the offset at each instant and attributes overnight time to the start day', async () => {
    vi.stubEnv('TZ', 'Europe/Rome');
    vi.mocked(get).mockResolvedValueOnce([
      {
        ...entry,
        start: '2026-03-28T22:30:00Z',
        stop: '2026-03-29T01:30:00Z',
        project_id: null,
        duration: 10800,
      },
    ]);
    const result = await report('entry-list', '-d', '2026-03-28');
    expect(result.entries[0]).toMatchObject({
      start: '2026-03-28T23:30:00+01:00',
      stop: '2026-03-29T03:30:00+02:00',
      duration_seconds: 10800,
    });
  });

  it.each(['entry-list', 'week'])(
    'keeps %s project identity and totals consistent with text',
    async (command) => {
      const entries = [
        entry,
        { ...entry, id: 44, project_id: 22 },
        { ...entry, id: 45, project_id: 33 },
        { ...entry, id: 46, project_id: 44, project_name: 'Fallback' },
        running,
      ];
      vi.mocked(get).mockResolvedValueOnce(entries).mockResolvedValueOnce(projects);
      const result = await report(command);
      expect(result.projects).toMatchObject([
        assigned,
        { ...assigned, project_id: '22' },
        { ...assigned, project_id: '33', project_name: null },
        { ...assigned, project_id: '44', project_name: 'Fallback' },
        unassigned,
      ]);
      expect(result.total_seconds).toBe(10833);
      const requests = [...vi.mocked(get).mock.calls];
      vi.mocked(get).mockClear().mockResolvedValueOnce(entries).mockResolvedValueOnce(projects);
      await run([command]);
      expect(get).toHaveBeenCalledTimes(2);
      expect(vi.mocked(get).mock.calls).toEqual(requests);
      expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/Total\s+3h00m/));
    }
  );

  it.each(['entry-list', 'week'])('never reports negative time for %s on clock skew', async (command) => {
    vi.mocked(get).mockResolvedValueOnce([{ ...running, start: '2025-12-28T19:00:02Z' }]);
    expect((await report(command)).total_seconds).toBe(0);
  });

  describe.each(['entry-list', 'week'])('%s errors', (command) => {
    it('rejects repeated --json before loading configuration', () => {
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'src/index.ts', command, '--json', '--json'],
        {
          encoding: 'utf8',
          env: { ...process.env, TOGGL_API_TOKEN: 'your_token_here' },
        }
      );
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toMatch(/^--json was given more than once\.\nUsage: tgp /);
    });

    it('does not leak excerpts of malformed API responses', async () => {
      vi.mocked(get).mockRejectedValueOnce(new SyntaxError('private response'));
      await run([command, '--json']);
      expect(console.log).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledExactlyOnceWith('Invalid JSON from Toggl API.');
      expect(process.exitCode).toBe(1);
    });

    it.each([401, 500])('prints only the HTTP status, not the response body (%i)', async (status) => {
      vi.mocked(get).mockRejectedValueOnce(new ApiError(status, 'private response'));
      await run([command, '--json']);
      expect(console.log).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledExactlyOnceWith('Toggl API ' + status);
      expect(process.exitCode).toBe(1);
    });

    it.each(['workspace', 'entry', 'project'])(
      'rejects unsafe %s IDs without partial output',
      async (kind) => {
        const unsafe = Number.MAX_SAFE_INTEGER + 1;
        if (kind === 'workspace') vi.mocked(config.getWorkspaceId).mockResolvedValueOnce(unsafe);
        vi.mocked(get)
          .mockResolvedValueOnce([
            {
              ...entry,
              id: kind === 'entry' ? unsafe : 1,
              project_id: kind === 'project' ? unsafe : null,
            },
          ])
          .mockResolvedValueOnce([]);
        await run([command, '--json']);
        expect(console.log).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/unsafe .*ID/i));
        expect(process.exitCode).toBe(1);
      }
    );
  });
});
