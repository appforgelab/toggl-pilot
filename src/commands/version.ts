import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Read our version from package.json next to the module. `npm_package_version`
 * is deliberately ignored: npm sets it for whatever package's script is
 * running, so `tgp version` inside another project's npm script would report
 * that project's version.
 */
export function getVersion(fromDir: string = __dirname): string {
  const candidates = [join(fromDir, '..', '..', 'package.json'), join(fromDir, '..', 'package.json')];
  for (const p of candidates) {
    try {
      // Only trust our own package.json: from dist/ the first candidate sits
      // outside the package and may belong to another project.
      const pkg = JSON.parse(readFileSync(p, 'utf-8'));
      if (pkg.name === 'toggl-pilot' && typeof pkg.version === 'string') return pkg.version;
    } catch {
      continue;
    }
  }
  return 'unknown';
}

export function version() {
  console.log(`tgp v${getVersion()}`);
}
