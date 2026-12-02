import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { del } from '../api.js';

export const clientDeleteUsage = 'tgp client-delete <client_id>';

export async function clientDelete(args: string[]) {
  const clientId = args[0];

  if (args.length !== 1 || !clientId) {
    console.error(`Usage: ${clientDeleteUsage}`);
    process.exit(1);
  }

  if (isNaN(Number(clientId))) {
    console.error(`Invalid client ID: "${clientId}". Must be a number.`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();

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
