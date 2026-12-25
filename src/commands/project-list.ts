import { config } from '../config.js';
import { getWorkspaceProjects } from '../projects.js';
import { DASH, parseOptions, parseOrExit } from '../utils.js';
import type { CommandOption } from '../types.js';

export const projectListUsage = 'tgp project-list [--all|-a]';

export const projectListOptions: CommandOption[] = [
  { short: '-a', long: '--all', description: 'Include archived projects' },
];

export function parseArgs(args: string[]): { includeArchived: boolean } {
  return {
    includeArchived: parseOptions(args, projectListOptions, `Usage: ${projectListUsage}`).flags.has('--all'),
  };
}

export async function projectList(args: string[] = []) {
  const { includeArchived } = parseOrExit(() => parseArgs(args));
  const wsId = await config.getWorkspaceId();
  const list = await getWorkspaceProjects(wsId, includeArchived ? 'both' : 'true');
  const projects = includeArchived ? list : list.filter((p) => p.active);

  if (projects.length === 0) {
    console.log('No projects found');
    return;
  }

  console.log(`\nProjects in workspace ${wsId}\n`);
  console.log(`  ${'ID'.padEnd(12)} ${'Name'.padEnd(30)} ${'Client'.padEnd(20)} Status`);
  console.log(`  ${''.padEnd(12, '─')} ${''.padEnd(30, '─')} ${''.padEnd(20, '─')} ${''.padEnd(8, '─')}`);

  for (const p of projects) {
    const status = p.active ? 'active' : 'archived';
    const client = p.client_name ?? DASH;
    const line = `  ${String(p.id).padEnd(12)} ${p.name.slice(0, 30).padEnd(30)} ${client.slice(0, 20).padEnd(20)} ${status}`;
    console.log(line);
  }
  console.log();
}
