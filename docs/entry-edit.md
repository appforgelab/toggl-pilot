# `entry-edit` — Edit a Time Entry

Edit the description, project, tags, start time, or duration of an existing time entry. Preserves the timer
state — running entries stay running, stopped entries stay stopped. When editing duration,
the start time stays fixed and the end time is recomputed. When editing the start time, the
timer state is preserved: a running entry keeps running from the new start, a stopped entry
keeps its end time fixed and recomputes the duration.

## Usage

```bash
tgp entry-edit <entry_id> [-d "New desc"] [-p <name>|--project-id <id>] [-t tag1,tag2] [--dur 1h30m] [--start [H]H:MM]
```

## Examples

```bash
tgp entry-edit 4383745312 -d "Updated description"
tgp entry-edit 4383745312 -p "Dev-Pilot"
tgp entry-edit 4383745312 --project-id 12345
tgp entry-edit 4383745312 -t dev,review
tgp entry-edit 4383745312 --dur 1h30m
tgp entry-edit 4383745312 --start 11:20
tgp entry-edit 4383745312 --start 2026-07-14T11:20:00+07:00
tgp entry-edit 4383745312 -d "Fixed typo" -p "Dev-Pilot" -t dev
tgp entry-edit 4383745312 -d "Fixed typo" --dur 45m
tgp entry-edit 4383745312 --start 11:20 --dur 1h30m
```

## Options

| Flag            | Short | Description                                         |
| --------------- | ----- | --------------------------------------------------- |
| `--description` | `-d`  | New description                                     |
| `--project`     | `-p`  | New project name (case-insensitive)                 |
| `--project-id`  |       | Project ID instead of a name (skips the lookup)     |
| `--tags`        | `-t`  | New tags (replaces existing)                        |
| `--dur`         |       | New duration (e.g. `1h30m`, `2h`, `45m`)            |
| `--start`       |       | New start time (`[H]H:MM` today local, or ISO 8601) |

You must provide at least one option. Find the entry ID using `tgp entry-list`.

## Choosing a project

Use either `-p` / `--project` or `--project-id`, not both. The project must belong
to the entry's workspace, even if a different workspace is active.

- `-p` matches an exact name, ignoring case. Even `-p 123` looks for a project
  named `123`. If no project matches or several match, no edits are applied.
  For multiple matches, retry with one of the listed IDs.
- `--project-id 123` selects ID `123` without listing projects. Use decimal
  digits only, from 1 to 9007199254740991. The entry itself is still fetched.

## Editing the start time

`--start` accepts a bare `[H]H:MM` (interpreted as today in your local timezone; the minute
must be two digits, e.g. `8:20` or `09:07`) or a full ISO 8601 timestamp carrying a timezone
(`Z` or a numeric offset, e.g. `2026-07-14T11:20:00+07:00`). Future start times are rejected.

- **Running entry:** the timer keeps running from the new start time.
- **Stopped entry:** the end time stays fixed and the duration is recomputed. The new start
  must be before the end time.
- **`--start` + `--dur` together (stopped entry):** the end time is set to `start + duration`.

## Output

```text
Updated: Fixed typo [Dev-Pilot] {dev, review} (id: 4383745312)
```
