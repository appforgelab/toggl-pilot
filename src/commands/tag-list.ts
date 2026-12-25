import { get } from '../api.js';
import { getOutputWorkspaceId, jsonId } from '../json-output.js';
import type { CommandOption } from '../types.js';
import { parseOptions, parseOrExit } from '../utils.js';

export const tagListUsage = 'tgp tag-list [--json]';

export const tagListOptions: CommandOption[] = [{ long: '--json', description: 'Print tags as JSON' }];

export function parseArgs(args: string[]) {
  const { flags } = parseOptions(args, tagListOptions, `Usage: ${tagListUsage}`);
  return { json: flags.has('--json') };
}

interface Tag {
  id: number;
  name: string;
}

export async function tagList(args: string[] = []) {
  const { json } = parseOrExit(() => parseArgs(args));
  const wsId = await getOutputWorkspaceId(json);
  const list = await get<Tag[]>(`/workspaces/${wsId}/tags`);

  if (json) {
    const tags = list.map(({ id, name }) => ({ id: jsonId(id, 'tag'), name }));
    console.log(JSON.stringify({ workspace_id: String(wsId), tags }));
    return;
  }

  if (list.length === 0) {
    console.log('No tags found. Tags are created automatically when you use them in a time entry.');
    return;
  }

  console.log(`\nTags in workspace ${wsId}\n`);
  console.log(`  ${'ID'.padEnd(12)} Name`);
  console.log(`  ${''.padEnd(12, '─')} ${''.padEnd(20, '─')}`);

  for (const t of list) {
    console.log(`  ${String(t.id).padEnd(12)} ${t.name}`);
  }
  console.log();
}
