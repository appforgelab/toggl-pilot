# `tag-delete` — Delete a Tag

Deletes a tag from your workspace.

## Usage

```bash
tgp tag-delete <tag>
```

## Output

```text
Tag 1234567890 deleted.
```

## Arguments

| Argument | Description              |
| -------- | ------------------------ |
| `tag`    | Tag ID or exact tag name |

Names are matched case-insensitively and cost one extra API request.
Digits alone always mean an ID, even in quotes. For a tag with an all-digit
name, use its ID from `tgp tag-list`.

## Examples

```bash
tgp tag-delete "Code Review"
# Or by ID:
tgp tag-delete 1234567890
```

## Errors

- `Tag "<name>" not found.` — no tag has that exact name
- `Multiple tags match "<name>". Use the numeric tag ID:` — choose an ID
  from the matches shown
- `Tag <id> not found.` — the tag does not exist in the workspace
