# `completion` — Shell Completion

Generate a script once for Bash 3.2+, Zsh or Fish. Pressing Tab then uses the script
in your shell, without running Node.js or contacting Toggl. No login or workspace
configuration is needed.

`tgp completion <shell>` only prints the script. The commands below save it to a file.
Check for an existing file before redirecting: `>` replaces its contents.

## Bash

Works with the Bash included in macOS. No `bash-completion` package is required.

```bash
mkdir -p ~/.config/tgp
tgp completion bash > ~/.config/tgp/completion.bash
```

Add this line to `~/.bashrc`. For a login shell that doesn't read `~/.bashrc`, use
`~/.bash_profile` instead.

```bash
source ~/.config/tgp/completion.bash
```

## Zsh

```zsh
mkdir -p ~/.config/tgp
tgp completion zsh > ~/.config/tgp/completion.zsh
```

Add the following to `~/.zshrc`. If your shell or framework already runs `compinit`,
add only the `source` line after that initialization.

```zsh
autoload -Uz compinit && compinit
source ~/.config/tgp/completion.zsh
```

## Fish

Save the script in Fish's completions directory (normally `~/.config/fish/completions`).
Fish loads it automatically. You don't need to edit `config.fish`.

```fish
mkdir -p "$__fish_config_dir/completions"
tgp completion fish > "$__fish_config_dir/completions/tgp.fish"
```

## Try it

Open a new terminal. Type each example and press Tab without pressing Enter:

| Type                              | Expected behavior                                            |
| --------------------------------- | ------------------------------------------------------------ |
| `tgp pro`                         | Offers commands such as `project-list` and `project-create`. |
| `tgp help cur`                    | Completes `current`.                                         |
| `tgp completion z`                | Completes `zsh`.                                             |
| `tgp current --j`                 | Completes `--json`.                                          |
| `tgp week -v -`                   | Offers remaining flags, not `-v` or `--verbose`.             |
| `tgp week -w -`                   | Waits for a week offset without suggesting flags.            |
| `tgp week -w -1 --v`              | Completes `--verbose` after the negative offset.             |
| `tgp track --project=-draft --pr` | Offers only `--project-id` because `--project` was used.     |
| `tgp track -- -`                  | Offers nothing after the `--` separator.                     |

Type a dash to see flags. Type `tgp auth` or `tgp track -p`, then a space and Tab.
You should see no suggestions. The script doesn't suggest filenames, tokens, project names,
tags or other account data.

## Upgrade or remove

After upgrading `tgp`, repeat the generation command for your shell and open a new terminal.
You don't need to add another `source` line.

To remove completions, delete the `source` line you added for Bash or Zsh, then delete
the generated file. For Fish, delete only `tgp.fish` from the completions directory.
Open a new terminal to use the updated configuration.
