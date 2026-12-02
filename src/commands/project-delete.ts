import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { del } from '../api.js';
import { resolveProjectId } from '../projects.js';

export const projectDeleteUsage = 'tgp project-delete <project>';

export async function projectDelete(args: string[]) {
  const projectInput = args[0];

  if (args.length !== 1 || !projectInput) {
    console.error(`Usage: ${projectDeleteUsage}`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();
  let projectId: number;

  try {
    projectId = await resolveProjectId(wsId, projectInput);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }

  try {
    await del(`/workspaces/${wsId}/projects/${projectId}`);
    console.log(`Project ${projectId} deleted.`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Project ${projectInput} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
