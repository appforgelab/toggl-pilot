import { setProjectActive } from './project-helpers.js';

export const projectRestoreUsage = 'tgp project-restore <project>';

export async function projectRestore(args: string[]) {
  const projectInput = args[0];

  if (!projectInput) {
    console.error(`Usage: ${projectRestoreUsage}`);
    process.exit(1);
  }

  return setProjectActive(projectInput, true);
}
