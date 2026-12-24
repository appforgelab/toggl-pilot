import { spawnSync } from 'node:child_process';

// Formatting and re-adding whole files would include deliberately unstaged edits.
for (const check of ['format:check', 'lint', 'lint:md']) {
  console.log(`Running ${check}...`);
  const result = spawnSync(`npm run ${check}`, { shell: true, stdio: 'inherit' });
  if (result.status === 0) continue;

  if (result.error) {
    console.error(result.error.message);
  } else if (check === 'format:check' && result.status === 1) {
    console.error('Run "npm run format", review the changes, and stage only the intended edits.');
  }
  process.exitCode = result.status ?? 1;
  break;
}
