import type { CommandOption } from './types.js';

export const DASH = '—';
export const HELP_OPTION: CommandOption = { short: '-h', long: '--help', description: 'Show this help' };

export function parseOrExit<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}

export function formatDuration(seconds: number): string {
  if (seconds < 0) {
    seconds = Math.floor(Date.now() / 1000) + seconds;
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h${String(m).padStart(2, '0')}m`;
}

export function parseDuration(dur: string): number {
  const match = dur.match(/^(\d+)h(\d+)m$/);
  if (match) return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60;
  const hours = dur.match(/^(\d+)h$/);
  if (hours) return parseInt(hours[1]) * 3600;
  const mins = dur.match(/^(\d+)m$/);
  if (mins) return parseInt(mins[1]) * 60;
  throw new Error(`Invalid duration: ${dur}. Use format like 1h30m, 2h, 45m`);
}

export function formatDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildStartTime(at: string, date?: string): string {
  // Accept a single-digit hour (e.g. 8:20) but always require a two-digit
  // minute (matches how digital clocks display time). Validate the grammar and
  // the hour/minute ranges explicitly so validity is decided here, not by the
  // permissive JS Date parser (which would accept or normalize values like
  // `0`, locale strings, or out-of-range components).
  const match = at.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid time: ${at}. Use H:MM or HH:MM format (e.g. 8:20, 09:07).`);
  }
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (hours > 23 || minutes > 59) {
    throw new Error(`Invalid time: ${at}. Use H:MM or HH:MM format (e.g. 8:20, 09:07).`);
  }
  const day = date ?? formatDate(new Date());
  // Normalize to zero-padded HH:MM so the local datetime string is parsed
  // consistently (the Date string parser rejects single-digit hours). Validity
  // was already decided above; this only converts a known-good local time.
  const hh = String(hours).padStart(2, '0');
  const d = new Date(`${day}T${hh}:${match[2]}:00`);
  if (isNaN(d.getTime())) {
    throw new Error(`Invalid time: ${at}. Use H:MM or HH:MM format (e.g. 8:20, 09:07).`);
  }
  // Reject DST-normalized wall-clock times. During a spring-forward gap (e.g.
  // 02:30 on 2025-03-09 in America/New_York) the requested time does not exist,
  // and the local Date constructor silently shifts it forward instead of
  // rejecting it. That would record the wrong instant, so compare the
  // constructed Date's local components against the validated input and reject
  // any mismatch. `day` is always YYYY-MM-DD from formatDate / track's --date.
  const [yyyy, mo, dd] = day.split('-').map(Number);
  if (
    d.getFullYear() !== yyyy ||
    d.getMonth() !== mo - 1 ||
    d.getDate() !== dd ||
    d.getHours() !== hours ||
    d.getMinutes() !== minutes
  ) {
    throw new Error(
      `Invalid time: ${at}. ${at} does not exist on ${day} in this timezone (it falls in a DST gap).`
    );
  }
  return d.toISOString();
}

/**
 * Parse a start time for entry-edit. Accepts a bare local-time `H:MM` or
 * `HH:MM` (today, local timezone, via the shared `buildStartTime`) or a full
 * ISO 8601 timestamp that carries an explicit timezone (`Z` or a numeric
 * offset). Timezone-less datetimes, locale-formatted strings, and bare numbers
 * are rejected, and impossible calendar dates (e.g. 2025-02-30) are rejected
 * rather than normalized. Also rejects times in the future (a near-certain
 * typo, intentionally stricter than the API).
 */
export function parseStartTime(value: string): Date {
  const isTimeOfDay = /^\d{1,2}:\d{2}$/.test(value);
  if (!isTimeOfDay) {
    // Require a full ISO 8601 timestamp with date, time, and timezone so the
    // permissive Date parser never gets to accept/normalize undocumented input.
    const invalid = () =>
      new Error(
        `Invalid start time: ${value}. Use H:MM (e.g. 11:20) or ISO 8601 (e.g. 2026-07-14T11:20:00+07:00).`
      );
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
    if (!m) throw invalid();
    const year = +m[1];
    const month = +m[2];
    const day = +m[3];
    const hour = +m[4];
    const minute = +m[5];
    const second = +m[6];
    if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
      throw invalid();
    }
    // Reject impossible calendar dates (e.g. 2025-02-30) instead of letting the
    // Date parser roll them over. Component round-trip via Date.UTC is
    // timezone-independent, so the check is unambiguous regardless of offset.
    const cal = new Date(Date.UTC(year, month - 1, day));
    if (cal.getUTCFullYear() !== year || cal.getUTCMonth() !== month - 1 || cal.getUTCDate() !== day) {
      throw invalid();
    }
  }
  const parsed = new Date(isTimeOfDay ? buildStartTime(value) : value);
  if (isNaN(parsed.getTime())) {
    throw new Error(
      `Invalid start time: ${value}. Use H:MM (e.g. 11:20) or ISO 8601 (e.g. 2026-07-14T11:20:00+07:00).`
    );
  }
  if (parsed.getTime() > Date.now()) {
    throw new Error(`Start time cannot be in the future: ${value}`);
  }
  return parsed;
}

export function localDateWithOffset(offsetDays: number): Date {
  const d = new Date();
  // Calendar arithmetic preserves the requested local day across DST changes;
  // noon avoids unstable date formatting around midnight transitions.
  d.setDate(d.getDate() + offsetDays);
  d.setHours(12, 0, 0, 0);
  return d;
}

export function localYesterdayDate(): Date {
  return localDateWithOffset(-1);
}

export function parseCalendarDate(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12);
  // Date rolls impossible days forward instead of rejecting them.
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

export function parseIntegerOffset(value: string): number | null {
  if (!/^[+-]?\d+$/.test(value)) return null;
  const offset = Number(value);
  return Number.isSafeInteger(offset) ? offset : null;
}

/**
 * Parse a date value: YYYY-MM-DD, "yesterday", or an integer day offset from
 * today (e.g. -2). Relative values use the local calendar date, at noon.
 */
export function parseDateValue(val: string): Date {
  if (val === 'yesterday') return localYesterdayDate();
  const offset = parseIntegerOffset(val);
  const date = offset === null ? parseCalendarDate(val) : localDateWithOffset(offset);
  if (date && !isNaN(date.getTime())) return date;
  throw new Error(`Invalid date: ${val}. Use YYYY-MM-DD, "yesterday", or an integer day offset (e.g. -2).`);
}

// Two renderings of the same option, on purpose: errors list flags compactly on
// one line, while `--help` shows a column with the value placeholder.

/** `-p/--project`, for error messages. */
function flagLabel(option: CommandOption): string {
  return option.short ? `${option.short}/${option.long}` : option.long;
}

/** `-p, --project <name>`, for `--help`. Long-only flags are indented so all long flags line up. */
export function optionLabel(option: CommandOption): string {
  const flags = option.short ? `${option.short}, ${option.long}` : `    ${option.long}`;
  return option.value ? `${flags} ${option.value}` : flags;
}

/** `Valid flags: -p/--project, --at`, for unknown-flag errors. */
export function validFlagsHint(options: CommandOption[]): string {
  return `Valid flag${options.length === 1 ? '' : 's'}: ${options.map(flagLabel).join(', ')}`;
}

/** An argument that looks like a flag but isn't one of the command's options. */
export class UnknownFlagError extends Error {
  constructor(
    readonly flag: string,
    /** How many positionals came before it: the index of the argument it would have been. */
    readonly position: number,
    options: CommandOption[]
  ) {
    super(
      options.length > 0 ? `Unknown flag: ${flag}. ${validFlagsHint(options)}` : `Unknown flag: ${flag}.`
    );
    this.name = 'UnknownFlagError';
  }
}

/**
 * Whether a dash-led argument is more likely a flag (or a mistyped one) than a
 * value such as a name that starts with "-": anything starting with `--`, one of
 * the command's short flags in either case, or one with `=` attached (`-p=Dev`).
 * Shared by the hints that suggest `--` and `--long=value`.
 */
export function looksLikeFlag(arg: string, options: CommandOption[]): boolean {
  if (arg.startsWith('--')) return true;
  const lower = arg.toLowerCase();
  return options.some(
    (o) => o.short && (lower === o.short.toLowerCase() || lower.startsWith(`${o.short.toLowerCase()}=`))
  );
}

/** Quote a value for the shell only when needed, with single quotes so nothing in it is expanded. */
function shellQuote(value: string): string {
  return /^[\w@%+:,./-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * `Missing value for -d. Expected <text>: New description.` For a free-text
 * option, a following dash-led argument that doesn't look like a flag (such as
 * `-1` or `-draft`) was probably meant as the value, so the `--long=value` form
 * is suggested.
 */
function missingValue(
  flag: string,
  option: CommandOption,
  next?: string,
  options: CommandOption[] = []
): Error {
  const expected = option.description.replace(/\s*\n\s*/g, ' ').trim();
  const period = /[.!?]$/.test(expected) ? '' : '.';
  let message = `Missing value for ${flag}. Expected ${option.value}: ${expected}${period}`;
  if (option.text && next !== undefined && /^-[^-]/.test(next) && !looksLikeFlag(next, options)) {
    message += ` If "${next}" is the value, write ${option.long}=${shellQuote(next)}.`;
  }
  return new Error(message);
}

/**
 * The value after the flag at `args[index]`. Anything starting with `-` counts
 * as missing (it's the next flag), except a negative number for an option that
 * accepts one (e.g. `-w -1`).
 */
function requireOptionValue(
  args: string[],
  index: number,
  option: CommandOption,
  options: CommandOption[]
): string {
  const val = args[index + 1];
  if (option.negativeNumber && val !== undefined && /^-\d/.test(val)) {
    return val;
  }
  if (val === undefined || (val !== '' && val.startsWith('-')) || (val === '' && !option.allowEmpty)) {
    throw missingValue(args[index], option, val, options);
  }
  return val;
}

/**
 * Parse a command's arguments against its options. Returns the positional
 * arguments, the values of options that take one, and the boolean options given
 * (both keyed by long flag). Unknown flags throw UnknownFlagError; repeated
 * flags and missing values throw too.
 *
 * A value can start with "-" in two ways: after `--`, every argument is
 * positional (`tgp track -p Dev -- -wip`), and a long option's value can be
 * attached with `=` (`--description=-draft`). Options marked `negativeNumber`
 * also take values like `-2` directly.
 */
export function parseCommandLine(
  args: string[],
  options: CommandOption[]
): { positionals: string[]; values: Map<string, string>; flags: Set<string> } {
  const end = args.indexOf('--');
  const flagArgs = end === -1 ? args : args.slice(0, end);
  const positionals: string[] = [];
  const values = new Map<string, string>();
  const flags = new Set<string>();
  const seen = new Set<CommandOption>();

  for (let i = 0; i < flagArgs.length; i++) {
    const arg = flagArgs[i];
    if (!arg.startsWith('-')) {
      positionals.push(arg);
      continue;
    }
    // `--name=value`; an `=` right after `--` isn't preceded by a name, so `--=x` stays whole.
    const eq = arg.startsWith('--') ? arg.indexOf('=', 3) : -1;
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const option = options.find((o) => o.short === flag || o.long === flag);
    if (!option) throw new UnknownFlagError(flag, positionals.length, options);
    if (seen.has(option)) throw new Error(`${flagLabel(option)} was given more than once.`);
    seen.add(option);

    if (!option.value) {
      if (eq !== -1) throw new Error(`${option.long} does not take a value.`);
      flags.add(option.long);
    } else if (eq !== -1) {
      const value = arg.slice(eq + 1);
      if (value === '' && !option.allowEmpty) throw missingValue(flag, option);
      values.set(option.long, value);
    } else {
      values.set(option.long, requireOptionValue(args, i, option, options));
      i++;
    }
  }

  if (end !== -1) positionals.push(...args.slice(end + 1));
  return { positionals, values, flags };
}

/**
 * Parse the arguments of a command that takes only options (see
 * parseCommandLine); any positional argument is rejected with `usage`.
 */
export function parseOptions(
  args: string[],
  options: CommandOption[],
  usage: string
): { values: Map<string, string>; flags: Set<string> } {
  const { positionals, values, flags } = parseCommandLine(args, options);
  if (positionals.length > 0) throw new Error(usage);
  return { values, flags };
}

/** `Nothing to edit. Provide at least one of: -d, -p, --dur`, for edit commands. */
export function nothingToEditError(options: CommandOption[]): Error {
  return new Error(
    `Nothing to edit. Provide at least one of: ${options.map((o) => o.short ?? o.long).join(', ')}`
  );
}
