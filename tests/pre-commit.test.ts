import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
// A parent Git process can point even a different working directory at its index.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
const partial = 'partially staged.ts';
const unrelated = 'unrelated.ts';
let cwd: string;

function git(...args: string[]) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' });
}

function snapshot() {
  return {
    index: git('write-tree'),
    partial: readFileSync(join(cwd, partial), 'utf8'),
    unrelated: readFileSync(join(cwd, unrelated), 'utf8'),
  };
}

describe('pre-commit hook', () => {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'tgp-hook-'));
    git('init', '--quiet');
    mkdirSync(join(cwd, 'scripts'));
    for (const file of [
      'scripts/pre-commit',
      'scripts/pre-commit.ts',
      'package.json',
      '.prettierrc',
      'eslint.config.js',
      '.markdownlint.jsonc',
      '.markdownlintignore',
    ]) {
      copyFileSync(join(root, file), join(cwd, file));
    }
    symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction');
    writeFileSync(join(cwd, 'README.md'), '# Fixture\n');
    const staged = 'export const staged = 1;\n';
    writeFileSync(join(cwd, partial), staged);
    git('add', '--', partial);
    writeFileSync(join(cwd, partial), staged + 'export const unstaged = 2;\n');
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });

  it.each([
    { name: 'passes', content: 'export const unrelated = 3;\n', status: 0 },
    { name: 'fails formatting', content: 'export const unrelated=3\n', status: 1 },
  ])('preserves the index and working files when it $name', { timeout: 20000 }, ({ content, status }) => {
    writeFileSync(join(cwd, unrelated), content);
    const before = snapshot();
    const result = spawnSync('git', ['-c', 'core.hooksPath=scripts', 'hook', 'run', 'pre-commit'], {
      cwd,
      env,
      encoding: 'utf8',
    });

    expect(snapshot()).toEqual(before);
    expect(result.status, result.stderr).toBe(status);
    if (status !== 0) expect(result.stderr).toContain('Run "npm run format"');
  });
});
