import { checkJsonId, getOutputWorkspaceId } from './json-output.js';
import { getWorkspaceProjects } from './projects.js';
import { getTimeEntriesForDays } from './time-entries.js';
import type { TimeEntry } from './types.js';
import { DASH } from './utils.js';

export async function getReportData(firstDay: Date, days: number, json: boolean) {
  const wsId = await getOutputWorkspaceId(json);
  // /me/time_entries spans workspaces. Scope reports here, not in resume's shared date query.
  const entries = await getTimeEntriesForDays(firstDay, days);
  const timeEntries = entries.filter((entry) => entry.workspace_id === wsId);
  if (json) {
    // Both JSON reports list projects in order of first chronological appearance.
    timeEntries.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    for (const entry of timeEntries) {
      checkJsonId(entry.id, 'entry');
      if (entry.project_id !== null) checkJsonId(entry.project_id, 'project');
    }
  }
  const projectMap = new Map<number, string>();
  if (timeEntries.some((entry) => entry.project_id !== null)) {
    const projects = await getWorkspaceProjects(wsId, 'both');
    for (const project of projects) projectMap.set(project.id, project.name);
  }
  return { wsId, timeEntries, projectMap };
}

export function elapsedSeconds(start: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(start)) / 1000));
}

export function entrySeconds(entry: TimeEntry, now: number): number {
  return entry.duration < 0 ? elapsedSeconds(entry.start, now) : entry.duration;
}

export function projectDays(entries: TimeEntry[], now: number): Map<number | null, number[]> {
  const byProject = new Map<number | null, number[]>();
  for (const entry of entries) {
    const day = (new Date(entry.start).getDay() + 6) % 7;
    const row = byProject.get(entry.project_id) ?? [0, 0, 0, 0, 0, 0, 0];
    row[day] += entrySeconds(entry, now);
    byProject.set(entry.project_id, row);
  }
  return byProject;
}

export function projectNames(entries: TimeEntry[], projectMap: Map<number, string>): Map<number, string> {
  const labels = new Map<number, string>();
  for (const { project_id: id, project_name: fallback } of entries) {
    if (id !== null && !labels.get(id)) labels.set(id, projectMap.get(id) || fallback || '');
  }

  return labels;
}

export function projectLabels(entries: TimeEntry[], projectMap: Map<number, string>): Map<number, string> {
  const labels = projectNames(entries, projectMap);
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
