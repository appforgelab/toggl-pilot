import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { COMMANDS } from '../src/registry.js';

const shells = ['bash', 'zsh', 'fish'];
const usage = 'Usage: tgp completion <shell>';

beforeEach(() => {
  vi.stubEnv('TOGGL_API_TOKEN', 'your_token_here');
  vi.stubGlobal('fetch', vi.fn());
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit');
  });
});

afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function output(...args: string[]) {
  main(args);
  expect(console.error).not.toHaveBeenCalled();
  expect(process.exit).not.toHaveBeenCalled();
  expect(process.exitCode ?? 0).toBe(0);
  expect(console.log).toHaveBeenCalledTimes(1);
  return vi.mocked(console.log).mock.calls[0][0] as string;
}

describe('completion CLI', () => {
  it.each([
    ['completion', '-h'],
    ['completion', '--help'],
    ['help', 'completion'],
  ])('shows help without config: %s %s', (...args) => {
    const help = output(...args);
    expect(help.startsWith(usage)).toBe(true);
    for (const shell of shells) expect(help).toContain(`tgp completion ${shell}`);
  });

  it.each([[[]], [['powershell']], [['bash', 'zsh']], [['--install']]])(
    'rejects %j with usage on stderr',
    (args) => {
      expect(() => main(['completion', ...args])).toThrow('exit');
      expect(process.exit).toHaveBeenCalledWith(1);
      expect(console.log).not.toHaveBeenCalled();
      const error = vi.mocked(console.error).mock.calls.flat().join('\n');
      expect(error).toMatch(/.+\nUsage: tgp completion <shell>$/);
    }
  );

  it.each(shells)('generates a standalone %s script from the registry', (shell) => {
    const script = output('completion', shell);
    const tokens = script.match(/[a-zA-Z0-9-]+/g);
    for (const command of COMMANDS) {
      expect(tokens).toContain(command.name);
      for (const option of command.options ?? []) {
        expect(tokens).toContain(option.long);
        if (option.short) expect(tokens).toContain(option.short);
      }
    }
  });
});

const names = COMMANDS.map((c) => c.name);
const help = ['-h', '--help'];
const cases: [string, string[]][] = [
  ['tgp ', [...names, 'help']],
  ['tgp pro', names.filter((name) => name.startsWith('pro'))],
  ['tgp -', help],
  ['tgp --', ['--help']],
  ['tgp help ', names],
  ['tgp help week ', []],
  ['tgp completion ', shells],
  ['tgp completion z', ['zsh']],
  ['tgp completion zsh ', []],
  ['tgp auth ', []],
  ['tgp auth dummy-token', []],
  ['tgp current --', ['--json', '--help']],
  ['tgp week ', []],
  ['tgp week -w -', []],
  ['tgp week -w -1 -', ['-d', '--date', '-v', '--verbose', '--json', ...help]],
  ['tgp week -v -', ['-w', '--week', '-d', '--date', '--json', ...help]],
  ['tgp week --verbose --', ['--week', '--date', '--json', '--help']],
  ['tgp track -p ', []],
  ['tgp track -p Dev --pro', ['--project-id']],
  ['tgp track --project=-draft', []],
  ['tgp track --project=--tags --t', ['--tags']],
  ['tgp track --project=-- --t', ['--tags']],
  ['tgp entry-edit 1 --description= --pr', ['--project', '--project-id']],
  ['tgp entry-edit 1 --description= -t dev --t', []],
  [
    'tgp track --project=-draft -',
    ['--project-id', '-t', '--tags', '--at', '--dur', '-d', '--date', ...help],
  ],
  ['tgp track -- ', []],
  ['tgp track -- -', []],
  ['tgp track --p', ['--project', '--project-id']],
];

for (const command of COMMANDS) {
  const options = command.options ?? [];
  const aliases = options.map((o) => (o.short ? [o.short, o.long] : [o.long]));
  const flags = [...aliases.flat(), ...help];
  cases.push([`tgp ${command.name} -`, flags]);
  options.forEach((option, i) => {
    const remaining = flags.filter((flag) => !aliases[i].includes(flag));
    for (const flag of aliases[i]) {
      const prefix = `tgp ${command.name} ${flag}`;
      if (option.value) cases.push([`${prefix} -`, []]);
      cases.push([`${prefix}${option.value ? ' value' : ''} -`, remaining]);
    }
  });
}

// Supply the shell's completion context without an interactive terminal. Fish
// has a built-in completion driver; Bash can split '=' into its own word.
function probe(shell: string, line: string, splitEquals = false) {
  if (shell === 'fish') return `complete -C '${line}'`;
  const words = (splitEquals ? line.replace(/= ?/g, ' = ') : line).split(' ');
  const array = words.map((word) => `'${word}'`).join(' ');
  if (shell === 'bash') {
    return `COMP_LINE='${line}'; COMP_WORDS=(${array}); COMP_CWORD=${words.length - 1}; _tgp; printf '%s\\n' "\${COMPREPLY[@]}"`;
  }
  return `words=(${array}); CURRENT=${words.length}; PREFIX='${words.at(-1)}'; _tgp`;
}

const shellArgs: Record<string, string[]> = {
  bash: ['--noprofile', '--norc'],
  zsh: ['-f'],
  fish: ['--no-config'],
};

describe.each(shells)('%s completion', (shell) => {
  const available = !spawnSync(shell, ['--version']).error;
  const args = shellArgs[shell];
  it.skipIf(!available)('passes syntax and completion checks', () => {
    const script = output('completion', shell);
    const syntax = spawnSync(shell, [...args, '-n'], { input: script, encoding: 'utf8' });
    expect(syntax.status, syntax.stderr).toBe(0);
    const setup =
      shell === 'zsh'
        ? `compdef() { [[ $1 == _tgp && $2 == tgp ]] || exit 1; }
compadd() { shift; printf '%s\\n' "$@"; }`
        : '';
    const inputs = shell === 'bash' ? [...cases, ...cases.filter(([line]) => line.includes('='))] : cases;
    const probes = inputs.map(([line], i) => `echo CASE\n${probe(shell, line, i >= cases.length)}`);
    const input = [setup, script, ...probes, 'exit 0'].join('\n');
    const result = spawnSync(shell, args, { input, encoding: 'utf8' });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const [before, ...outputs] = result.stdout.split(/CASE\r?\n/);
    expect(before).toBe('');
    expect(outputs).toHaveLength(inputs.length);
    inputs.forEach(([line, expected], i) => {
      const actual = outputs[i].split(/\r?\n/).filter(Boolean);
      expect(actual.sort(), line).toEqual([...expected].sort());
    });
  });
});
