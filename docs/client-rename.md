# `client-rename` — Rename a Client

Renames an existing client in your workspace.

## Usage

```bash
tgp client-rename <client> "New Name"
```

## Output

```text
Client 123456789 renamed to "New Name"
```

## Arguments

| Argument     | Description                           |
| ------------ | ------------------------------------- |
| `client`     | Client ID or exact active client name |
| `"New Name"` | New name for the client               |

Names are matched case-insensitively and cost one extra API request.
Digits alone always mean an ID, even in quotes. For archived clients or
clients with all-digit names, use the ID from `tgp client-list --status both`.

## Examples

```bash
tgp client-rename "Acme Corp" "Acme Inc"
# Or by ID:
tgp client-rename 123456789 "Acme Inc"
```

## Errors

- `Client "<name>" not found.` — no active client has that exact name
- `Multiple clients match "<name>". Use the numeric client ID:` — choose an ID
  from the matches shown
- `Client <id> not found.` — the client does not exist in the workspace
