import { get } from '../api.js';
import { parseWorkspaceId, setConfigVar } from '../config.js';
import { parseOrExit } from '../utils.js';

export const workspaceUseUsage = 'tgp workspace-use <workspace_id>';

interface Workspace {
  id: number;
  name: string;
}

export async function workspaceUse(args: string[]) {
  const raw = args[0];
  if (args.length !== 1 || !raw) {
    console.error(`Usage: ${workspaceUseUsage}`);
    process.exit(1);
  }

  const id = parseOrExit(() => parseWorkspaceId(raw));

  const list = await get<Workspace[]>('/me/workspaces');
  const workspace = list.find((w) => w.id === id);
  if (!workspace) {
    console.error(`Workspace ${id} not found. Run 'tgp workspace-list' to see available workspaces.`);
    process.exit(1);
  }

  setConfigVar('TOGGL_WORKSPACE_ID', String(workspace.id));
  console.log(`Active workspace set to: ${workspace.name} (${workspace.id})`);
}
