import { get } from './api.js';
import { resolveName } from './resolve-name.js';

interface Client {
  id: number;
  name: string;
  archived: boolean;
}

export async function resolveClientId(wsId: number, clientInput: string): Promise<string> {
  if (/^\d+$/.test(clientInput)) {
    return clientInput;
  }

  const clients = await get<Client[]>(`/workspaces/${wsId}/clients?status=active`);
  return resolveName(
    'Client',
    clientInput,
    clients.filter((client) => client.archived === false)
  );
}
