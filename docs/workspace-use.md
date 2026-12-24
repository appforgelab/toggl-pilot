# `workspace-use` — Set Active Workspace

Sets the active workspace, saved to config so it persists across runs.

## Usage

```bash
tgp workspace-use <workspace_id>
```

Run `tgp workspace-list` to find the workspace ID. Use decimal digits only
(`1` to `9007199254740991`). Leading zeros are accepted and removed when saving.

## Output

```text
Active workspace set to: My Workspace (12345)
```

## Behavior

- Validates the workspace ID against your available workspaces
- Saves `TOGGL_WORKSPACE_ID` to the config file (same file as `tgp auth`)
- Subsequent commands use the saved workspace via `config.getWorkspaceId()`
- The `TOGGL_WORKSPACE_ID` environment variable takes priority even if empty or invalid.
  Unset it to use the saved workspace.
