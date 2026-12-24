import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('../src/api.js', () => ({ get: vi.fn() }));

vi.mock('../src/paths.js', () => ({
  getConfigFile: vi.fn(),
  getConfigDir: vi.fn(),
  getCacheDir: vi.fn(),
}));

import { get } from '../src/api.js';
import { getConfigFile } from '../src/paths.js';
import { setConfigVar } from '../src/config.js';

const mockedGetConfigFile = vi.mocked(getConfigFile);

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tgp-'));
  file = join(dir, 'config.env');
  mockedGetConfigFile.mockReturnValue(file);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('setConfigVar', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('creates a new config file when none exists', () => {
    const returned = setConfigVar('TOGGL_API_TOKEN', 'abc123');

    expect(returned).toBe(file);
    expect(readFileSync(file, 'utf-8')).toBe('TOGGL_API_TOKEN=abc123\n');
  });

  it('updates an existing key while preserving others', () => {
    writeFileSync(file, 'TOGGL_API_TOKEN=old\nTOGGL_WORKSPACE_ID=111\n');

    setConfigVar('TOGGL_WORKSPACE_ID', '222');

    expect(readFileSync(file, 'utf-8')).toBe('TOGGL_API_TOKEN=old\nTOGGL_WORKSPACE_ID=222\n');
  });

  it('appends a new key while preserving the token', () => {
    writeFileSync(file, 'TOGGL_API_TOKEN=abc123\n');

    setConfigVar('TOGGL_WORKSPACE_ID', '12345');

    expect(readFileSync(file, 'utf-8')).toBe('TOGGL_API_TOKEN=abc123\nTOGGL_WORKSPACE_ID=12345\n');
  });

  it('preserves the workspace id when updating the token', () => {
    writeFileSync(file, 'TOGGL_API_TOKEN=old\nTOGGL_WORKSPACE_ID=12345\n');

    setConfigVar('TOGGL_API_TOKEN', 'new');

    expect(readFileSync(file, 'utf-8')).toBe('TOGGL_API_TOKEN=new\nTOGGL_WORKSPACE_ID=12345\n');
  });
});

describe('config.getWorkspaceId', () => {
  let config: typeof import('../src/config.js').config;

  beforeEach(async () => {
    // Both the file contents and the resolved workspace are cached per CLI process.
    vi.resetModules();
    vi.stubEnv('TOGGL_WORKSPACE_ID', undefined);
    config = (await import('../src/config.js')).config;
  });

  it.each([
    'abc',
    '',
    ' ',
    ' 12',
    '12 ',
    '1 2',
    '0',
    '000',
    '-1',
    '+1',
    '1.5',
    '1.0',
    '1e3',
    '0x10',
    '9007199254740992',
    '9007199254740993',
  ])('rejects environment value %j instead of using the saved workspace', async (raw) => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=123\n');
    vi.stubEnv('TOGGL_WORKSPACE_ID', raw);

    await expect(config.getWorkspaceId()).rejects.toThrow(
      new Error(
        'Invalid TOGGL_WORKSPACE_ID in the environment. Use decimal digits only (1 to 9007199254740991).'
      )
    );
    expect(get).not.toHaveBeenCalled();
  });

  it.each(['', '   ', '" 12 "', '0', '-1', '1.5', '1e3', '9007199254740993', 'not-an-id'])(
    'rejects saved value %j without exposing config contents or querying /me',
    async (raw) => {
      writeFileSync(file, `TOGGL_API_TOKEN=test-token\nTOGGL_WORKSPACE_ID=${raw}\n`);

      await expect(config.getWorkspaceId()).rejects.toThrow(
        new Error(
          'Invalid TOGGL_WORKSPACE_ID in the config file. Use decimal digits only (1 to 9007199254740991).'
        )
      );
      expect(get).not.toHaveBeenCalled();
    }
  );

  it('prefers a valid environment override to an invalid file and caches the ID', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=bad\n');
    vi.stubEnv('TOGGL_WORKSPACE_ID', '00042');
    await expect(config.getWorkspaceId()).resolves.toBe(42);
    vi.stubEnv('TOGGL_WORKSPACE_ID', '123');
    await expect(config.getWorkspaceId()).resolves.toBe(42);
    expect(get).not.toHaveBeenCalled();
  });

  it('accepts the largest safe ID from a quoted config value', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID="9007199254740991"\n');
    await expect(config.getWorkspaceId()).resolves.toBe(Number.MAX_SAFE_INTEGER);
    expect(get).not.toHaveBeenCalled();
  });

  it('fetches and caches the default only when neither source sets a workspace', async () => {
    writeFileSync(file, 'TOGGL_API_TOKEN=test-token\n');
    vi.mocked(get).mockResolvedValueOnce({ default_workspace_id: 123 });
    await expect(config.getWorkspaceId()).resolves.toBe(123);
    await expect(config.getWorkspaceId()).resolves.toBe(123);
    expect(get).toHaveBeenCalledExactlyOnceWith('/me');
  });
});
