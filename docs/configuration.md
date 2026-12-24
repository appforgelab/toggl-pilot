# Configuration

`tgp` reads its settings from environment variables and a per-user config file,
so it works the same whether installed globally (`npm i -g toggl-pilot`), run
with `npx`, or run from a clone.

## Precedence

1. **Environment variables** (`TOGGL_API_TOKEN`, `TOGGL_WORKSPACE_ID`)
   — for CI/CD, scripting, `~/.zshrc`
2. **Config file** — for interactive daily use, dotenv format

## Paths

Resolved by `src/paths.ts` — no external dependencies.

|                 | Config                     | Cache                       |
| --------------- | -------------------------- | --------------------------- |
| **macOS/Linux** | `~/.config/tgp/config.env` | `~/.cache/tgp/`             |
| **Windows**     | `%APPDATA%\tgp\config.env` | `%LOCALAPPDATA%\tgp\Cache\` |

## Config File

Example (`~/.config/tgp/config.env`):

```env
TOGGL_API_TOKEN=your_token_here
TOGGL_WORKSPACE_ID=123456
```

`TOGGL_WORKSPACE_ID` is optional. Use decimal digits only, from `1` to
`9007199254740991`. Leading zeros are allowed.

Commands that need the active workspace use your default workspace only when
the setting is absent from both sources. An empty or invalid environment
variable blocks the saved setting. Fix or unset it in your environment;
[`tgp workspace-use`](workspace-use.md) only updates the config file.
If the saved setting is invalid, correct it with `tgp workspace-use` or remove
it to use the default.

## Setup

```text
$ npm i -g toggl-pilot
$ tgp me
No config found. Run: tgp auth <api-token>
Or set TOGGL_API_TOKEN in your environment.
Get your token at https://track.toggl.com/profile

$ tgp auth my_api_token_here
Config saved to ~/.config/tgp/config.env
Authenticated as Your Name (you@example.com)

$ tgp me
Authenticated as: Your Name (you@example.com)
Default workspace: 123456
```

## Implementation

- `src/paths.ts`: cross-platform config and cache directory resolution
- `src/config.ts`: checks env vars first, then falls back to the config file,
  which it parses itself (no `dotenv` dependency)
- `src/commands/auth.ts`: validates the token via the API (`getWithToken`) and
  saves it to the config file
- `src/api.ts`: `getWithToken()` makes API calls with an explicit token, which
  `auth` needs before a config exists

## Notes

- The config file is plain text — avoid storing anything beyond the API token
  and workspace ID
- The config file is created with mode `0o600`, and `tgp auth` warns if its
  permissions are broader (suggesting `chmod 600` on macOS/Linux)
