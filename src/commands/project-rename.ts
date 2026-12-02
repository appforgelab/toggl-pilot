import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';
import { resolveProjectId } from '../projects.js';

export const projectRenameUsage = 'tgp project-rename <project> "New Name"';

interface Project {
  id: number;
  name: string;
}

export async function projectRename(args: string[]) {
  const projectInput = args[0];
  const newName = args[1];

  if (args.length !== 2 || !projectInput || !newName) {
    console.error(`Usage: ${projectRenameUsage}`);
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
      name: newName,
    });
    console.log(`Project ${updated.id} renamed to "${updated.name}"`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Project ${projectInput} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
