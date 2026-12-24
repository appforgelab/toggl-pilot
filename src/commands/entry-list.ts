import { getReportData, projectLabels } from '../reports.js';
import { isValidTimeEntryWindow } from '../time-entries.js';
import type { CommandOption } from '../types.js';
import {
  formatDate,
  formatTime,
  formatDuration,
  parseDateValue,
  parseOrExit,
  parseOptions,
  DASH,
} from '../utils.js';

export const entryListUsage = 'tgp entry-list [-d YYYY-MM-DD|yesterday|<offset>]';

export const entryListOptions: CommandOption[] = [
  {
    short: '-d',
    long: '--date',
    value: '<date>',
    description: 'YYYY-MM-DD, "yesterday", or a day offset (e.g. -2)',
    negativeNumber: true,
  },
];

const USAGE = `Usage: ${entryListUsage}`;

export function parseArgs(args: string[]): Date {
  const date = parseOptions(args, entryListOptions, USAGE).values.get('--date');
  if (date === undefined) return new Date();
  const day = parseDateValue(date);
  if (!isValidTimeEntryWindow(day, 1)) {
    throw new Error(`Invalid date: ${date}. Use a smaller integer day offset.`);
  }
  return day;
}

export async function entryList(args: string[]) {
  const date = parseOrExit(() => parseArgs(args));
  const dayStr = formatDate(date);

  const { timeEntries, projectMap } = await getReportData(date, 1);

  if (timeEntries.length === 0) {
    console.log(`No time entries for ${dayStr}`);
    return;
  }

  const labels = projectLabels(timeEntries, projectMap);
  timeEntries.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  console.log(`\nTime entries for ${dayStr}\n`);

  const totals = new Map<number, number>();
  let grandTotal = 0;
  const rows: { line: string; isRunning: boolean }[] = [];

  const tagColWidth = timeEntries.reduce((max, entry) => {
    const tagStr = entry.tags?.length ? `{${entry.tags.join(',')}}` : DASH;
    return Math.max(max, tagStr.length);
  }, 0);

  const header = `  ${'ID'.padEnd(12)} ${'Time'.padEnd(11)}  ${'Dur.'.padEnd(7)} ${'Description'.padEnd(22)} ${'Tags'.padEnd(tagColWidth + 1)} Project`;
  console.log(header);

  for (const entry of timeEntries) {
    const id = String(entry.id);
    const start = formatTime(entry.start);
    const stop = entry.stop ? formatTime(entry.stop) : '...';

    const isRunning = entry.duration < 0;
    const durationSec = isRunning
      ? Math.floor((Date.now() - new Date(entry.start).getTime()) / 1000)
      : entry.duration;
    const dur = formatDuration(durationSec);

    const projectName = entry.project_id === null ? DASH : labels.get(entry.project_id)!;

    const tagStr = entry.tags?.length ? `{${entry.tags.join(',')}}` : DASH;
    const line = `  ${id.padEnd(12)} ${start}-${stop.padEnd(5)}  ${dur.padEnd(7)} ${(entry.description || '(no description)').slice(0, 22).padEnd(22)} ${tagStr.padEnd(tagColWidth + 1)} ${projectName}${isRunning ? '  ● running' : ''}`;
    rows.push({ line, isRunning });

    if (entry.project_id !== null) {
      totals.set(entry.project_id, (totals.get(entry.project_id) ?? 0) + durationSec);
    }
    grandTotal += durationSec;
  }

  for (const { line } of rows) {
    console.log(line);
  }

  console.log(`\n─── Totals ${'─'.repeat(45)}`);
  const maxNameLen = Math.max(
    [...labels.values()].reduce((m, n) => Math.max(m, n.length), 0),
    'Total'.length
  );
  for (const [id, secs] of totals) {
    const name = labels.get(id)!;
    console.log(`  ${name.padEnd(maxNameLen + 2)}${formatDuration(secs)}`);
  }
  console.log(`  ${'Total'.padEnd(maxNameLen + 2)}${formatDuration(grandTotal)}`);
  console.log();
}
