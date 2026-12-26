# toggl-pilot

[![npm version](https://img.shields.io/npm/v/toggl-pilot.svg)](https://www.npmjs.com/package/toggl-pilot)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub](https://img.shields.io/badge/GitHub-toggl--pilot-blue?logo=github)](https://github.com/appforgelab/toggl-pilot)

Unofficial CLI for [Toggl Track](https://toggl.com/) time management, using the [Toggl Track API v9](https://developers.track.toggl.com/docs/).

Track your time from the terminal — start/stop timers, log entries, list projects and tags, edit and delete entries.

## Install

```bash
npm install -g toggl-pilot
```

## Quick Start

```bash
tgp auth <your-api-token>
tgp me
tgp track "Working on feature" -p "My Project"
tgp current
tgp stop
tgp entry-list
```

Get your API token from your [Toggl Profile](https://track.toggl.com/profile) (scroll to API Token section).

Running `tgp auth` saves your token so you don't need to pass it every time.
You can also set the `TOGGL_API_TOKEN` environment variable, which takes
priority over the saved config.

Run `tgp --help` (or just `tgp`) to see all available commands, and
`tgp <command> --help` (or `tgp help <command>`) for a command's usage, options,
and examples.

For Tab completion in Bash, Zsh or Fish, [generate and load a completion script](docs/shell-completion.md).
Try `tgp pro` followed by Tab for commands, or `tgp week -` followed by Tab for flags.

Arguments that start with `-` are treated as flags. To pass a value that starts
with `-`, either put `--` before it, which ends the options
(`tgp tag-create -- -wip`, `tgp track -p Dev -- -wip`), or attach it to a long
option with `=` (`tgp entry-edit 123 --description=-draft`). Day and week
offsets take negative numbers directly (`tgp entry-list -d -2`, `tgp week -w -1`).
`-h` and `--help` always show help.

## JSON output and scripting

Use `--json` to get structured data from [current](docs/current.md#json-output),
[entry-list](docs/entry-list.md#json-output),
[week](docs/week.md#json-output), [project-list](docs/project-list.md#json-output),
[client-list](docs/client-list.md#json-output), [tag-list](docs/tag-list.md#json-output)
or [workspace-list](docs/workspace-list.md#json-output). These examples use `jq`:

```bash
# Print the running entry ID, or nothing when idle
tgp current --json | jq -r '.entry.id // empty'

# Show today's total in decimal hours
tgp entry-list --json | jq '.total_seconds / 3600'

# Rank last week's projects by time spent, longest first
tgp week -w -1 --json | jq '.projects | sort_by(-.duration_seconds)'
```

Success writes one compact JSON object to stdout. IDs are decimal strings and durations
are in seconds. Empty lists use `[]`. When no timer is running, `current` returns `"entry": null`.
Errors, including unsafe numeric IDs, leave stdout empty, write a diagnostic to stderr
and exit 1.

## Commands

### General

| Command                  | Description                | Docs                                                 |
| ------------------------ | -------------------------- | ---------------------------------------------------- |
| `tgp auth <token>`       | Save API token             | [docs/configuration.md](docs/configuration.md)       |
| `tgp version`            | Show CLI version           |                                                      |
| `tgp completion <shell>` | Generate shell completions | [docs/shell-completion.md](docs/shell-completion.md) |
| `tgp me`                 | Verify authentication      | [docs/me.md](docs/me.md)                             |
| `tgp workspace-list`     | List workspaces            | [docs/workspace-list.md](docs/workspace-list.md)     |
| `tgp workspace-use`      | Set active workspace       | [docs/workspace-use.md](docs/workspace-use.md)       |

### Entries

For `track` and `entry-edit`, choose `-p` / `--project` for a name or `--project-id`
for an ID. For example, `-p 123` looks up the project named `123`, while
`--project-id 123` uses ID `123` without a project lookup.

| Command                                 | Description                 | Docs                                         |
| --------------------------------------- | --------------------------- | -------------------------------------------- |
| `tgp entry-list`                        | List time entries for a day | [docs/entry-list.md](docs/entry-list.md)     |
| `tgp track "Desc" -p "Project" -t tags` | Start a timer or log time   | [docs/track.md](docs/track.md)               |
| `tgp current`                           | Show the running timer      | [docs/current.md](docs/current.md)           |
| `tgp stop`                              | Stop running timer          | [docs/stop.md](docs/stop.md)                 |
| `tgp resume [<id>]`                     | Resume a stopped timer      | [docs/resume.md](docs/resume.md)             |
| `tgp entry-edit <id> -d/-p/-t/--dur`    | Edit a time entry           | [docs/entry-edit.md](docs/entry-edit.md)     |
| `tgp week`                              | Weekly summary by project   | [docs/week.md](docs/week.md)                 |
| `tgp entry-delete <id>`                 | Delete a time entry         | [docs/entry-delete.md](docs/entry-delete.md) |

Use [`tgp current`](docs/current.md) to check a timer even if it started yesterday or in
another workspace. It shows the full elapsed time and uses `Unknown project (#1001)` if
Toggl returns only a project ID. When idle, it prints `No running timer.` and exits 0.

### Clients

`<client>` accepts an active client name (case-insensitive) or a numeric ID.

| Command                                 | Description            | Docs                                           |
| --------------------------------------- | ---------------------- | ---------------------------------------------- |
| `tgp client-list`                       | List workspace clients | [docs/client-list.md](docs/client-list.md)     |
| `tgp client-add "Name" [--notes "x"]`   | Create a client        | [docs/client-add.md](docs/client-add.md)       |
| `tgp client-delete <client>`            | Delete a client        | [docs/client-delete.md](docs/client-delete.md) |
| `tgp client-rename <client> "New Name"` | Rename a client        | [docs/client-rename.md](docs/client-rename.md) |

### Projects

[`tgp project-list`](docs/project-list.md#pagination-and-project-lookups) fetches all
pages automatically, with one API request per page. Use `--all` to include archived projects.

| Command                               | Description             | Docs                                               |
| ------------------------------------- | ----------------------- | -------------------------------------------------- |
| `tgp project-list`                    | List workspace projects | [docs/project-list.md](docs/project-list.md)       |
| `tgp project-create`                  | Create a project        | [docs/project-create.md](docs/project-create.md)   |
| `tgp project-edit <project>`          | Edit a project          | [docs/project-edit.md](docs/project-edit.md)       |
| `tgp project-rename <project> <name>` | Rename a project        | [docs/project-rename.md](docs/project-rename.md)   |
| `tgp project-delete <project>`        | Delete a project        | [docs/project-delete.md](docs/project-delete.md)   |
| `tgp project-archive <project>`       | Archive a project       | [docs/project-archive.md](docs/project-archive.md) |
| `tgp project-restore <project>`       | Restore a project       | [docs/project-restore.md](docs/project-restore.md) |

### Tags

`<tag>` accepts a tag name (case-insensitive) or a numeric ID.

| Command                           | Description  | Docs                                     |
| --------------------------------- | ------------ | ---------------------------------------- |
| `tgp tag-list`                    | List tags    | [docs/tag-list.md](docs/tag-list.md)     |
| `tgp tag-create "Tag Name"`       | Create a tag | [docs/tag-create.md](docs/tag-create.md) |
| `tgp tag-rename <tag> "New Name"` | Rename a tag | [docs/tag-rename.md](docs/tag-rename.md) |
| `tgp tag-delete <tag>`            | Delete a tag | [docs/tag-delete.md](docs/tag-delete.md) |

## Configuration

Run `tgp auth <token>` to save your API token to
`~/.config/tgp/config.env` (macOS/Linux) or
`%APPDATA%\tgp\config.env` (Windows).

You can also set environment variables, which take priority over the config
file:

| Variable             | Required | Description                        |
| -------------------- | -------- | ---------------------------------- |
| `TOGGL_API_TOKEN`    | Yes      | Your Toggl Track API token         |
| `TOGGL_WORKSPACE_ID` | No       | Defaults to your primary workspace |

See [docs/configuration.md](docs/configuration.md) for details.

## License

[MIT](LICENSE) · Created by [Stefano Locati](https://www.linkedin.com/in/stivlo/) · [Contributors](https://github.com/appforgelab/toggl-pilot/graphs/contributors)
