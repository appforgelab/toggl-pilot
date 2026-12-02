import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';
import { resolveProjectId } from '../projects.js';

export const projectArchiveUsage = 'tgp project-archive <project>';

interface Project {
  id: number;
}

export async function projectArchive(args: string[]) {
  const projectInput = args[0];

  if (args.length !== 1 || !projectInput) {
    console.error(`Usage: ${projectArchiveUsage}`);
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
    const updated = await put<Project>(`/workspaces/${wsId}/projects/${projectId}`, {
      active: false,
    });
    console.log(`Project ${updated.id} archived.`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Project ${projectInput} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
