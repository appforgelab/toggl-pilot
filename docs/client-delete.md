# `client-delete` — Delete a Client

Deletes a client from your workspace.

## Usage

```bash
tgp client-delete <client>
```

## Output

```text
Client 123456789 deleted.
```

## Arguments

| Argument | Description                           |
| -------- | ------------------------------------- |
| `client` | Client ID or exact active client name |

Names are matched case-insensitively and cost one extra API request.
Digits alone always mean an ID, even in quotes. For archived clients or
clients with all-digit names, use the ID from `tgp client-list --status both`.

## Examples

```bash
tgp client-delete "Acme Corp"
# Or by ID:
tgp client-delete 123456789
```

## Errors

- `Client "<name>" not found.` — no active client has that exact name
- `Multiple clients match "<name>". Use the numeric client ID:` — choose an ID
  from the matches shown
- `Client <id> not found.` — the client does not exist in the workspace
