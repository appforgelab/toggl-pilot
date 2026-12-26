# `entry-list` — List Time Entries

Lists a day's time entries and project totals for the [active workspace](workspace-use.md) only.

## Usage

```bash
tgp entry-list                        # today
tgp entry-list -d yesterday           # yesterday
tgp entry-list -d -2                  # two days ago
tgp entry-list --date 3               # three days from today
tgp entry-list -d 2026-04-29          # specific date
tgp entry-list --date 2026-04-29      # long form
tgp entry-list --json                 # machine-readable report
```

`--date` (or `-d`) accepts an ISO date, `yesterday`, or an integer day offset from
today. Negative offsets select past dates, `0` selects today, and positive offsets
select future dates. Relative values use the local calendar date, so they remain
correct across daylight-saving and month or year boundaries.

## Output

```text
Time entries for 2026-04-29

  ID           Time         Dur.    Description            Tags            Project
  1234567890   09:00-10:30  1h30m   Dev: API client        {dev}           Dev-Pilot
  1234567891   10:30-11:00  0h30m   Code review            {dev}           Dev-Pilot
  1234567892   13:00-...    1h45m   Bug fixing             {dev}           Client-X  ● running

─── Totals ─────────────────────────────────────────────
  Dev-Pilot    2h00m
  Client-X     1h45m
  Total        3h45m
```

## Columns

| Column      | Description                                   |
| ----------- | --------------------------------------------- |
| ID          | Toggl time entry ID (use with `entry-delete`) |
| Time        | Start and stop times (`...` if still running) |
| Dur.        | Duration of the entry                         |
| Description | Entry description                             |
| Tags        | Comma-separated tags in curly braces, or `—`  |
| Project     | Project name, or `—` if unassigned            |

Projects with the same name in the report show their IDs, for example `Shared (#11)` and `Shared (#22)`.
If no name is available, `Unknown project (#99)` still gets its own subtotal. Unassigned entries count
toward the grand total only.

## Running Entries

Running time entries show `...` as the stop time, a live-calculated duration, and a `● running` indicator.
Use [`tgp current`](current.md) to find a timer that started on another day or in another workspace.

## JSON output

Use `--json` to get one compact JSON object on stdout. For example, list entries without a project:

```bash
tgp entry-list --json | jq '.entries[] | select(.project_id == null)'
```

Entries are ordered by start time. The full duration counts toward the local day the entry
started, even if it runs past midnight. A timer started yesterday won't appear in today's report.
Timestamps include the local UTC offset at each instant. Running entries have `running: true`,
`stop: null` and whole elapsed seconds measured at one instant for the report. Stopped entries
use the recorded duration. Descriptions are never truncated; missing descriptions and tags
become `""` and `[]`.

Both this command and [week](week.md#json-output) use these conventions:

- IDs are decimal strings. An unsafe numeric ID fails the report rather than returning a rounded ID.
- Projects appear in order of first entry. Use IDs, not names, to distinguish same-name projects.
  An unknown name is `null` with the ID retained. Unassigned time has both fields `null` and
  its own subtotal, so all project durations add up to `total_seconds`.
- Dates are local to the IANA `timezone` shown. All durations are in seconds.
- Success exits 0, including for empty reports. Errors exit 1 with a diagnostic on stderr and no stdout.

Example (formatted for readability):

```json
{
  "workspace_id": "123456",
  "timezone": "Asia/Bangkok",
  "date": "2026-12-25",
  "entries": [
    {
      "id": "4383745312",
      "description": "Code review",
      "project_id": "1001",
      "project_name": "Dev-Pilot",
      "tags": ["dev", "review"],
      "start": "2026-12-25T09:00:00+07:00",
      "stop": "2026-12-25T10:30:00+07:00",
      "duration_seconds": 5400,
      "running": false
    }
  ],
  "projects": [{ "project_id": "1001", "project_name": "Dev-Pilot", "duration_seconds": 5400 }],
  "total_seconds": 5400
}
```

Empty day:

```json
{
  "workspace_id": "123456",
  "timezone": "Asia/Bangkok",
  "date": "2026-12-24",
  "entries": [],
  "projects": [],
  "total_seconds": 0
}
```
