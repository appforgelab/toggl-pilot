import { isApiStatus } from '../api-error.js';
import { put } from '../api.js';
import { config } from '../config.js';
import { findProjectsByName, resolveProjectId } from '../projects.js';

// Unlike project commands, track and entry-edit treat even all-digit -p values as names.
export async function resolveEntryProjectIdOrExit(wsId: number, name: string): Promise<number> {
  const matches = await findProjectsByName(wsId, name);
  if (matches.length === 0) {
    console.error(`Project "${name}" not found. Use "tgp project-list" to list available projects.`);
    process.exit(1);
  }
  if (matches.length > 1) {
    console.error(`Multiple projects match "${name}":`);
    matches.forEach((p) => console.error(`  ${p.id}  ${p.name}`));
    process.exit(1);
  }
  return matches[0].id;
}

export async function setProjectActive(projectInput: string, active: boolean) {
  const wsId = await config.getWorkspaceId();
  let projectId: number;

  try {
    projectId = await resolveProjectId(wsId, projectInput);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }

  try {
    const updated = await put<{ id: number }>(`/workspaces/${wsId}/projects/${projectId}`, { active });
    console.log(`Project ${updated.id} ${active ? 'restored' : 'archived'}.`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Project ${projectInput} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
