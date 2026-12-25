# `tag-rename` — Rename a Tag

Renames an existing tag in your workspace.

## Usage

```bash
tgp tag-rename <tag> "New Name"
```

## Output

```text
Tag 1234567890 renamed to "New Name"
```

## Arguments

| Argument     | Description              |
| ------------ | ------------------------ |
| `tag`        | Tag ID or exact tag name |
| `"New Name"` | New name for the tag     |

Names are matched case-insensitively and cost one extra API request.
Digits alone always mean an ID, even in quotes. For a tag with an all-digit
name, use its ID from `tgp tag-list`.

## Examples

```bash
tgp tag-rename "Code Review" "Review"
# Or by ID:
tgp tag-rename 1234567890 "Review"
```

## Errors

- `Tag "<name>" not found.` — no tag has that exact name
- `Multiple tags match "<name>". Use the numeric tag ID:` — choose an ID
  from the matches shown
- `Tag <id> not found.` — the tag does not exist in the workspace
