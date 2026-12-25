import { setProjectActive } from './project-helpers.js';

export const projectArchiveUsage = 'tgp project-archive <project>';

export async function projectArchive(args: string[]) {
  const projectInput = args[0];

  if (!projectInput) {
    console.error(`Usage: ${projectArchiveUsage}`);
    process.exit(1);
  }

  return setProjectActive(projectInput, false);
}
