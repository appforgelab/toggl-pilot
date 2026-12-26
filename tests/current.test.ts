import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main, run } from '../src/cli.js';
import { config, ConfigNotFoundError } from '../src/config.js';

const timer = {
  id: 4383745312,
  workspace_id: 123456,
  description: 'Implement JSON output',
  project_id: 1001,
  tags: ['dev', 'feature'],
  start: '2026-12-25T07:30:00Z',
  stop: null,
  duration: -1,
  unrelated: 'not part of the contract',
};
const text = `Running:   Implement JSON output
Project:   Unknown project (#1001)
Tags:      dev, feature
Started:   14:30
Elapsed:   1h25m
ID:        4383745312`;
const json = {
  workspace_id: '123456',
  timezone: 'Asia/Bangkok',
  entry: {
    id: '4383745312',
    description: timer.description,
    project_id: '1001',
    project_name: null,
    tags: timer.tags,
    start: '2026-12-25T14:30:00+07:00',
    stop: null,
    duration_seconds: 5100,
    running: true,
  },
};

function stdout(output: string) {
  expect(vi.mocked(console.log).mock.calls.flat().join('\n')).toBe(output);
  expect(console.error).not.toHaveBeenCalled();
  expect(process.exitCode ?? 0).toBe(0);
  expect(process.exit).not.toHaveBeenCalled();
}

async function request(args: string[], failure?: string) {
  await run(['current', ...args]);
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, options] = vi.mocked(fetch).mock.calls[0];
  expect(url).toBe('https://api.track.toggl.com/api/v9/me/time_entries/current');
  expect(options?.method ?? 'GET').toBe('GET');
  if (failure) {
    expect(console.log).not.toHaveBeenCalled();
    expect(vi.mocked(console.error).mock.calls).toEqual([[failure]]);
    expect(process.exitCode).toBe(1);
  }
}

describe('current through the CLI', () => {
  beforeEach(() => {
    vi.stubEnv('TOGGL_API_TOKEN', 'test');
    vi.stubEnv('TOGGL_WORKSPACE_ID', '999');
    vi.stubEnv('TZ', 'Asia/Bangkok');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T08:55:00.900Z'));
    vi.stubGlobal('fetch', vi.fn());
    vi.spyOn(config, 'getWorkspaceId').mockRejectedValue(new Error('unexpected workspace lookup'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
  });

  afterEach(() => {
    expect(config.getWorkspaceId).not.toHaveBeenCalled();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(['--help', '-h'])('shows %s without authentication', (flag) => {
    vi.stubEnv('TOGGL_API_TOKEN', 'your_token_here');
    main(['current', flag]);
    expect(fetch).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Usage: tgp current [--json]'));
    expect(console.error).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
  });

  it.each([
    { args: ['1'], message: 'Unexpected argument: 1.' },
    { args: ['--date'], message: 'Unknown flag: --date. Valid flag: --json' },
    { args: ['--json', '--json'], message: '--json was given more than once.' },
  ])('rejects $args before making requests', ({ args, message }) => {
    expect(() => main(['current', ...args])).toThrow('exit');
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(console.log).not.toHaveBeenCalled();
    expect(vi.mocked(console.error).mock.calls).toEqual([[message], ['Usage: tgp current [--json]']]);
    expect(fetch).not.toHaveBeenCalled();
  });

  describe.each([false, true])('json: %s', (asJson) => {
    const args = asJson ? ['--json'] : [];
    async function success(data: unknown, human: string, object: unknown) {
      vi.mocked(fetch).mockResolvedValueOnce(Response.json(data));
      await request(args);
      stdout(asJson ? JSON.stringify(object) : human);
    }

    it('shows the timer from another workspace without fetching a missing name', async () => {
      await success(timer, text, json);
    });

    it.each([null, '  '])('treats project_name %j as unknown', async (project_name) => {
      await success({ ...timer, project_name }, text, json);
    });

    it('keeps full names, tags and descriptions without a configured workspace', async () => {
      vi.stubEnv('TOGGL_WORKSPACE_ID', undefined);
      const fields = { description: 'Fix "quotes"\nand Unicode 🛠', project_name: 'Dev 🚀', tags: ['α', 'β'] };
      await success(
        { ...timer, ...fields },
        text
          .replace(timer.description, fields.description)
          .replace('Unknown project (#1001)', 'Dev 🚀')
          .replace('dev, feature', 'α, β'),
        { ...json, entry: { ...json.entry, ...fields } }
      );
    });

    it('includes the local start date and all elapsed time for an overnight timer', async () => {
      await success(
        { ...timer, start: '2026-12-23T16:30:00Z', project_id: null, tags: null, description: null },
        `Running:   (no description)
Project:   —
Tags:      —
Started:   2026-12-23 23:30
Elapsed:   40h25m
ID:        4383745312`,
        {
          ...json,
          entry: {
            ...json.entry,
            description: '',
            project_id: null,
            tags: [],
            start: '2026-12-23T23:30:00+07:00',
            duration_seconds: 145500,
          },
        }
      );
    });

    it('crosses local midnight and the spring clock change on the same UTC date', async () => {
      vi.stubEnv('TZ', 'America/New_York');
      vi.setSystemTime(new Date('2026-03-08T07:30:00Z'));
      await success(
        { ...timer, start: '2026-03-08T04:30:00Z' },
        text.replace('14:30', '2026-03-07 23:30').replace('1h25m', '3h00m'),
        {
          ...json,
          timezone: 'America/New_York',
          entry: { ...json.entry, start: '2026-03-07T23:30:00-05:00', duration_seconds: 10800 },
        }
      );
    });

    it('clamps a future start to zero', async () => {
      vi.setSystemTime(new Date('2026-12-25T07:00:00Z'));
      await success(timer, text.replace('1h25m', '0h00m'), {
        ...json,
        entry: { ...json.entry, duration_seconds: 0 },
      });
    });

    it('succeeds when idle without a configured workspace', async () => {
      vi.stubEnv('TOGGL_WORKSPACE_ID', undefined);
      await success(null, 'No running timer.', { workspace_id: null, timezone: 'Asia/Bangkok', entry: null });
    });

    it('also treats an empty response as idle', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
      await request(args);
      stdout(asJson ? '{"workspace_id":null,"timezone":"Asia/Bangkok","entry":null}' : 'No running timer.');
    });

    it('rejects missing credentials before making requests', () => {
      vi.stubEnv('TOGGL_API_TOKEN', 'your_token_here');
      expect(() => main(['current', ...args])).toThrow('exit');
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.log).not.toHaveBeenCalled();
      expect(vi.mocked(console.error).mock.calls).toEqual([[new ConfigNotFoundError().message]]);
      expect(fetch).not.toHaveBeenCalled();
    });

    it.each([401, 402])('reports HTTP %i', async (status) => {
      vi.mocked(fetch).mockResolvedValueOnce(new Response('private body', { status }));
      await request(args, asJson ? `Toggl API ${status}` : `Toggl API ${status}: private body`);
    });

    it('reports network failures', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
      await request(args, 'offline');
    });
  });

  it.each([
    ['id', 'entry'],
    ['workspace_id', 'workspace'],
    ['project_id', 'project'],
  ])('rejects an unsafe %s in JSON mode', async (field, kind) => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...timer, [field]: Number.MAX_SAFE_INTEGER + 1 }));
    await request(['--json'], `Unsafe ${kind} ID in response.`);
  });

  it('only emits a null workspace ID when idle', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ...timer, workspace_id: null }));
    await request(['--json'], 'Unsafe workspace ID in response.');
  });

  it('omits parser excerpts from JSON mode errors', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('private malformed response'));
    await request(['--json'], 'Invalid JSON from Toggl API.');
  });
});
