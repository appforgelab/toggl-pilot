# `track` — Start a Timer or Log Time

Starts a running timer or logs a completed time entry with project and tags.

## Usage

```bash
tgp track "Description" [-p <name>|--project-id <id>] [-t tag1,tag2] [--at [H]H:MM] [--dur 1h30m] [-d YYYY-MM-DD|yesterday]
```

## Running Timer

Omit `--at` and `--dur` to start a running timer:

```bash
tgp track "Fixing login bug"
tgp track "Code review" -p "Dev-Pilot"
tgp track "Code review" --project-id 12345
tgp track "Sprint planning" -p "Client-X" -t meeting,planning
```

## Log Completed Entry

Provide both `--at` and `--dur` to create a completed entry:

```bash
tgp track "Morning standup" --at 09:00 --dur 30m
tgp track "Code review" -p "Dev-Pilot" --at 10:00 --dur 1h
tgp track "Bug fix" -p "Dev-Pilot" -t dev,bug --at 14:00 --dur 1h30m
```

## Log Entry for a Past Day

Add `--date` (or `-d`) with an ISO date or `yesterday`:

```bash
tgp track "Morning standup" --at 09:00 --dur 30m --date yesterday
tgp track "Bug fix" -p "Dev-Pilot" --at 14:00 --dur 1h --date 2025-06-05
```

`--date` requires both `--at` and `--dur` (you cannot start a running timer in the past).

## Options

| Flag           | Short | Description                                                    |
| -------------- | ----- | -------------------------------------------------------------- |
| `--project`    | `-p`  | Project name (case-insensitive)                                |
| `--project-id` |       | Project ID instead of a name (skips the lookup)                |
| `--tags`       | `-t`  | Comma-separated tag names                                      |
| `--at`         |       | Start time as `[H]H:MM` — requires `--dur`                     |
| `--dur`        |       | Duration (e.g. `30m`, `1h`, `1h30m`) — requires `--at`         |
| `--date`       | `-d`  | Date (`YYYY-MM-DD` or `yesterday`) — requires `--at` + `--dur` |

## Project Lookup

Use either `-p` / `--project` or `--project-id`, not both. The project must belong
to the configured workspace. Use `tgp project-list` to see names and IDs.

- `-p` matches an exact name, ignoring case. Even `-p 123` looks for a project
  named `123`. If no project matches, nothing is logged. If several match,
  retry with one of the listed IDs.
- `--project-id 123` selects ID `123` without listing projects. Use decimal
  digits only, from 1 to 9007199254740991.

## Output

```text
Started: Fixing login bug [Dev-Pilot] {dev, bug} (id: 4383678598)
Logged: Morning standup [Dev-Pilot] (id: 4383678599)
```

## Tags

Tags are created automatically if they don't exist. Use them to categorize work (e.g. `meeting`, `dev`, `review`, `bug`).
