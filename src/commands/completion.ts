import type { Command } from '../registry.js';
import type { CommandOption } from '../types.js';
import { HELP_OPTION } from '../utils.js';

export const completionUsage = 'tgp completion <shell>';
export const shells = ['bash', 'zsh', 'fish'];

// Only registry identifiers become shell source. Never interpolate descriptions,
// configuration or the user's command line into the generated program.
function identifier(name: string): string {
  if (!/^[a-zA-Z0-9-]+$/.test(name)) throw new Error('Invalid completion identifier.');
  return name;
}

function flags(option: CommandOption) {
  return (option.short ? [option.short, option.long] : [option.long]).map(identifier);
}

export function completion([shell]: string[], commands: Command[]) {
  if (!shells.includes(shell)) {
    console.error(`Unsupported shell. Expected one of: ${shells.join(', ')}.`);
    console.error(`Usage: ${completionUsage}`);
    process.exit(1);
  }

  const names = commands.map((command) => identifier(command.name)).join(' ');
  const cases = commands.map(({ name, options = [] }) => {
    // Keep aliases together so using either spelling suppresses both.
    const groups = [...options, HELP_OPTION].map((o) => `'${flags(o).join(' ')}'`).join(' ');
    const values = options
      .filter((o) => o.value)
      .flatMap(flags)
      .join(' ');
    if (shell === 'fish') {
      return `            case ${name}\n                set groups ${groups}\n                set values ${values}`.trimEnd();
    }
    return `      ${name}) groups=(${groups}); values=(${values}) ;;`;
  });

  const table = cases.join('\n');
  console.log(shell === 'fish' ? fishScript(names, table) : shellScript(shell, names, table));
}

function shellScript(shell: string, names: string, table: string) {
  const bash = shell === 'bash';
  const context = bash
    ? `  COMPREPLY=()
  local cur="\${COMP_WORDS[COMP_CWORD]}" prev='' part rest="$COMP_LINE"
  set --
  # Some Bash versions split --option=value into three words. Skip the
  # attached value unless whitespace immediately follows the equals sign.
  for part in "\${COMP_WORDS[@]:1:COMP_CWORD-1}"; do
    rest=\${rest#*"$part"}
    if [[ $prev == = || ( $part == = && $rest == [[:space:]]* ) ]]; then
      prev=''
      continue
    fi
    prev=$part
    set -- "$@" "$part"
  done
  [[ $prev == = ]] && return 0`
    : `  emulate -L zsh
  setopt shwordsplit
  local cur="$PREFIX" prev="\${words[CURRENT-1]}"
  set -- "\${words[@]:1:$((CURRENT-2))}"`;

  return `_tgp() {
${context}
  local IFS=' ' word group flag
  local -a names choices groups values matches
  names=(${names})
  if (( $# == 0 )); then
    if [[ $cur == -* ]]; then
      choices=(${flags(HELP_OPTION).join(' ')})
    else
      choices=("\${names[@]}" help)
    fi
  elif [[ $cur != -* ]]; then
    (( $# == 1 )) || return 0
    case "$1" in
      help) choices=("\${names[@]}") ;;
      completion) choices=(${shells.join(' ')}) ;;
      *) return 0 ;;
    esac
  else
    case "$1" in
${table}
      *) return 0 ;;
    esac
    shift
    for word in "$@"; do
      [[ $word == -- ]] && return 0
    done
    for flag in "\${values[@]}"; do
      [[ $prev == "$flag" ]] && return 0
    done
    for group in "\${groups[@]}"; do
      for flag in $group; do
        for word in "$@"; do
          [[ $word == "$flag" || $word == "$flag="* ]] && continue 3
        done
      done
      choices+=($group)
    done
  fi
  for flag in "\${choices[@]}"; do
    [[ $flag == "$cur"* ]] && matches+=("$flag")
  done
  ${bash ? 'COMPREPLY=("${matches[@]}")' : '(( ${#matches[@]} )) && compadd -- "${matches[@]}"'}
  return 0
}
${bash ? 'complete -F _tgp tgp' : 'compdef _tgp tgp'}`;
}

function fishScript(names: string, table: string) {
  return `function __tgp_complete
    set -l words (commandline -opc)
    set -l cur (commandline -ct)
    set -l names ${names}
    set -l choices
    if test (count $words) -eq 1
        if string match -q -- '-*' "$cur"
            set choices ${flags(HELP_OPTION).join(' ')}
        else
            set choices $names help
        end
    else if not string match -q -- '-*' "$cur"
        test (count $words) -eq 2; or return
        switch $words[2]
            case help
                set choices $names
            case completion
                set choices ${shells.join(' ')}
        end
    else
        set -l groups
        set -l values
        switch $words[2]
${table}
        end
        contains -- -- $words[3..-1]; and return
        contains -- "$words[-1]" $values; and return
        set -l used (string replace -r '=.*' '' -- $words[3..-1])
        for group in $groups
            set -l pair (string split ' ' -- "$group")
            contains -- $pair[1] $used; and continue
            contains -- $pair[-1] $used; and continue
            set -a choices $pair
        end
    end
    for choice in $choices
        if test (string sub -l (string length -- "$cur") -- "$choice") = "$cur"
            printf '%s\\n' "$choice"
        end
    end
end
complete -c tgp -f -a '(__tgp_complete)'`;
}
