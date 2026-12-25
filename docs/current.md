# `current` — Show the Running Timer

Check your running timer without stopping it. Unlike [`entry-list`](entry-list.md),
`current` works even if the timer started on a previous day or in a different
[workspace](workspace-use.md). It makes one read-only request and doesn't need an
active workspace.

## Usage

```bash
tgp current
tgp current --json
```

## Output

For a timer started at 14:30, checked at 15:55 local time:

```text
Running:   Implement JSON output
Project:   Unknown project (#1001)
Tags:      dev, feature
Started:   14:30
Elapsed:   1h25m
ID:        4383745312
```

If the timer started on another local date, `Started` includes the date (for example,
`2026-12-24 23:30`). Elapsed time counts from the start, not from midnight.

Toggl can return a project ID without a name. In that case, `current` shows
`Unknown project (#1001)` with the actual ID instead of making a second request.
If Toggl supplies the name, you'll see it instead. An unassigned project and an empty
tag list each show `—`. An empty description shows `(no description)`.

When idle, the command prints this line to stdout and exits 0:

```text
No running timer.
```

## JSON output

Print the running entry ID, or nothing when idle:

```bash
tgp current --json | jq -r '.entry.id // empty'
```

The command writes one compact object to stdout (formatted here for readability).
`workspace_id` belongs to the running timer. The entry has the same fields as an
[`entry-list --json` entry](entry-list.md#json-output).

```json
{
  "workspace_id": "123456",
  "timezone": "Asia/Bangkok",
  "entry": {
    "id": "4383745312",
    "description": "Implement JSON output",
    "project_id": "1001",
    "project_name": null,
    "tags": ["dev", "feature"],
    "start": "2026-12-25T14:30:00+07:00",
    "stop": null,
    "duration_seconds": 5100,
    "running": true
  }
}
```

`start` uses the local UTC offset at the start instant. `duration_seconds` is the
whole elapsed time in seconds, never less than zero. A missing project name is
`null` with the ID retained. An unassigned project has both fields set to `null`.
Missing descriptions and tags become `""` and `[]`.

When idle, the command still exits 0:

```json
{
  "workspace_id": null,
  "timezone": "Asia/Bangkok",
  "entry": null
}
```

IDs are decimal strings. Errors, including unsafe numeric IDs, leave stdout empty,
write a diagnostic to stderr and exit 1.
