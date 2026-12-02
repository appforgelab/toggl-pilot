import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';

export const clientRenameUsage = 'tgp client-rename <client_id> "New Name"';

interface Client {
  id: number;
  name: string;
}

export async function clientRename(args: string[]) {
  const clientId = args[0];
  const newName = args[1];

  if (args.length !== 2 || !clientId || !newName) {
    console.error(`Usage: ${clientRenameUsage}`);
    process.exit(1);
  }

  if (isNaN(Number(clientId))) {
    console.error(`Invalid client ID: "${clientId}". Must be a number.`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();

  try {
    const updated = await put<Client>(`/workspaces/${wsId}/clients/${clientId}`, {
      name: newName,
    });
    console.log(`Client ${updated.id} renamed to "${updated.name}"`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Client ${clientId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
