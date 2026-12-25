import { get } from '../api.js';
import { jsonId } from '../json-output.js';
import type { CommandOption } from '../types.js';
import { parseOptions, parseOrExit } from '../utils.js';

export const workspaceListUsage = 'tgp workspace-list [--json]';

export const workspaceListOptions: CommandOption[] = [
  { long: '--json', description: 'Print workspaces as JSON' },
];

export function parseArgs(args: string[]) {
  const { flags } = parseOptions(args, workspaceListOptions, `Usage: ${workspaceListUsage}`);
  return { json: flags.has('--json') };
}

interface Workspace {
  id: number;
  name: string;
}

export async function workspaceList(args: string[] = []) {
  const { json } = parseOrExit(() => parseArgs(args));
  const list = await get<Workspace[]>('/me/workspaces');

  if (json) {
    const workspaces = list.map(({ id, name }) => ({ id: jsonId(id, 'workspace'), name }));
    console.log(JSON.stringify({ workspaces }));
    return;
  }

  if (list.length === 0) {
    console.log('No workspaces found');
    return;
  }

  console.log(`  ${'ID'.padEnd(12)} Name`);
  console.log(`  ${''.padEnd(12, '─')} ${''.padEnd(20, '─')}`);

  for (const workspace of list) {
    console.log(`  ${String(workspace.id).padEnd(12)} ${workspace.name}`);
  }
}
