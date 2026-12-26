import { get } from '../api.js';
import { currentJson } from '../report-json.js';
import { elapsedSeconds } from '../reports.js';
import type { CommandOption, TimeEntry } from '../types.js';
import { DASH, formatDate, formatDuration, formatTime, parseOptions, parseOrExit } from '../utils.js';

export const currentUsage = 'tgp current [--json]';

export const currentOptions: CommandOption[] = [
  { long: '--json', description: 'Print the current timer as JSON' },
];

export function parseArgs(args: string[]) {
  const { flags } = parseOptions(args, currentOptions, `Usage: ${currentUsage}`);
  return { json: flags.has('--json') };
}

export async function current(args: string[] = []) {
  const { json } = parseOrExit(() => parseArgs(args));
  const entry = await get<TimeEntry | null>('/me/time_entries/current');
  const now = Date.now();
  const seconds = entry ? elapsedSeconds(entry.start, now) : 0;
  const projectName = entry?.project_id != null && entry.project_name?.trim() ? entry.project_name : null;

  if (json) {
    console.log(JSON.stringify(currentJson(entry, seconds, projectName)));
    return;
  }
  if (!entry) {
    console.log('No running timer.');
    return;
  }

  const project = entry.project_id == null ? DASH : (projectName ?? `Unknown project (#${entry.project_id})`);
  const day = formatDate(new Date(entry.start));
  const prefix = day === formatDate(new Date(now)) ? '' : `${day} `;
  console.log(`Running:   ${entry.description || '(no description)'}`);
  console.log(`Project:   ${project}`);
  console.log(`Tags:      ${entry.tags?.join(', ') || DASH}`);
  console.log(`Started:   ${prefix}${formatTime(entry.start)}`);
  console.log(`Elapsed:   ${formatDuration(seconds)}`);
  console.log(`ID:        ${entry.id}`);
}
