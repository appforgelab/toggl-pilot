import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { getVersion, version } from '../src/commands/version.js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgVersion: string = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf-8')).version;

describe('version command', () => {
  const originalEnv = process.env.npm_package_version;

  beforeEach(() => {
    delete process.env.npm_package_version;
  });

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.npm_package_version;
    else process.env.npm_package_version = originalEnv;
  });

  it('prints tgp v<version> from package.json', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    version();

    expect(logSpy).toHaveBeenCalledWith(`tgp v${pkgVersion}`);
    logSpy.mockRestore();
  });

  it('ignores npm_package_version set by a surrounding npm script', () => {
    process.env.npm_package_version = '9.9.9';
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    version();

    expect(logSpy).toHaveBeenCalledWith(`tgp v${pkgVersion}`);
    logSpy.mockRestore();
  });

  it('resolves the version from the src layout', () => {
    expect(getVersion(join(repoRoot, 'src', 'commands'))).toBe(pkgVersion);
  });

  it('resolves the version from the bundled dist layout', () => {
    expect(getVersion(join(repoRoot, 'dist'))).toBe(pkgVersion);
  });

  it('ignores a foreign package.json outside the package', () => {
    const outer = mkdtempSync(join(tmpdir(), 'tgp-version-'));
    try {
      // Layout: <outer>/package.json (foreign) next to <outer>/pkg/ holding
      // our package. From <outer>/pkg/dist, the first candidate is the foreign
      // file and must be skipped for the bundled one.
      writeFileSync(join(outer, 'package.json'), '{"name":"other","version":"9.9.9"}');
      mkdirSync(join(outer, 'pkg'));
      writeFileSync(join(outer, 'pkg', 'package.json'), '{"name":"toggl-pilot","version":"1.2.3"}');

      expect(getVersion(join(outer, 'pkg', 'dist'))).toBe('1.2.3');
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }
  });

  it('ignores a versionless package.json outside the package', () => {
    const outer = mkdtempSync(join(tmpdir(), 'tgp-version-'));
    try {
      writeFileSync(join(outer, 'package.json'), '{"name":"other"}');
      mkdirSync(join(outer, 'pkg'));
      writeFileSync(join(outer, 'pkg', 'package.json'), '{"name":"toggl-pilot","version":"1.2.3"}');

      expect(getVersion(join(outer, 'pkg', 'dist'))).toBe('1.2.3');
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }
  });

  it('falls back to unknown when no package.json is found', () => {
    expect(getVersion(join(repoRoot, 'src', 'commands', 'nope'))).toBe('unknown');
  });
});
