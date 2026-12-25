import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';
import { resolveClientId } from '../clients.js';

export const clientRenameUsage = 'tgp client-rename <client> "New Name"';

interface Client {
  name: string;
}

export async function clientRename(args: string[]) {
  const clientInput = args[0];
  const newName = args[1];

  if (!clientInput || !newName) {
    console.error(`Usage: ${clientRenameUsage}`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();
  const clientId = await resolveClientId(wsId, clientInput);

  try {
    const updated = await put<Client>(`/workspaces/${wsId}/clients/${clientId}`, {
      name: newName,
    });
    console.log(`Client ${clientId} renamed to "${updated.name}"`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Client ${clientId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
