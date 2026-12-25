import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { del } from '../api.js';
import { resolveClientId } from '../clients.js';

export const clientDeleteUsage = 'tgp client-delete <client>';

export async function clientDelete(args: string[]) {
  const clientInput = args[0];

  if (!clientInput) {
    console.error(`Usage: ${clientDeleteUsage}`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();
  const clientId = await resolveClientId(wsId, clientInput);

  try {
    await del(`/workspaces/${wsId}/clients/${clientId}`);
    console.log(`Client ${clientId} deleted.`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Client ${clientId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
