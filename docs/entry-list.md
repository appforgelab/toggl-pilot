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
