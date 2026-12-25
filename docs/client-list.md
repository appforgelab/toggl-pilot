# `client-list` — List Clients

Lists clients in your workspace with IDs, names, notes, and status.

## Usage

```bash
tgp client-list
tgp client-list --json
tgp client-list --status active
tgp client-list --status archived
tgp client-list --status both
tgp client-list --name Acme
```

## Options

| Option                            | Description                                  |
| --------------------------------- | -------------------------------------------- |
| `--status active\|archived\|both` | Filter by client status. Defaults to active. |
| `--name <filter>`                 | Case-insensitive client name filter.         |
| `--json`                          | Print clients as JSON.                       |

## Output

```text
Clients in workspace 21355416

  ID           Name                           Notes                Status
  ──────────── ────────────────────────────── ──────────────────── ────────
  123456789    Acme Corp                      Main client          active
  123456790    Beta Inc                       —                    active
```

## Columns

| Column | Description                   |
| ------ | ----------------------------- |
| ID     | Toggl client ID               |
| Name   | Client name                   |
| Notes  | Client notes, or `—` if blank |
| Status | `active` or `archived`        |

## JSON output

Combine `--json` with the same filters as the table. For example:

```bash
tgp client-list --json --status both --name Acme
```

Each client has a string ID, full name and status (`active` or `archived`). Notes
are returned in full, including whitespace and line breaks. Missing, empty and
whitespace-only notes become `null`.

Example (formatted for readability):

```json
{
  "workspace_id": "123456",
  "clients": [
    { "id": "2001", "name": "Acme Corp", "notes": "Monthly maintenance agreement", "status": "active" },
    { "id": "2002", "name": "Acme Labs", "notes": null, "status": "archived" }
  ]
}
```

Empty result: `{"workspace_id":"123456","clients":[]}`.
