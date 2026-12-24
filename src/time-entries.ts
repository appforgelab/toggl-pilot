import { get } from './api.js';
import type { TimeEntry } from './types.js';

/** Keep the original digits: a numeric ID in a JSON response can lose precision. */
export function parseEntryId(id: string): string {
  if (!/^0*[1-9]\d*$/.test(id)) {
    throw new Error('Invalid entry ID. Expected a positive integer.');
  }
  return id;
}

function timeEntryBounds(firstDay: Date, days: number): { start: Date; end: Date } {
  const year = firstDay.getFullYear();
  const month = firstDay.getMonth();
  const day = firstDay.getDate();
  // Local midnights can be 23 or 25 hours apart. Send explicit instants, not bare dates.
  const start = new Date(year, month, day);
  const end = new Date(year, month, day + days);
  return { start, end };
}

export function isValidTimeEntryWindow(firstDay: Date, days: number): boolean {
  const { start, end } = timeEntryBounds(firstDay, days);
  // Either midnight can overflow, and the Date constructor maps years 0–99 to 1900–1999.
  return start.getFullYear() === firstDay.getFullYear() && end > start;
}

/** Fetch entries starting in consecutive local calendar days, including the first day. */
export async function getTimeEntriesForDays(firstDay: Date, days: number): Promise<TimeEntry[]> {
  const { start, end } = timeEntryBounds(firstDay, days);
  const entries = await get<TimeEntry[]>(
    `/me/time_entries?start_date=${start.toISOString()}&end_date=${end.toISOString()}`
  );

  // Keep adjacent windows disjoint even if the API includes the end instant.
  return entries.filter((entry) => {
    const time = Date.parse(entry.start);
    return time >= start.getTime() && time < end.getTime();
  });
}
