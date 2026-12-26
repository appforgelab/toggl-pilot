import { jsonId } from './json-output.js';
import { entrySeconds, type getReportData, projectDays, projectNames } from './reports.js';
import type { TimeEntry } from './types.js';
import { formatDate } from './utils.js';

type Report = Awaited<ReturnType<typeof getReportData>>;

function localTimestamp(iso: string): string {
  const date = new Date(iso);
  const offset = -date.getTimezoneOffset();
  const minutes = Math.abs(offset);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  // Preserve fractional seconds and use this instant's offset, not today's.
  const local = new Date(date.getTime() + offset * 60_000).toISOString().replace(/(\.000)?Z$/, '');
  return `${local}${offset < 0 ? '-' : '+'}${hh}:${mm}`;
}

function metadata(workspaceId: string | null) {
  return {
    workspace_id: workspaceId,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

function project(id: number | null, names: Map<number, string>) {
  return {
    project_id: id === null ? null : String(id),
    project_name: id === null ? null : names.get(id) || null,
  };
}

function entryJson(
  entry: TimeEntry,
  seconds: number,
  running: boolean,
  projectFields: ReturnType<typeof project>
) {
  return {
    id: jsonId(entry.id, 'entry'),
    description: entry.description ?? '',
    ...projectFields,
    tags: entry.tags ?? [],
    start: localTimestamp(entry.start),
    stop: running || !entry.stop ? null : localTimestamp(entry.stop),
    duration_seconds: seconds,
    running,
  };
}

export function currentJson(entry: TimeEntry | null, seconds: number, projectName: string | null) {
  if (!entry) return { ...metadata(null), entry: null };
  return {
    ...metadata(jsonId(entry.workspace_id, 'workspace')),
    entry: entryJson(entry, seconds, true, {
      project_id: entry.project_id == null ? null : jsonId(entry.project_id, 'project'),
      project_name: projectName,
    }),
  };
}

export function dayJson(report: Report, date: string, now: number) {
  const names = projectNames(report.timeEntries, report.projectMap);
  const totals = new Map<number | null, number>();
  let total = 0;
  const entries = report.timeEntries.map((entry) => {
    const seconds = entrySeconds(entry, now);
    totals.set(entry.project_id, (totals.get(entry.project_id) ?? 0) + seconds);
    total += seconds;
    return entryJson(entry, seconds, entry.duration < 0, project(entry.project_id, names));
  });
  const projects = Array.from(totals, ([id, seconds]) => ({
    ...project(id, names),
    duration_seconds: seconds,
  }));
  return { ...metadata(String(report.wsId)), date, entries, projects, total_seconds: total };
}

export function weekJson(
  report: Report,
  bounds: { monday: Date; sunday: Date; weekNumber: number; year: number }
) {
  const dates = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(bounds.monday);
    day.setDate(day.getDate() + i);
    return formatDate(day);
  });
  const names = projectNames(report.timeEntries, report.projectMap);
  const daily = Object.fromEntries(dates.map((date) => [date, 0]));
  let total = 0;
  const projects = Array.from(projectDays(report.timeEntries, Date.now()), ([id, row]) => {
    const seconds = row.reduce((sum, value) => sum + value, 0);
    total += seconds;
    const breakdown: Record<string, number> = {};
    dates.forEach((date, i) => {
      breakdown[date] = row[i];
      daily[date] += row[i];
    });
    return { ...project(id, names), duration_seconds: seconds, daily_seconds: breakdown };
  });
  return {
    ...metadata(String(report.wsId)),
    week: bounds.weekNumber,
    year: bounds.year,
    start_date: dates[0],
    end_date: dates[6],
    projects,
    daily_seconds: daily,
    total_seconds: total,
  };
}
