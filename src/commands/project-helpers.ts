import { isApiStatus } from '../api-error.js';
import { put } from '../api.js';
import { config } from '../config.js';
import { findProjectsByName, resolveProjectId } from '../projects.js';

// Unlike project commands, track and entry-edit treat even all-digit -p values as names.
export function parseEntryProject(values: Map<string, string>): string | number | null {
  const name = values.get('--project');
  const rawId = values.get('--project-id');
  if (rawId === undefined) return name ?? null;
  if (name !== undefined) {
    throw new Error('Cannot use both --project and --project-id.');
  }

  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1) {
    throw new Error(
      `Invalid project ID: ${rawId}. Use decimal digits only (1 to ${Number.MAX_SAFE_INTEGER}).`
    );
  }
  return id;
}

export async function resolveEntryProjectIdOrExit(wsId: number, project: string | number): Promise<number> {
  if (typeof project === 'number') return project;

  const matches = await findProjectsByName(wsId, project);
  if (matches.length === 0) {
    console.error(`Project "${project}" not found. Use "tgp project-list" to list available projects.`);
    process.exit(1);
  }
  // Never send or suggest an ID that may have been rounded by JSON parsing.
  if (matches.some(({ id }) => !Number.isSafeInteger(id) || id < 1)) {
    throw new Error(`Cannot safely resolve the project ID for "${project}".`);
  }
  if (matches.length > 1) {
    console.error(`Multiple projects match "${project}". Use --project-id <id>:`);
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
