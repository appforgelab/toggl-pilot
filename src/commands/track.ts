import { config } from '../config.js';
import { post } from '../api.js';
import type { CommandOption, TimeEntry } from '../types.js';
import {
  parseDuration,
  buildStartTime,
  parseOrExit,
  localYesterdayDate,
  parseCalendarDate,
  formatDate,
  parseCommandLine,
} from '../utils.js';
import { parseEntryProject, resolveEntryProjectIdOrExit } from './project-helpers.js';

export const trackUsage =
  'tgp track "Description" [-p <name>|--project-id <id>] [-t tag1,tag2] [--at [H]H:MM] [--dur 1h30m] [-d YYYY-MM-DD|yesterday]';

export const trackOptions: CommandOption[] = [
  {
    short: '-p',
    long: '--project',
    value: '<name>',
    description: 'Project name (case-insensitive; 123 is a name)',
    text: true,
  },
  { long: '--project-id', value: '<id>', description: 'Positive project ID instead of -p (no name lookup)' },
  { short: '-t', long: '--tags', value: '<tags>', description: 'Comma-separated tag names', text: true },
  { long: '--at', value: '<time>', description: 'Start time as [H]H:MM (requires --dur)' },
  { long: '--dur', value: '<duration>', description: 'Duration, e.g. 30m, 1h, 1h30m (requires --at)' },
  {
    short: '-d',
    long: '--date',
    value: '<date>',
    description: 'YYYY-MM-DD or "yesterday" (requires --at and --dur)',
  },
];

const USAGE = `Usage: ${trackUsage}`;

export function parseArgs(args: string[]): {
  description: string;
  project: string | number | null;
  tags: string[];
  at: string | null;
  dur: string | null;
  date: string | null;
} {
  const { positionals, values } = parseCommandLine(args, trackOptions);
  const [description] = positionals;
  if (positionals.length !== 1 || !description) {
    throw new Error(USAGE);
  }

  const tags = values.get('--tags');
  return {
    description,
    project: parseEntryProject(values),
    tags: tags === undefined ? [] : tags.split(',').map((t) => t.trim()),
    at: values.get('--at') ?? null,
    dur: values.get('--dur') ?? null,
    date: values.get('--date') ?? null,
  };
}

export async function track(args: string[]) {
  const { description, project, tags, at, dur, date: rawDate } = parseOrExit(() => parseArgs(args));

  // All local checks run before any request so invalid input never spends API quota.
  const isTimed = at !== null && dur !== null;
  if ((at !== null) !== (dur !== null)) {
    console.error('Both --at and --dur must be provided together, or neither for a running timer.');
    process.exit(1);
  }

  if (rawDate !== null && !isTimed) {
    console.error('--date requires both --at and --dur (cannot start a running timer in the past).');
    process.exit(1);
  }

  const resolvedDate = rawDate === 'yesterday' ? formatDate(localYesterdayDate()) : rawDate;

  if (resolvedDate !== null && !parseCalendarDate(resolvedDate)) {
    console.error(`Invalid date: ${rawDate}. Use YYYY-MM-DD or "yesterday".`);
    process.exit(1);
  }

  // A running timer's start is captured after the project lookup, so slow lookups don't skew it.
  const timedStart = at ? buildStartTime(at, resolvedDate ?? undefined) : null;
  const duration = dur ? parseDuration(dur) : -1;

  const wsId = await config.getWorkspaceId();
  const projectId = project !== null ? await resolveEntryProjectIdOrExit(wsId, project) : null;
  const startTime = timedStart ?? new Date().toISOString();

  const entry = await post<TimeEntry>(`/workspaces/${wsId}/time_entries`, {
    description,
    project_id: projectId,
    tags: tags.length > 0 ? tags : undefined,
    start: startTime,
    duration,
    workspace_id: wsId,
    created_with: 'toggl-pilot',
  });

  const projectLabel = entry.project_name ? ` [${entry.project_name}]` : '';
  const tagLabel = entry.tags?.length ? ` {${entry.tags.join(', ')}}` : '';
  const action = isTimed ? 'Logged' : 'Started';
  console.log(`${action}: ${description}${projectLabel}${tagLabel} (id: ${entry.id})`);
}
