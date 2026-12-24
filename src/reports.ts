import { get } from './api.js';
import { config } from './config.js';
import { getTimeEntriesForDays } from './time-entries.js';
import type { TimeEntry } from './types.js';
import { DASH } from './utils.js';

export async function getReportData(firstDay: Date, days: number) {
  const wsId = await config.getWorkspaceId();
  // /me/time_entries spans workspaces. Scope reports here, not in resume's shared date query.
  const entries = await getTimeEntriesForDays(firstDay, days);
  const timeEntries = entries.filter((entry) => entry.workspace_id === wsId);
  const projectMap = new Map<number, string>();
  if (timeEntries.some((entry) => entry.project_id !== null)) {
    const projects = await get<{ id: number; name: string }[]>(`/workspaces/${wsId}/projects`);
    for (const project of projects) projectMap.set(project.id, project.name);
  }
  return { timeEntries, projectMap };
}

export function projectLabels(entries: TimeEntry[], projectMap: Map<number, string>): Map<number, string> {
  const labels = new Map<number, string>();
  for (const { project_id: id, project_name: fallback } of entries) {
    if (id !== null && !labels.get(id)) labels.set(id, projectMap.get(id) || fallback || '');
  }

  // Only names used in this report can clash with each other or a summary row.
  const reserved = new Set(['', DASH, 'Total', 'Daily Total']);
  const idsByName = new Map<string, number[]>();
  for (const [id, name] of labels) {
    const ids = idsByName.get(name);
    if (ids) {
      ids.push(id);
      reserved.add(name);
    } else {
      idsByName.set(name, [id]);
    }
  }

  for (const name of reserved) {
    for (const id of idsByName.get(name) ?? []) {
      const label = `${name || 'Unknown project'} (#${id})`;
      labels.set(id, label);
      // Set iteration also visits new labels, in case a real project is named "Shared (#11)".
      reserved.add(label);
    }
  }
  return labels;
}
