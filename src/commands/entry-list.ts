import { dayJson } from '../report-json.js';
import { entrySeconds, getReportData, projectLabels } from '../reports.js';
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

export const entryListUsage = 'tgp entry-list [-d YYYY-MM-DD|yesterday|<offset>] [--json]';

export const entryListOptions: CommandOption[] = [
  {
    short: '-d',
    long: '--date',
    value: '<date>',
    description: 'YYYY-MM-DD, "yesterday", or a day offset (e.g. -2)',
    negativeNumber: true,
  },
  { long: '--json', description: 'Print the daily report as JSON' },
];

const USAGE = `Usage: ${entryListUsage}`;

export function parseArgs(args: string[]) {
  const { values, flags } = parseOptions(args, entryListOptions, USAGE);
  const date = values.get('--date');
  const day = date === undefined ? new Date() : parseDateValue(date);
  if (!isValidTimeEntryWindow(day, 1)) {
    throw new Error(`Invalid date: ${date}. Use a smaller integer day offset.`);
  }
  return { date: day, json: flags.has('--json') };
}

export async function entryList(args: string[]) {
  const { date, json } = parseOrExit(() => parseArgs(args));
  const dayStr = formatDate(date);

  const report = await getReportData(date, 1, json);
  const { timeEntries, projectMap } = report;
  const now = Date.now();
  if (json) {
    console.log(JSON.stringify(dayJson(report, dayStr, now)));
    return;
  }

  if (timeEntries.length === 0) {
    console.log(`No time entries for ${dayStr}`);
    return;
  }

  const labels = projectLabels(timeEntries, projectMap);
  timeEntries.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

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
    const durationSec = entrySeconds(entry, now);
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
