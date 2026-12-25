import { get } from './api.js';

interface Project {
  id: number;
  name: string;
  active: boolean;
  client_id?: number | null;
  client_name: string | null;
}

const PAGE_SIZE = 200;

export async function getWorkspaceProjects(wsId: number, active: 'true' | 'both'): Promise<Project[]> {
  const projects: Project[] = [];
  const seen = new Set<number>();
  for (let page = 1; ; page++) {
    const batch = await get<Project[]>(
      `/workspaces/${wsId}/projects?active=${active}&page=${page}&per_page=${PAGE_SIZE}`
    );
    for (const project of batch) {
      // Overlapping pages can hide a second name match. Never resolve a write from a partial list.
      if (seen.has(project.id)) {
        throw new Error('Cannot load all projects: Toggl returned a repeated project ID.');
      }
      seen.add(project.id);
      projects.push(project);
    }
    if (batch.length < PAGE_SIZE) return projects;
  }
}

export async function findProjectsByName(wsId: number, name: string): Promise<Project[]> {
  const projects = await getWorkspaceProjects(wsId, 'both');
  const target = name.toLowerCase();
  return projects.filter((project) => project.name.toLowerCase() === target);
}

export async function resolveProjectId(wsId: number, projectInput: string): Promise<number> {
  if (/^\d+$/.test(projectInput)) {
    return Number(projectInput);
  }

  const matches = await findProjectsByName(wsId, projectInput);

  if (matches.length === 0) {
    throw new Error(`Project "${projectInput}" not found.`);
  }
  if (matches.length > 1) {
    const list = matches.map((p) => `  ${p.id}  ${p.name}`).join('\n');
    throw new Error(`Multiple projects match "${projectInput}". Use the numeric project ID:\n${list}`);
  }

  return matches[0].id;
}
