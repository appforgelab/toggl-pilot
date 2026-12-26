# `week` — Weekly Summary

Shows project totals for the [active workspace](workspace-use.md) only, for any week (Monday–Sunday).
Defaults to the current week.

## Usage

```bash
tgp week                     # current week
tgp week --week -1           # last week
tgp week --week -3           # 3 weeks ago
tgp week --date 2026-04-01   # week containing Apr 1
tgp week -d yesterday        # week containing yesterday
tgp week --date -2           # week containing the date two days ago
tgp week --verbose           # current week with daily breakdown
tgp week -v --week -1        # last week with daily breakdown
tgp week --json              # machine-readable report
```

### Flags

| Flag        | Shorthand | Description                                                                               |
| ----------- | --------- | ----------------------------------------------------------------------------------------- |
| `--week N`  | `-w N`    | Relative week offset (0 = current, -1 = last, 2 = two weeks ahead)                        |
| `--date D`  | `-d D`    | Week containing ISO date `D`, `yesterday`, or integer day offset (negative past, 0 today) |
| `--verbose` | `-v`      | Show a per-day breakdown matrix for each project                                          |
| `--json`    |           | Print a JSON report with all seven days, with or without `-v`                             |

`--date` and `--week` are mutually exclusive. `--verbose` can be combined with either.
Positive `--date` offsets select future local calendar dates, matching the signed-offset
behavior of `--week`.

## Output

Both examples show the same week. The total includes 2h30m without a project.
In verbose mode, that time also appears in a separate row (`—`).

### Compact mode (default)

```text
Week 19 (May 05 – May 11)

Project Alpha  12h30m
Project Beta    8h15m
─────────────────────
Total          23h15m
```

### Verbose mode (`--verbose` / `-v`)

```text
Week 19 (May 05 – May 11)

                 Mon    Tue    Wed    Thu    Fri    Sat    Sun   Total
Project Alpha  2h30m  3h00m  1h00m  2h00m  4h00m      -      -  12h30m
Project Beta   1h15m  2h00m  3h00m      -  2h00m      -      -   8h15m
—                  -  1h00m      -  1h30m      -      -      -   2h30m
──────────────────────────────────────────────────────────────────────
Daily Total    3h45m  6h00m  4h00m  3h30m  6h00m      -      -  23h15m
```

## Text output details

- Weeks run Monday through Sunday
- Displays ISO week number and date range
- Running timers are included with a live-calculated duration
- Projects with the same name in the report show their IDs, e.g. `Shared (#11)` and `Shared (#22)`
- If no name is available, the project still has its own row, e.g. `Unknown project (#99)`
- Entries without a project are excluded from per-project totals but included in the grand total
- In verbose mode, entries without a project appear as `—` and are sorted last
- Column widths are calculated dynamically based on the widest value in each column

## JSON output

`--json` follows the [daily report conventions](entry-list.md#json-output). It always includes
all seven local dates per project and for the workspace, even without `-v`. The bounds are inclusive.
`week` and `year` are the ISO week number and ISO week-year, which can differ from the calendar
year at New Year. Time counts toward the entry's local start day.

```bash
tgp week -w -1 --json | jq '.projects | sort_by(-.duration_seconds)'
```

Example (formatted for readability):

```json
{
  "workspace_id": "123456",
  "timezone": "Asia/Bangkok",
  "week": 52,
  "year": 2026,
  "start_date": "2026-12-21",
  "end_date": "2026-12-27",
  "projects": [
    {
      "project_id": "1001",
      "project_name": "Dev-Pilot",
      "duration_seconds": 9000,
      "daily_seconds": {
        "2026-12-21": 3600,
        "2026-12-22": 0,
        "2026-12-23": 0,
        "2026-12-24": 0,
        "2026-12-25": 5400,
        "2026-12-26": 0,
        "2026-12-27": 0
      }
    }
  ],
  "daily_seconds": {
    "2026-12-21": 3600,
    "2026-12-22": 0,
    "2026-12-23": 0,
    "2026-12-24": 0,
    "2026-12-25": 5400,
    "2026-12-26": 0,
    "2026-12-27": 0
  },
  "total_seconds": 9000
}
```

Empty week:

```json
{
  "workspace_id": "123456",
  "timezone": "Asia/Bangkok",
  "week": 51,
  "year": 2026,
  "start_date": "2026-12-14",
  "end_date": "2026-12-20",
  "projects": [],
  "daily_seconds": {
    "2026-12-14": 0,
    "2026-12-15": 0,
    "2026-12-16": 0,
    "2026-12-17": 0,
    "2026-12-18": 0,
    "2026-12-19": 0,
    "2026-12-20": 0
  },
  "total_seconds": 0
}
```
