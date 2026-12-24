import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { name, version } from '../package.json';
import { publish } from '../scripts/publish.js';

const command = vi.hoisted(() => vi.fn<(file: string, args: string[]) => string>());
vi.mock('node:child_process', () => ({ execFileSync: command }));
vi.mock('node:timers/promises', () => ({
  setTimeout: async (ms: number) => vi.setSystemTime(Date.now() + ms),
}));

const sha = 'a'.repeat(40);
const tag = `v${version}`;
const ref = `refs/tags/${tag}`;
const integrity = 'sha512-' + createHash('sha512').update('packed bytes').digest('base64');
const registry = vi.fn<typeof fetch>();
let dir: string;
let tarball: string;
let remote: string;
let draft: boolean;
let packedVersion: string;
let writes: string[];

function metadata(digest?: string) {
  const versions = {
    '0.1.0': { name, version: '0.1.0' },
    ...(digest ? { [version]: { name, version, dist: { integrity: digest } } } : {}),
  };
  return Response.json({ name, versions });
}

describe('publish recovery', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(0);
    dir = mkdtempSync(join(tmpdir(), 'tgp-publish-'));
    tarball = join(dir, `${name}-${version}.tgz`);
    writeFileSync(tarball, 'packed bytes');
    vi.stubEnv('GITHUB_SHA', sha);
    vi.stubEnv('GITHUB_REF', 'refs/heads/main');
    vi.stubGlobal('fetch', registry);
    registry.mockReset().mockImplementation(async () => metadata());
    remote = '';
    draft = true;
    packedVersion = version;
    writes = [];
    command.mockReset().mockImplementation((file, args) => {
      const operation = [file, args[0]].join(' ');
      if (operation === 'git rev-parse') return sha;
      if (file === 'tar') {
        expect(args).toEqual(['-xOf', tarball, 'package/package.json']);
        return JSON.stringify({ name, version: packedVersion, bin: { tgp: 'dist/index.js' } });
      }
      if (operation === 'git ls-remote') return remote;
      if (file === 'gh' && args[1] === 'view') return JSON.stringify({ tagName: tag, isDraft: draft });
      if (operation === 'git push') {
        expect(args).toEqual(['push', 'origin', `${sha}:${ref}`]);
        remote = `${sha}\t${ref}`;
      } else if (operation === 'npm publish') {
        expect(args).toContain(tarball);
        expect(args).toContain('--ignore-scripts');
      } else if (file === 'gh' && args[1] === 'edit') {
        expect(args).toContain(tag);
        expect(args).toContain('--draft=false');
        draft = false;
      } else {
        throw new Error(`Unexpected command: ${file} ${args.join(' ')}`);
      }
      writes.push(file);
      return '';
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('tags, publishes the checked tarball, and verifies npm before publishing the draft', async () => {
    registry.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(metadata(integrity));
    await publish(tarball);
    expect(Date.now()).toBe(0);
    expect(writes).toEqual(['git', 'npm', 'gh']);
  });

  it('keeps checking a late listing for up to two minutes without repeating publication', async () => {
    const reads: number[] = [];
    registry.mockResolvedValueOnce(metadata()).mockImplementation(async () => {
      reads.push(Date.now());
      return metadata(Date.now() >= 110_000 ? integrity : undefined);
    });
    await publish(tarball);
    expect(reads).toEqual([0, 2000, 7000, 17_000, 32_000, 62_000, 92_000, 115_000]);
    expect(writes).toEqual(['git', 'npm', 'gh']);
  });

  it('retries network errors, timeouts and 5xx responses only after upload', async () => {
    registry
      .mockResolvedValueOnce(metadata())
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(metadata(integrity));
    await publish(tarball);
    expect(Date.now()).toBe(17_000);
    expect(writes).toEqual(['git', 'npm', 'gh']);
  });

  it.each([401, 403, 404])('stops immediately on HTTP %i during verification', async (status) => {
    registry.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(new Response(null, { status }));
    await expect(publish(tarball)).rejects.toThrow(String(status));
    expect(registry).toHaveBeenCalledTimes(2);
    expect(writes).toEqual(['git', 'npm']);
  });

  it('counts time spent on registry requests against the verification deadline', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    registry.mockResolvedValueOnce(metadata()).mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 5000);
      return metadata();
    });
    await expect(publish(tarball)).rejects.toThrow(/verify npm/i);
    expect(Date.now()).toBe(120_000);
    expect(timeout).toHaveBeenLastCalledWith(5000);
    expect(registry.mock.lastCall?.[1]?.signal).toBe(timeout.mock.results.at(-1)?.value);
    expect(writes).toEqual(['git', 'npm']);
  });

  it('resumes after tagging, including a matching annotated tag', async () => {
    remote = `${'b'.repeat(40)}\t${ref}\n${sha}\t${ref}^{}`;
    registry.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(metadata(integrity));
    await publish(tarball);
    expect(writes).toEqual(['npm', 'gh']);
  });

  it('finishes only the draft after npm succeeds, then becomes a no-op', async () => {
    remote = `${sha}\t${ref}`;
    registry.mockImplementation(async () => metadata(integrity));
    await publish(tarball);
    await publish(tarball);
    expect(writes).toEqual(['gh']);
  });

  it('rejects a different packed version before tagging', async () => {
    packedVersion = '9.9.9';
    await expect(publish(tarball)).rejects.toThrow(/package/i);
    expect(writes).toEqual([]);
  });

  it('requires the checked-out commit to match the workflow SHA', async () => {
    vi.stubEnv('GITHUB_SHA', 'b'.repeat(40));
    await expect(publish(tarball)).rejects.toThrow(/commit/i);
    expect(writes).toEqual([]);
  });

  it('does not tag when the GitHub release lookup fails', async () => {
    const run = command.getMockImplementation()!;
    command.mockImplementation((file, args) => {
      if (file === 'gh') throw new Error('release not found');
      return run(file, args);
    });
    await expect(publish(tarball)).rejects.toThrow('release not found');
    expect(writes).toEqual([]);
  });

  it('does not move a conflicting tag', async () => {
    remote = `${'b'.repeat(40)}\t${ref}`;
    await expect(publish(tarball)).rejects.toThrow(/tag/i);
    expect(writes).toEqual([]);
  });

  it('rejects mismatched npm contents', async () => {
    remote = `${sha}\t${ref}`;
    registry.mockResolvedValueOnce(metadata('sha512-other'));
    await expect(publish(tarball)).rejects.toThrow(/integrity/i);
    expect(writes).toEqual([]);
  });

  it('does not publish the draft when npm omits integrity', async () => {
    remote = `${sha}\t${ref}`;
    registry.mockResolvedValueOnce(Response.json({ name, versions: { [version]: { name, version } } }));
    await expect(publish(tarball)).rejects.toThrow(/integrity/i);
    expect(writes).toEqual([]);
  });

  it('does not recreate a missing tag for an existing npm version', async () => {
    registry.mockResolvedValueOnce(metadata(integrity));
    await expect(publish(tarball)).rejects.toThrow(/tag/i);
    expect(writes).toEqual([]);
  });

  it('does not backfill npm for a public GitHub release', async () => {
    remote = `${sha}\t${ref}`;
    draft = false;
    await expect(publish(tarball)).rejects.toThrow(/release/i);
    expect(writes).toEqual([]);
  });

  it.each([404, 403, 500])('never treats a registry %i as an absent version', async (status) => {
    registry.mockResolvedValueOnce(new Response(null, { status }));
    await expect(publish(tarball)).rejects.toThrow(String(status));
    expect(registry).toHaveBeenCalledTimes(1);
    expect(writes).toEqual([]);
  });

  it('rejects incomplete registry metadata', async () => {
    registry.mockResolvedValueOnce(Response.json({ name }));
    await expect(publish(tarball)).rejects.toThrow(/registry/i);
    expect(writes).toEqual([]);
  });

  it('stops immediately on an integrity mismatch after upload', async () => {
    registry.mockResolvedValueOnce(metadata()).mockResolvedValueOnce(metadata('sha512-other'));
    await expect(publish(tarball)).rejects.toThrow(/integrity/i);
    expect(registry).toHaveBeenCalledTimes(2);
    expect(writes).toEqual(['git', 'npm']);
  });
});
