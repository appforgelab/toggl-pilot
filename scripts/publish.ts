import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const { name, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const tag = `v${version}`;
const ref = `refs/tags/${tag}`;
const registry = 'https://registry.npmjs.org';

function run(file: string, ...args: string[]): string {
  return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

function hasTag(sha: string): boolean {
  // Query origin, not the checkout's potentially stale tags. Peel annotated tags.
  const output = run('git', 'ls-remote', '--tags', 'origin', ref, `${ref}^{}`);
  if (!output) return false;
  const refs = new Map(
    output.split('\n').map((line) => {
      const [hash, key] = line.split('\t');
      return [key, hash] as const;
    })
  );
  const target = refs.get(`${ref}^{}`) ?? refs.get(ref);
  if (!refs.has(ref) || target !== sha) {
    throw new Error(`Remote tag ${tag} does not resolve to ${sha}. Refusing to move it.`);
  }
  return true;
}

class RegistryHttpError extends Error {
  constructor(readonly status: number) {
    super(`npm registry lookup failed: HTTP ${status}`);
  }
}

async function hasPackage(integrity: string, signal?: AbortSignal): Promise<boolean> {
  // This package already exists. Only a successful version listing can establish absence.
  const response = await fetch(`${registry}/${name}`, { cache: 'no-store', redirect: 'error', signal });
  if (!response.ok) throw new RegistryHttpError(response.status);
  const data = await response.json();
  const versions = data?.versions;
  if (
    data?.name !== name ||
    !versions ||
    typeof versions !== 'object' ||
    Array.isArray(versions) ||
    !Object.keys(versions).length
  ) {
    throw new Error(`Invalid npm registry metadata for ${name}`);
  }
  if (!Object.hasOwn(versions, version)) return false;
  const entry = versions[version];
  if (entry?.name !== name || entry.version !== version || entry.dist?.integrity !== integrity) {
    throw new Error(`Cannot verify npm identity and integrity for ${name}@${version}. Refusing to continue.`);
  }
  return true;
}

async function verifyUpload(integrity: string) {
  // Registry metadata can lag an upload. Retry only the read, never the write.
  const deadline = Date.now() + 120_000;
  const backoff = [2000, 5000, 10_000, 15_000];
  for (let attempt = 0; ; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const signal = AbortSignal.timeout(Math.min(10_000, remaining));
      if (await hasPackage(integrity, signal)) return;
    } catch (error) {
      const transient =
        error instanceof TypeError ||
        (error instanceof DOMException && error.name === 'TimeoutError') ||
        (error instanceof RegistryHttpError && error.status >= 500);
      if (!transient) throw error;
      console.warn(`Temporary npm verification error: ${error.message}`);
    }

    // Shorten the final delay to leave five seconds for the last lookup.
    const wait = Math.min(backoff[attempt] ?? 30_000, deadline - Date.now() - 5000);
    if (wait <= 0) break;
    await delay(wait);
  }
  throw new Error(
    `Could not verify npm upload of ${name}@${version}. Re-run this workflow once it is visible.`
  );
}

export async function publish(tarball: string) {
  const sha = process.env.GITHUB_SHA;
  if (process.env.GITHUB_REF !== 'refs/heads/main' || !sha || run('git', 'rev-parse', 'HEAD') !== sha) {
    throw new Error('Publish requires the original workflow commit on main.');
  }
  const packed = JSON.parse(run('tar', '-xOf', tarball, 'package/package.json'));
  if (
    name !== 'toggl-pilot' ||
    !/^\d+\.\d+\.\d+$/.test(version) ||
    packed.name !== name ||
    packed.version !== version ||
    packed.bin?.tgp !== 'dist/index.js'
  ) {
    throw new Error(`Expected the ${name}@${version} package with the tgp binary.`);
  }
  const integrity = 'sha512-' + createHash('sha512').update(readFileSync(tarball)).digest('base64');
  const release = JSON.parse(run('gh', 'release', 'view', tag, '--json', 'tagName,isDraft'));
  if (release.tagName !== tag || typeof release.isDraft !== 'boolean') {
    throw new Error(`Cannot verify GitHub release ${tag}.`);
  }

  const tagged = hasTag(sha);
  const published = await hasPackage(integrity);
  if (published && !tagged) throw new Error(`npm already has ${version} but the tag is missing.`);
  if (!release.isDraft) {
    if (!published) throw new Error(`GitHub release ${tag} is public but npm is missing ${version}.`);
    console.log(`${tag} is already published and verified.`);
    return;
  }

  if (!tagged) run('git', 'push', 'origin', `${sha}:${ref}`);
  if (!published) {
    run('npm', 'publish', tarball, '--ignore-scripts', '--access', 'public', '--registry', registry);
    await verifyUpload(integrity);
  }
  if (!hasTag(sha)) throw new Error(`Remote tag ${tag} disappeared before release.`);
  run('gh', 'release', 'edit', tag, '--draft=false');
  console.log(`Published ${tag}.`);
}

if (import.meta.main) await publish(process.argv[2]);
