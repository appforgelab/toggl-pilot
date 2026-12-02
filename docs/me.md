# `me` — Auth Check

Verifies your API token and shows your Toggl user info.

```bash
tgp me
```

**Output:**

```text
Authenticated as: Your Name (you@example.com)
Default workspace: 12345678
```

**Errors:**

- `No config found. Run: tgp auth <api-token>` — run `tgp auth <api-token>` or
  set `TOGGL_API_TOKEN` in your environment (see
  [Configuration](distributed-config.md))
- `Toggl API 403` — token is invalid or revoked
