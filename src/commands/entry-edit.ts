import { isApiStatus } from '../api-error.js';
import { get, put } from '../api.js';
import { parseEntryId } from '../time-entries.js';
import {
  parseDuration,
  parseOrExit,
  parseStartTime,
  nothingToEditError,
  parseCommandLine,
} from '../utils.js';
import type { CommandOption } from '../types.js';

export const entryEditUsage =
  'tgp entry-edit <entry_id> [-d "New desc"] [-p "Project"] [-t tag1,tag2] [--dur 1h30m] [--start [H]H:MM]';

export const entryEditOptions: CommandOption[] = [
  { short: '-d', long: '--description', value: '<text>', description: 'New description', text: true },
  {
    short: '-p',
    long: '--project',
    value: '<name>',
    description: 'New project name (case-insensitive)',
    text: true,
  },
  {
    short: '-t',
    long: '--tags',
    value: '<tags>',
    description: 'Replace tags (comma-separated; "" clears)',
    allowEmpty: true,
    text: true,
  },
  { long: '--dur', value: '<duration>', description: 'New duration, e.g. 1h30m (stopped entries only)' },
  {
    long: '--start',
    value: '<time>',
    description: 'New start: [H]H:MM today, or ISO 8601 with timezone',
  },
];

interface TimeEntry {
  id: number;
  description: string;
  start: string;
  stop: string | null;
  duration: number;
  project_id: number | null;
  project_name: string | null;
  tags: string[] | null;
  workspace_id: number;
  billable: boolean;
}

interface Project {
  id: number;
  name: string;
}

interface TimeEntryUpdate {
  description: string;
  project_id: number | null;
  start: string;
  stop: string | null;
  duration: number;
  workspace_id: number;
  billable: boolean;
  tags?: string[];
}

const USAGE = `Usage: ${entryEditUsage}`;

function normalizeTags(tags: string[] | null): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const rawTag of tags ?? []) {
    const tag = rawTag.trim();
    const key = tag.toLowerCase();

    if (!tag || seen.has(key)) continue;
    seen.add(key);
    normalized.push(tag);
  }

  return normalized;
}

function tagKey(tag: string): string {
  return tag.toLowerCase();
}

function diffTags(source: string[], target: string[]): string[] {
  const targetKeys = new Set(target.map(tagKey));
  return source.filter((tag) => !targetKeys.has(tagKey(tag)));
}

function buildUpdateBody(
  entry: TimeEntry,
  description: string,
  projectId: number | null,
  start: string,
  duration: number,
  stop: string | null,
  tags?: string[]
): TimeEntryUpdate {
  return {
    description,
    project_id: projectId,
    start,
    stop,
    duration,
    workspace_id: entry.workspace_id,
    billable: entry.billable,
    ...(tags !== undefined ? { tags } : {}),
  };
}

export function parseArgs(args: string[]): {
  id: string;
  description: string | null;
  project: string | null;
  tags: string[] | null;
  dur: string | null;
  start: string | null;
} {
  const { positionals, values } = parseCommandLine(args, entryEditOptions);
  if (positionals.length !== 1) {
    throw new Error(USAGE);
  }
  const id = parseEntryId(positionals[0]);

  const description = values.get('--description') ?? null;
  const project = values.get('--project') ?? null;
  const rawTags = values.get('--tags');
  const tags = rawTags === undefined ? null : normalizeTags(rawTags.split(','));
  const dur = values.get('--dur') ?? null;
  const start = values.get('--start') ?? null;

  if (!description && !project && !tags && !dur && !start) {
    throw nothingToEditError(entryEditOptions);
  }

  return { id, description, project, tags, dur, start };
}

export async function entryEdit(args: string[]) {
  const {
    id,
    description,
    project: projectName,
    tags: newTags,
    dur,
    start: startInput,
  } = parseOrExit(() => parseArgs(args));

  // Parse local values before any request so malformed input never spends API quota.
  const parsedStart = startInput ? parseStartTime(startInput) : null;
  const parsedDuration = dur ? parseDuration(dur) : null;

  let entry: TimeEntry;
  try {
    entry = await get<TimeEntry>(`/me/time_entries/${id}`);
  } catch (e) {
    if (isApiStatus(e, 400, 404)) {
      console.error(`Entry ${id} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }

  const wsId = entry.workspace_id;

  let projectId = entry.project_id;
  if (projectName) {
    const projects = await get<Project[]>(`/workspaces/${wsId}/projects`);
    const matches = projects.filter((p) => p.name.toLowerCase() === projectName.toLowerCase());
    if (matches.length === 0) {
      console.error(`Project "${projectName}" not found. Use "tgp project-list" to list available projects.`);
      process.exit(1);
    }
    if (matches.length > 1) {
      console.error(`Multiple projects match "${projectName}":`);
      matches.forEach((p) => console.error(`  ${p.id}  ${p.name}`));
      process.exit(1);
    }
    projectId = matches[0].id;
  }

  let newDuration = entry.duration;
  let newStop = entry.stop;
  let newStartISO = entry.start;

  if (parsedStart) {
    newStartISO = parsedStart.toISOString();
  }

  if (parsedDuration !== null) {
    if (!entry.stop) {
      console.error('Cannot change duration of a running timer. Stop it first with: tgp stop');
      process.exit(1);
    }
    newDuration = parsedDuration;
    // stop = start + dur; uses the (possibly amended) start.
    newStop = new Date(new Date(newStartISO).getTime() + newDuration * 1000).toISOString();
  } else if (parsedStart) {
    if (!entry.stop) {
      // Running entry: keep it running via Toggl's negative-duration convention.
      newDuration = -Math.floor(new Date(newStartISO).getTime() / 1000);
      newStop = null;
    } else {
      // Stopped entry: keep stop fixed, recompute duration from the new start.
      const stopEpoch = new Date(entry.stop).getTime();
      const startEpoch = new Date(newStartISO).getTime();
      if (startEpoch >= stopEpoch) {
        console.error('Start time must be before the stop time.');
        process.exit(1);
      }
      newDuration = Math.floor((stopEpoch - startEpoch) / 1000);
    }
  }

  const nextDescription = description ?? entry.description;
  const hasEntryChanges = description !== null || projectName !== null || dur !== null || startInput !== null;
  const hasTagChanges =
    newTags !== null &&
    (diffTags(normalizeTags(entry.tags), newTags).length > 0 ||
      diffTags(newTags, normalizeTags(entry.tags)).length > 0);

  let updated = entry;

  if (hasEntryChanges || hasTagChanges) {
    updated = await put<TimeEntry>(
      `/workspaces/${wsId}/time_entries/${id}`,
      buildUpdateBody(
        entry,
        nextDescription,
        projectId,
        newStartISO,
        newDuration,
        newStop,
        newTags !== null ? newTags : undefined
      )
    );
  }

  if (!hasEntryChanges && !hasTagChanges) {
    console.log('No changes.');
    return;
  }

  const projectLabel = updated.project_name ? ` [${updated.project_name}]` : '';
  const tagLabel = updated.tags?.length ? ` {${updated.tags.join(', ')}}` : '';
  console.log(`Updated: ${updated.description}${projectLabel}${tagLabel} (id: ${id})`);
}
