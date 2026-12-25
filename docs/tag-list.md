# `tag-list` — List Tags

Lists all tags in your workspace.

## Usage

```bash
tgp tag-list
tgp tag-list --json
```

## Output

```text
Tags in workspace 21355416

  ID           Name
  ──────────── ────────────────────
  123456       dev
  123457       meeting
  123458       review
```

Tags are created automatically when you use them with `tgp track -t tagname`. There's no need to create them separately.

## JSON output

`--json` returns the active workspace ID and each tag's ID and full name. IDs are
strings. Example (formatted for readability):

```json
{
  "workspace_id": "123456",
  "tags": [
    { "id": "3001", "name": "dev" },
    { "id": "3002", "name": "review" }
  ]
}
```

Empty result: `{"workspace_id":"123456","tags":[]}`.
