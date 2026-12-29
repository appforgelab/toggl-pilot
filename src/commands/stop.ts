import { get, put } from '../api.js';
import type { TimeEntry } from '../types.js';
import { formatDuration } from '../utils.js';

export async function stop() {
  const current = await get<TimeEntry | null>('/me/time_entries/current');

  if (!current) {
    console.error('No running timer.');
    return;
  }

  const stopTime = new Date();
  const elapsedMs = stopTime.getTime() - new Date(current.start).getTime();
  if (elapsedMs < 0) {
    console.error('Cannot stop timer: its start time is in the future.');
    console.error("Check your system clock or correct the entry's start time.");
    process.exitCode = 1;
    return;
  }

  const wsId = current.workspace_id;
  const stopped = await put<TimeEntry>(`/workspaces/${wsId}/time_entries/${current.id}`, {
    ...current,
    stop: stopTime.toISOString(),
    duration: Math.floor(elapsedMs / 1000),
  });

  const projectLabel = stopped.project_name ? ` [${stopped.project_name}]` : '';
  const dur = formatDuration(stopped.duration);
  console.log(`Stopped: ${stopped.description || '(no description)'}${projectLabel} (${dur})`);
}
