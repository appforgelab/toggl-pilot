import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/api.js', () => ({ get: vi.fn() }));
vi.mock('../src/config.js', () => ({
  hasConfig: () => true,
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { get } from '../src/api.js';
import { ApiError } from '../src/api-error.js';
import { main, run } from '../src/cli.js';
import { config } from '../src/config.js';

const lists = [
  [
    'project-list',
    'projects',
    '/workspaces/123/projects?active=true&page=1&per_page=200',
    { status: 'active', client_id: null, client_name: null },
  ],
  ['client-list', 'clients', '/workspaces/123/clients?status=active', { status: 'active', notes: null }],
  ['tag-list', 'tags', '/workspaces/123/tags', {}],
  ['workspace-list', 'workspaces', '/me/workspaces', {}],
] as const;
const name = 'A long name that must not be truncated: "日本語"\n🚀';
const item = { id: 42, name, active: true, archived: false, unrelated: 'private' };
const unsafe = Number.MAX_SAFE_INTEGER + 1;
const page = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: 'Project ' + i, active: true }));

async function output(...args: string[]) {
  await run([...args, '--json']);
  expect(console.error).not.toHaveBeenCalled();
  expect(process.exitCode ?? 0).toBe(0);
  expect(console.log).toHaveBeenCalledTimes(1);
  const result = JSON.parse(vi.mocked(console.log).mock.calls[0][0]);
  expect(console.log).toHaveBeenCalledWith(JSON.stringify(result));
  return result;
}

async function failure(command: string, message: RegExp) {
  await run([command, '--json']);
  expect(console.log).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(message));
  expect(process.exitCode).toBe(1);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});

afterEach(() => {
  vi.mocked(get).mockReset();
  vi.restoreAllMocks();
});

describe.each(lists)('%s --json', (command, key, path, extra) => {
  const scope = key === 'workspaces' ? {} : { workspace_id: '123' };

  it('returns full names and only documented fields using the text-mode requests', async () => {
    vi.mocked(get).mockResolvedValue([item]);
    expect(await output(command)).toEqual({ ...scope, [key]: [{ id: '42', name, ...extra }] });
    expect(get).toHaveBeenCalledExactlyOnceWith(path);
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(key === 'workspaces' ? 0 : 1);

    vi.clearAllMocks();
    await run([command]);
    expect(get).toHaveBeenCalledExactlyOnceWith(path);
    expect(config.getWorkspaceId).toHaveBeenCalledTimes(key === 'workspaces' ? 0 : 1);
  });

  it('keeps an empty array rather than printing a message', async () => {
    vi.mocked(get).mockResolvedValueOnce([]);
    expect(await output(command)).toEqual({ ...scope, [key]: [] });
  });

  it('rejects a repeated flag before any request', () => {
    expect(() => main([command, '--json', '--json'])).toThrow('exit 1');
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('--json was given more than once.');
    expect(get).not.toHaveBeenCalled();
  });

  it('does not expose raw API errors', async () => {
    vi.mocked(get).mockRejectedValueOnce(new ApiError(401, 'private response'));
    await failure(command, /^Toggl API 401$/);
  });

  it('does not return a partial list when a later ID is unsafe', async () => {
    vi.mocked(get).mockResolvedValueOnce([item, { ...item, id: unsafe }]);
    await failure(command, /unsafe .*ID/i);
  });
});

describe('workspace scope', () => {
  it.each(['tag-list', 'client-list', 'project-list'])(
    'rejects unsafe workspace IDs before %s lookup',
    async (command) => {
      vi.mocked(config.getWorkspaceId).mockResolvedValueOnce(unsafe);
      await failure(command, /unsafe workspace ID/i);
      expect(get).not.toHaveBeenCalled();
    }
  );

  it('suppresses response excerpts during workspace resolution', async () => {
    vi.mocked(config.getWorkspaceId).mockRejectedValueOnce(new SyntaxError('private response'));
    await failure('tag-list', /^Invalid JSON from Toggl API\.$/);
  });
});

describe('project-list --json', () => {
  it('includes only active projects and handles partial and blank client data independently', async () => {
    vi.mocked(get).mockResolvedValueOnce([
      { ...item, id: 9, active: false },
      { ...item, id: 8, client_id: 77, client_name: name },
      { ...item, id: 7, client_id: 77, client_name: '   ' },
      { ...item, id: 6, client_id: null, client_name: 'Acme' },
    ]);
    expect((await output('project-list')).projects).toEqual([
      { id: '8', name, status: 'active', client_id: '77', client_name: name },
      { id: '7', name, status: 'active', client_id: '77', client_name: null },
      { id: '6', name, status: 'active', client_id: null, client_name: 'Acme' },
    ]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it.each(['-a', '--all'])('keeps same-name matches across pages in order with %s', async (flag) => {
    vi.mocked(get)
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce([{ ...page[0], id: 201, active: false }]);
    const { projects } = await output('project-list', flag);
    expect(projects).toHaveLength(201);
    expect(projects[0]).toMatchObject({ id: '1', name: page[0].name, status: 'active' });
    expect(projects[200]).toMatchObject({ id: '201', name: page[0].name, status: 'archived' });
    expect(vi.mocked(get).mock.calls).toEqual([
      ['/workspaces/123/projects?active=both&page=1&per_page=200'],
      ['/workspaces/123/projects?active=both&page=2&per_page=200'],
    ]);
  });

  it('fails without printing the first page when the second page fails', async () => {
    vi.mocked(get).mockResolvedValueOnce(page).mockRejectedValueOnce(new ApiError(402, 'private response'));
    await failure('project-list', /^Toggl API 402$/);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('rejects unsafe client IDs', async () => {
    vi.mocked(get).mockResolvedValueOnce([{ ...item, client_id: unsafe }]);
    await failure('project-list', /unsafe client ID/i);
  });
});

describe('client-list --json', () => {
  it('keeps text diagnostics when --json is a name rather than a flag', async () => {
    vi.mocked(get).mockRejectedValueOnce(new ApiError(402, 'quota exceeded'));
    await run(['client-list', '--name=--json']);
    expect(get).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients?status=active&name=--json');
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith('Toggl API 402: quota exceeded');
    expect(process.exitCode).toBe(1);
  });

  it('combines status and name filtering and preserves nonblank notes verbatim', async () => {
    const notes = '  Full notes with "quotes" and \n whitespace 🛠  ';
    vi.mocked(get).mockResolvedValueOnce([item, { ...item, id: 9, archived: true, notes }]);
    const result = await output('client-list', '--status', 'archived', '--name', 'A & B');
    expect(get).toHaveBeenCalledExactlyOnceWith('/workspaces/123/clients?status=archived&name=A+%26+B');
    expect(result.clients).toEqual([{ id: '9', name, status: 'archived', notes }]);
  });

  it('maps empty, blank and null notes to null for both statuses', async () => {
    vi.mocked(get).mockResolvedValueOnce([
      { ...item, id: 1, notes: '' },
      { ...item, id: 2, notes: ' \n ', archived: true },
      { ...item, id: 3, notes: null },
    ]);
    expect((await output('client-list', '--status', 'both')).clients).toEqual([
      { id: '1', name, status: 'active', notes: null },
      { id: '2', name, status: 'archived', notes: null },
      { id: '3', name, status: 'active', notes: null },
    ]);
  });
});
