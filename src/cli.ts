import { ApiError } from './api-error.js';
import { hasConfig, ConfigNotFoundError } from './config.js';
import { findCommand, type Command } from './registry.js';
import { isHelpFlag, renderCommandHelp, renderGlobalHelp } from './help.js';
import { looksLikeFlag, parseCommandLine, UnknownFlagError } from './utils.js';

/**
 * Entry point for the binary: runs `main` and turns any error a command lets
 * escape (an API 402/500, a network failure) into one line on stderr and exit
 * code 1, instead of an unhandled rejection with a stack trace. It sets
 * `process.exitCode` rather than calling `process.exit`, so a piped stderr is
 * flushed before the process ends.
 */
export async function run(argv: string[]): Promise<void> {
  try {
    await main(argv);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
}

export function main(argv: string[]): void | Promise<void> {
  const [name, ...args] = argv;

  if (name === undefined || isHelpFlag(name)) {
    console.log(renderGlobalHelp());
    return;
  }

  // `tgp help <command>` is an alias for `tgp <command> --help`, so both forms
  // share one code path (bare `tgp help` shows the global help). Anything after
  // the command name is irrelevant: help never runs the command.
  if (name === 'help') {
    const target = args.find((a) => !a.startsWith('-'));
    return main(target === undefined ? [] : [target, '--help']);
  }

  const command = findCommand(name);
  if (!command) {
    console.error(`Unknown command: ${name}`);
    console.error('Run "tgp --help" to see available commands.');
    process.exit(1);
  }

  // Intercept help before dispatch so a help flag is never handed to a command
  // as an argument, even after `--` (e.g. `tgp stop --help` must not stop the
  // running timer, and `tgp tag-create -- --help` must not create a tag).
  if (args.some(isHelpFlag)) {
    console.log(renderCommandHelp(command));
    return;
  }

  // Check the arguments against the registry before dispatch, so syntax errors
  // never reach a command: stray input is an error instead of data (e.g.
  // `tgp stop --hlep` must not stop the timer, and `tgp tag-create --verbose`
  // must not create a tag), and `--` works the same everywhere.
  const parsed = checkArguments(command, args);

  if (command.requiresConfig && !hasConfig()) {
    console.error(new ConfigNotFoundError().message);
    process.exit(1);
  }

  // Commands with options parse their own arguments again for the values; the
  // others take just the positionals (without `--`).
  if (parsed.flags.has('--json')) return runJson(command, args);
  return command.run(command.options ? args : parsed.positionals);
}

async function runJson(command: Command, args: string[]) {
  try {
    await command.run(args);
  } catch (error) {
    // Error bodies and JSON parser excerpts may contain private API data.
    if (error instanceof ApiError) throw new Error(`Toggl API ${error.status}`, { cause: error });
    if (error instanceof SyntaxError) throw new Error('Invalid JSON from Toggl API.', { cause: error });
    throw error;
  }
}

function checkArguments(command: Command, args: string[]): ReturnType<typeof parseCommandLine> {
  let parsed: ReturnType<typeof parseCommandLine>;
  try {
    parsed = parseCommandLine(args, command.options ?? []);
  } catch (e) {
    let message = (e as Error).message;
    // Suggest `--` for a value like `-wip` or `-1` where a name goes, but not for an
    // ID position or for something that looks like a (mistyped) flag.
    if (
      e instanceof UnknownFlagError &&
      command.arguments?.[e.position]?.text &&
      !looksLikeFlag(e.flag, command.options ?? [])
    ) {
      message = `${message.replace(/\.?$/, '.')} To pass a name that starts with "-", put -- after any options and before the name.`;
    }
    return rejectArguments(command, message);
  }

  const declared = command.arguments ?? [];
  const missing = declared.slice(parsed.positionals.length).find((a) => !a.optional);
  if (missing) {
    return rejectArguments(command, `Missing argument: ${missing.name}. Expected: ${missing.description}.`);
  }
  if (parsed.positionals.length > declared.length) {
    // Don't echo the value for a command that takes a secret: it may be a pasted token.
    const message = declared.some((a) => a.secret)
      ? 'Too many arguments.'
      : `Unexpected argument: ${parsed.positionals[declared.length]}.`;
    return rejectArguments(command, message);
  }
  return parsed;
}

function rejectArguments(command: Command, message: string): never {
  console.error(message);
  console.error(`Usage: ${command.usage}`);
  process.exit(1);
}
