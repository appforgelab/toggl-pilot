# `project-list` — List Projects

Lists active projects in your workspace with IDs, names, clients, and status.
Pass `--all` or `-a` to include archived projects.

## Usage

```bash
tgp project-list
tgp project-list --json
tgp project-list --all
tgp project-list -a
```

## Pagination and project lookups

`project-list` fetches all pages before printing results, in both text and JSON modes.
Each page counts as one API request. If a page fails, the command prints no partial list.

When you use `-p` with [`track`](track.md) or [`entry-edit`](entry-edit.md), the command
checks all pages, including archived projects, because another project can have the same
name. Pass `--project-id` instead of `-p` to skip the lookup.

Use `tgp project-list --all` to find IDs in the [active workspace](workspace-use.md).
For `entry-edit`, use a project from the entry's workspace, which may be different.

## Output

```text
Projects in workspace 21355416

  ID           Name                            Client                Status
  ──────────── ────────────────────────────── ──────────────────── ────────
  1234567890   Dev-Pilot                       —                     active
  1234567891   Client-X                        Acme Corp             active
```

## Output with `--all`

```text
Projects in workspace 21355416

  ID           Name                            Client                Status
  ──────────── ────────────────────────────── ──────────────────── ────────
  1234567890   Dev-Pilot                       —                     active
  1234567891   Client-X                        Acme Corp             active
  1234567892   Old Project                     —                     archived
```

## Columns

| Column | Description                         |
| ------ | ----------------------------------- |
| ID     | Toggl project ID for `--project-id` |
| Name   | Project name                        |
| Client | Client name, or `—` if unassigned   |
| Status | `active` or `archived`              |

## JSON output

`--json` returns full names and string IDs in the same order as the table.
Use `--all` or `-a` to include archived projects. To return **every** active
project ID with a given name, including duplicates:

```bash
tgp project-list --json | jq -r '.projects[] | select(.name == "Dev-Pilot") | .id'
```

Client details come from the project response without extra lookups. An unavailable
ID or name is `null`; both are `null` for unassigned projects. Blank client names
also become `null`.

Example with `--all` (formatted for readability):

```json
{
  "workspace_id": "123456",
  "projects": [
    {
      "id": "1001",
      "name": "Dev-Pilot",
      "client_id": "2001",
      "client_name": "Acme Corp",
      "status": "active"
    },
    {
      "id": "1002",
      "name": "Personal",
      "client_id": null,
      "client_name": null,
      "status": "archived"
    }
  ]
}
```

Empty result: `{"workspace_id":"123456","projects":[]}`.
