import { isApiStatus } from '../api-error.js';
import { del, get } from '../api.js';
import { parseEntryId } from '../time-entries.js';
import { parseOrExit } from '../utils.js';

export const entryDeleteUsage = 'tgp entry-delete <entry_id>';

interface TimeEntry {
  id: number;
  description: string;
  start: string;
  stop: string | null;
  project_name: string | null;
  workspace_id: number;
}

export async function entryDelete(args: string[]) {
  if (args.length !== 1) {
    console.error(`Usage: ${entryDeleteUsage}`);
    process.exit(1);
  }
  const id = parseOrExit(() => parseEntryId(args[0]));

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

  const start = new Date(entry.start).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const stop = entry.stop
    ? new Date(entry.stop).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '...';
  const desc = entry.description || '(no description)';
  const project = entry.project_name ? ` [${entry.project_name}]` : '';

  try {
    await del(`/workspaces/${entry.workspace_id}/time_entries/${id}`);
  } catch (e) {
    if (isApiStatus(e, 400, 404)) {
      console.error(`Entry ${id} not found or already deleted.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
  console.log(`Deleted: ${desc} (${start}-${stop})${project}`);
}
