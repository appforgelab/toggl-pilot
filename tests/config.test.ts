import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('../src/paths.js', () => ({
  getConfigFile: vi.fn(),
  getConfigDir: vi.fn(),
  getCacheDir: vi.fn(),
}));

vi.mock('../src/api.js', () => ({
  get: vi.fn(),
}));

import { getConfigFile } from '../src/paths.js';
import { setConfigVar } from '../src/config.js';

const mockedGetConfigFile = vi.mocked(getConfigFile);

let dir: string;
let file: string;

// config.ts caches the config file and the workspace ID at module level, so each
// workspace test loads a fresh copy of the module pointed at its own temp file.
async function loadFreshConfig() {
  vi.resetModules();
  const paths = await import('../src/paths.js');
  vi.mocked(paths.getConfigFile).mockReturnValue(file);
  const api = await import('../src/api.js');
  const mod = await import('../src/config.js');
  return { config: mod.config, get: vi.mocked(api.get) };
}

describe('setConfigVar', () => {
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tgp-'));
    file = join(dir, 'config.env');
    mockedGetConfigFile.mockReturnValue(file);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(console.warn).mockRestore?.();
    rmSync(dir, { recursive: true, force: true });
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
  const ENV = 'TOGGL_WORKSPACE_ID';
  let savedEnv: string | undefined;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tgp-'));
    file = join(dir, 'config.env');
    savedEnv = process.env[ENV];
    delete process.env[ENV];
  });

  afterEach(() => {
    if (savedEnv === undefined) delete process.env[ENV];
    else process.env[ENV] = savedEnv;
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects invalid workspace IDs', async () => {
    const invalid = [
      'abc',
      '',
      ' ',
      ' 12345',
      '12345 ',
      '123 45',
      '0',
      '-1',
      '-0',
      '1.5',
      '12345.0',
      '1e3',
      '1E3',
      '0x10',
      'NaN',
      'Infinity',
      '007',
      '9007199254740992',
      '9007199254740993',
      '99999999999999999999',
    ];

    for (const value of invalid) {
      process.env[ENV] = value;
      const { config, get } = await loadFreshConfig();

      await expect(config.getWorkspaceId(), `value ${JSON.stringify(value)}`).rejects.toThrow(
        'Invalid TOGGL_WORKSPACE_ID in environment'
      );
      expect(get).not.toHaveBeenCalled();
    }
  });

  it('rejects an invalid workspace ID saved in the config file', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=1.5\n');
    const { config, get } = await loadFreshConfig();

    await expect(config.getWorkspaceId()).rejects.toThrow('Invalid TOGGL_WORKSPACE_ID in config file');
    expect(get).not.toHaveBeenCalled();
  });

  it('does not echo the rejected value or other config contents', async () => {
    writeFileSync(file, 'TOGGL_API_TOKEN=secret-token-value\nTOGGL_WORKSPACE_ID=1.5\n');
    const { config } = await loadFreshConfig();

    const error = await config.getWorkspaceId().catch((e: unknown) => e as Error);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain('1.5');
    expect((error as Error).message).not.toContain('secret-token-value');
  });

  it('does not switch to the file workspace when the env override is invalid', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=111\n');
    process.env[ENV] = '222.5';
    const { config, get } = await loadFreshConfig();

    await expect(config.getWorkspaceId()).rejects.toThrow('Invalid TOGGL_WORKSPACE_ID');
    expect(get).not.toHaveBeenCalled();
  });

  it('prefers a valid environment override over the config file', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=111\n');
    process.env[ENV] = '222';
    const { config, get } = await loadFreshConfig();

    await expect(config.getWorkspaceId()).resolves.toBe(222);
    expect(get).not.toHaveBeenCalled();
  });

  it('uses a valid config file value when the env override is absent', async () => {
    writeFileSync(file, 'TOGGL_WORKSPACE_ID=333\n');
    const { config, get } = await loadFreshConfig();

    await expect(config.getWorkspaceId()).resolves.toBe(333);
    expect(get).not.toHaveBeenCalled();
  });

  it('falls back to the default workspace when no setting is present', async () => {
    const { config, get } = await loadFreshConfig();
    vi.mocked(get).mockResolvedValue({ default_workspace_id: 444 });

    await expect(config.getWorkspaceId()).resolves.toBe(444);
    expect(get).toHaveBeenCalledWith('/me');
  });

  it('caches a valid workspace ID', async () => {
    process.env[ENV] = '555';
    const { config, get } = await loadFreshConfig();

    await expect(config.getWorkspaceId()).resolves.toBe(555);
    process.env[ENV] = '666';
    await expect(config.getWorkspaceId()).resolves.toBe(555);
    expect(get).not.toHaveBeenCalled();
  });
});
