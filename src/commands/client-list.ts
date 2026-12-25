import { get } from '../api.js';
import { getOutputWorkspaceId, jsonId } from '../json-output.js';
import { DASH, parseOptions, parseOrExit } from '../utils.js';
import type { CommandOption } from '../types.js';

export const clientListUsage = 'tgp client-list [--status active|archived|both] [--name <filter>] [--json]';

export const clientListOptions: CommandOption[] = [
  { long: '--status', value: '<status>', description: 'active, archived, or both (default: active)' },
  { long: '--name', value: '<filter>', description: 'Client name to filter by', text: true },
  { long: '--json', description: 'Print clients as JSON' },
];

type ClientStatus = 'active' | 'archived' | 'both';

interface ClientListItem {
  id: number;
  name: string;
  notes?: string | null;
  wid: number;
  archived: boolean;
  at: string;
}

interface ClientListArgs {
  status: ClientStatus;
  name?: string;
  json: boolean;
}

const USAGE = `Usage: ${clientListUsage}`;

function isClientStatus(value: string): value is ClientStatus {
  return value === 'active' || value === 'archived' || value === 'both';
}

export function parseArgs(args: string[]): ClientListArgs {
  const { values, flags } = parseOptions(args, clientListOptions, USAGE);
  const status = values.get('--status') ?? 'active';
  if (!isClientStatus(status)) {
    throw new Error(USAGE);
  }
  return { status, name: values.get('--name'), json: flags.has('--json') };
}

function filterByStatus(clients: ClientListItem[], status: ClientStatus): ClientListItem[] {
  if (status === 'both') {
    return clients;
  }

  return clients.filter((client) => client.archived === (status === 'archived'));
}

export async function clientList(args: string[] = []) {
  const { status, name, json } = parseOrExit(() => parseArgs(args));
  const wsId = await getOutputWorkspaceId(json);
  const params = new URLSearchParams({ status });

  if (name) {
    params.set('name', name);
  }

  const list = await get<ClientListItem[]>(`/workspaces/${wsId}/clients?${params.toString()}`);
  const clients = filterByStatus(list, status);

  if (json) {
    const rows = clients.map((client) => ({
      id: jsonId(client.id, 'client'),
      name: client.name,
      notes: client.notes?.trim() ? client.notes : null,
      status: client.archived ? 'archived' : 'active',
    }));
    console.log(JSON.stringify({ workspace_id: String(wsId), clients: rows }));
    return;
  }

  if (clients.length === 0) {
    console.log('No clients found');
    return;
  }

  console.log(`\nClients in workspace ${wsId}\n`);
  console.log(`  ${'ID'.padEnd(12)} ${'Name'.padEnd(30)} ${'Notes'.padEnd(20)} Status`);
  console.log(`  ${''.padEnd(12, '─')} ${''.padEnd(30, '─')} ${''.padEnd(20, '─')} ${''.padEnd(8, '─')}`);

  for (const client of clients) {
    const notes = client.notes?.trim() ? client.notes : DASH;
    const statusLabel = client.archived ? 'archived' : 'active';
    const line = `  ${String(client.id).padEnd(12)} ${client.name.slice(0, 30).padEnd(30)} ${notes.slice(0, 20).padEnd(20)} ${statusLabel}`;
    console.log(line);
  }

  console.log();
}
