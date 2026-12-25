import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../src/config.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/config.js')>()),
  hasConfig: vi.fn(),
}));
vi.mock('../src/commands/auth.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/auth.js')>()),
  auth: vi.fn(),
}));
vi.mock('../src/commands/version.js', () => ({ version: vi.fn() }));
vi.mock('../src/commands/stop.js', () => ({ stop: vi.fn() }));
vi.mock('../src/commands/project-edit.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/project-edit.js')>()),
  projectEdit: vi.fn(),
}));
vi.mock('../src/commands/entry-edit.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/entry-edit.js')>()),
  entryEdit: vi.fn(),
}));
vi.mock('../src/commands/week.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/week.js')>()),
  week: vi.fn(),
}));
vi.mock('../src/commands/track.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/track.js')>()),
  track: vi.fn(),
}));
vi.mock('../src/commands/tag-create.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/commands/tag-create.js')>()),
  tagCreate: vi.fn(),
}));

import { hasConfig, ConfigNotFoundError } from '../src/config.js';
import { auth } from '../src/commands/auth.js';
import { version } from '../src/commands/version.js';
import { stop } from '../src/commands/stop.js';
import { projectEdit } from '../src/commands/project-edit.js';
import { entryEdit } from '../src/commands/entry-edit.js';
import { week } from '../src/commands/week.js';
import { track } from '../src/commands/track.js';
import { tagCreate } from '../src/commands/tag-create.js';
import { findCommand } from '../src/registry.js';
import { renderCommandHelp, renderGlobalHelp } from '../src/help.js';
import { main, run } from '../src/cli.js';
import { ApiError } from '../src/api-error.js';

const mockedHasConfig = vi.mocked(hasConfig);

describe('main', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockedHasConfig.mockReturnValue(true);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    exitSpy.mockRestore();
  });

  describe('global help', () => {
    it.each([[[]], [['help']], [['--help']], [['-h']]])(
      'prints grouped help for %j without requiring config',
      (argv) => {
        mockedHasConfig.mockReturnValue(false);

        main(argv);

        expect(logSpy).toHaveBeenCalledWith(renderGlobalHelp());
        expect(errorSpy).not.toHaveBeenCalled();
        expect(exitSpy).not.toHaveBeenCalled();
      }
    );
  });

  describe('unknown command', () => {
    it('prints an error with a hint and exits 1', () => {
      expect(() => main(['nope'])).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Unknown command: nope');
      expect(errorSpy).toHaveBeenCalledWith('Run "tgp --help" to see available commands.');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('per-command help', () => {
    it.each(['--help', '-h'])('prints stop help for %s without stopping the timer', (flag) => {
      main(['stop', flag]);

      expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('stop')!));
      expect(stop).not.toHaveBeenCalled();
    });

    it.each([[['tag-create', '--help']], [['tag-create', 'Bug', '-h']], [['tag-create', '-h', 'Bug']]])(
      'never runs the command for %j',
      (argv) => {
        main(argv);

        expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('tag-create')!));
        expect(tagCreate).not.toHaveBeenCalled();
      }
    );

    it('works without config', () => {
      mockedHasConfig.mockReturnValue(false);

      main(['stop', '--help']);

      expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('stop')!));
      expect(exitSpy).not.toHaveBeenCalled();
    });
  });

  describe('help <command>', () => {
    it.each([[['help', 'stop']], [['help', 'stop', '--help']], [['help', 'stop', 'extra']]])(
      'behaves like `<command> --help` for %j, without running it or requiring config',
      (argv) => {
        mockedHasConfig.mockReturnValue(false);

        main(argv);

        expect(logSpy).toHaveBeenCalledTimes(1);
        expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('stop')!));
        expect(stop).not.toHaveBeenCalled();
        expect(exitSpy).not.toHaveBeenCalled();
      }
    );

    it.each([[['help', '-v', 'tag-create']], [['help', '--help', 'tag-create']]])(
      'skips leading flags to find the command name: %j',
      (argv) => {
        main(argv);

        expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('tag-create')!));
      }
    );

    it('finds the command name after a leading --', () => {
      main(['help', '--', 'tag-create']);

      expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('tag-create')!));
    });

    it('shows help instead of running the command when the arguments include --', () => {
      main(['help', 'auth', '--', 'MYTOKEN']);

      expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('auth')!));
      expect(auth).not.toHaveBeenCalled();
    });

    it.each([[['help', '--help']], [['help', '-h']], [['help', 'help']]])(
      'prints grouped help for %j',
      (argv) => {
        main(argv);

        expect(logSpy).toHaveBeenCalledTimes(1);
        expect(logSpy).toHaveBeenCalledWith(renderGlobalHelp());
      }
    );

    it('rejects an unknown command', () => {
      expect(() => main(['help', 'nope'])).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Unknown command: nope');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('positional argument counts', () => {
    function expectRejected(argv: string[], message: string) {
      mockedHasConfig.mockReturnValue(false);
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(message));
      expect(errorSpy).toHaveBeenCalledWith(`Usage: ${findCommand(argv[0])!.usage}`);
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(mockedHasConfig).not.toHaveBeenCalled();
    }

    describe.each([
      'client-delete',
      'entry-delete',
      'project-archive',
      'project-delete',
      'project-restore',
      'tag-create',
      'tag-delete',
      'workspace-use',
    ])('%s', (command) => {
      it.each([
        [[], 'Missing argument:'],
        [['123', '456'], 'Unexpected argument: 456.'],
        [['Backend', 'Other'], 'Unexpected argument: Other.'],
        [['123', ''], 'Unexpected argument: .'],
        [['123', '', '456'], 'Unexpected argument: .'],
        [['', '123'], 'Unexpected argument: 123.'],
      ])('rejects %j before dispatch', (args, message) => {
        expectRejected([command, ...args], message);
      });
    });

    describe.each(['client-rename', 'project-rename', 'tag-rename'])('%s', (command) => {
      it.each([
        [[], 'Missing argument:'],
        [['123'], 'Missing argument: "New Name".'],
        [['123', 'New', 'Name'], 'Unexpected argument: Name.'],
        [['123', 'New Name', 'Extra'], 'Unexpected argument: Extra.'],
        [['123', 'New Name', ''], 'Unexpected argument: .'],
        [['123', 'New Name', '', 'Extra'], 'Unexpected argument: .'],
        [['', 'New Name', 'Extra'], 'Unexpected argument: Extra.'],
      ])('rejects %j before dispatch', (args, message) => {
        expectRejected([command, ...args], message);
      });
    });

    it.each([
      [['resume', '123', '456'], 'Unexpected argument: 456.'],
      [['entry-delete', '--force', '100'], 'Unknown flag: --force.'],
      [['entry-delete', '100', '--force'], 'Unknown flag: --force.'],
      [['entry-delete', '', '', '100'], 'Unexpected argument: .'],
    ])('rejects %j before dispatch', (argv, message) => {
      expectRejected(argv, message);
    });
  });

  describe('dispatch', () => {
    it('passes the remaining args to the command', () => {
      main(['tag-create', 'Bug']);

      expect(tagCreate).toHaveBeenCalledWith(['Bug']);
    });

    it.each([
      [['stop', 'now'], 'Unexpected argument: now.'],
      [['stop', '--hlep'], 'Unknown flag: --hlep.'],
      [['version', 'extra'], 'Unexpected argument: extra.'],
      [['stop', '--', 'x'], 'Unexpected argument: x.'],
      [['stop', '--', '-x'], 'Unexpected argument: -x.'],
    ])('rejects arguments for a command that takes none: %j', (argv, message) => {
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(message);
      expect(errorSpy).toHaveBeenCalledWith(`Usage: ${findCommand(argv[0])!.usage}`);
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(stop).not.toHaveBeenCalled();
      expect(version).not.toHaveBeenCalled();
    });

    it.each([
      [['tag-create', '--verbose'], 'Unknown flag: --verbose.'],
      [
        ['tag-create', '-wip'],
        'Unknown flag: -wip. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
      [
        ['tag-create', '-1'],
        'Unknown flag: -1. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
    ])('rejects a flag for a command without options: %j', (argv, message) => {
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(message);
      expect(errorSpy).toHaveBeenCalledWith('Usage: tgp tag-create "Tag Name"');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(tagCreate).not.toHaveBeenCalled();
    });

    it.each([
      [['tag-create', '--', '-wip'], ['-wip']],
      [['tag-create', 'Bug', '--'], ['Bug']],
    ])('passes values after -- through as data: %j', (argv, expected) => {
      main(argv);

      expect(tagCreate).toHaveBeenCalledWith(expected);
      expect(logSpy).not.toHaveBeenCalled();
      expect(exitSpy).not.toHaveBeenCalled();
    });

    it.each([[['tag-create', '--', '--help']], [['tag-create', '--', '-h']]])(
      'shows help for a help flag even after --: %j',
      (argv) => {
        main(argv);

        expect(logSpy).toHaveBeenCalledWith(renderCommandHelp(findCommand('tag-create')!));
        expect(tagCreate).not.toHaveBeenCalled();
      }
    );

    it.each([
      [
        ['tag-rename', '-5', 'Foo'],
        'Unknown flag: -5. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
      [['tag-create', 'Bug', '-x'], 'Unknown flag: -x.'],
      [
        ['tag-rename', '5', '-wip'],
        'Unknown flag: -wip. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
    ])('suggests -- only when the value sits where a name goes: %j', (argv, message) => {
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(message);
    });

    it('does not suggest -- when the argument is an ID, not a name', () => {
      expect(() => main(['auth', '-x'])).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Unknown flag: -x.');
      expect(auth).not.toHaveBeenCalled();
    });

    it.each([
      [['auth', 'DUMMY_TOKEN_A', 'DUMMY_TOKEN_B']],
      [['auth', 'DUMMY_TOKEN_A', '--', 'DUMMY_TOKEN_B']],
    ])('never echoes a surplus auth argument, which may be a token: %j', (argv) => {
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith('Too many arguments.');
      expect(errorSpy).toHaveBeenCalledWith(`Usage: ${findCommand('auth')!.usage}`);
      const output = [...errorSpy.mock.calls, ...logSpy.mock.calls].flat().join('\n');
      expect(output).not.toContain('DUMMY_TOKEN');
      expect(auth).not.toHaveBeenCalled();
    });

    it.each([
      [
        ['track', '-p', 'Dev', '-wip'],
        'Unknown flag: -wip. Valid flags: -p/--project, --project-id, -t/--tags, --at, --dur, -d/--date. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
      [
        ['track', '--tag', 'dev', 'Fix'],
        'Unknown flag: --tag. Valid flags: -p/--project, --project-id, -t/--tags, --at, --dur, -d/--date',
      ],
      [
        ['track', 'Fix', '--dur', '-30m'],
        'Missing value for --dur. Expected <duration>: Duration, e.g. 30m, 1h, 1h30m (requires --at).',
      ],
      [['week', 'last'], 'Unexpected argument: last.'],
      [['tag-create', 'Bug', 'Report'], 'Unexpected argument: Report.'],
      [['tag-create'], 'Missing argument: "Tag Name". Expected: Name for the new tag.'],
      [['entry-edit', '-d', 'x'], 'Missing argument: <entry_id>. Expected: Entry ID from "tgp entry-list".'],
      [
        ['auth'],
        'Missing argument: <api-token>. Expected: Toggl Track API token from https://track.toggl.com/profile.',
      ],
      [
        ['track', '-x', 'Fix'],
        'Unknown flag: -x. Valid flags: -p/--project, --project-id, -t/--tags, --at, --dur, -d/--date. To pass a name that starts with "-", put -- after any options and before the name.',
      ],
      [
        ['track', '-P', 'Dev', 'Fix'],
        'Unknown flag: -P. Valid flags: -p/--project, --project-id, -t/--tags, --at, --dur, -d/--date',
      ],
    ])('checks the arguments before running the command: %j', (argv, message) => {
      expect(() => main(argv)).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(message);
      expect(errorSpy).toHaveBeenCalledWith(`Usage: ${findCommand(argv[0])!.usage}`);
      expect(exitSpy).toHaveBeenCalledWith(1);
      for (const run of [track, week, tagCreate, entryEdit, auth]) expect(run).not.toHaveBeenCalled();
    });

    it.each([
      [['project-edit', '-wip', '--name', 'Work'], true],
      [['entry-edit', '-5', '-d', 'x'], false],
    ])('suggests -- for a name position but not an ID position: %j', (argv, hinted) => {
      expect(() => main(argv)).toThrow('exit');

      const message = errorSpy.mock.calls[0][0] as string;
      expect(message.startsWith(`Unknown flag: ${argv[1]}.`)).toBe(true);
      expect(message.includes('put -- after any options and before the name')).toBe(hinted);
      expect(projectEdit).not.toHaveBeenCalled();
      expect(entryEdit).not.toHaveBeenCalled();
    });

    it('accepts the advised form: options first, then -- and the name', () => {
      main(['project-edit', '--name', 'Work', '--', '-wip']);

      expect(projectEdit).toHaveBeenCalledWith(['--name', 'Work', '--', '-wip']);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('leaves -- to the parser for commands with options', () => {
      main(['track', '--', '-x']);

      expect(track).toHaveBeenCalledWith(['--', '-x']);
    });

    it('rejects config-requiring commands when no config exists', () => {
      mockedHasConfig.mockReturnValue(false);

      expect(() => main(['stop'])).toThrow('exit');

      expect(errorSpy).toHaveBeenCalledWith(new ConfigNotFoundError().message);
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(stop).not.toHaveBeenCalled();
    });

    it('runs auth and version without config', () => {
      mockedHasConfig.mockReturnValue(false);

      main(['auth', 'tok']);
      main(['version']);

      expect(auth).toHaveBeenCalledWith(['tok']);
      expect(version).toHaveBeenCalledWith([]);
      expect(exitSpy).not.toHaveBeenCalled();
    });
  });
});

describe('run', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockedHasConfig.mockReturnValue(true);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    errorSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('prints a rejected command error as one line and sets exit code 1 without process.exit', async () => {
    vi.mocked(stop).mockRejectedValue(new ApiError(402, 'quota exceeded'));

    await run(['stop']);

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('Toggl API 402: quota exceeded');
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('handles a command that throws synchronously', async () => {
    vi.mocked(stop).mockImplementation(() => {
      throw new Error('boom');
    });

    await run(['stop']);

    expect(errorSpy).toHaveBeenCalledWith('boom');
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('prints non-Error rejections as strings', async () => {
    vi.mocked(stop).mockRejectedValue('offline');

    await run(['stop']);

    expect(errorSpy).toHaveBeenCalledWith('offline');
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('does not exit when the command succeeds', async () => {
    vi.mocked(stop).mockResolvedValue(undefined);

    await run(['stop']);

    expect(errorSpy).not.toHaveBeenCalled();
    expect(exitSpy).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });
});
