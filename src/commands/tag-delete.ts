import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { del } from '../api.js';

export const tagDeleteUsage = 'tgp tag-delete <tag_id>';

export async function tagDelete(args: string[]) {
  const tagId = args[0];

  if (args.length !== 1 || !tagId) {
    console.error(`Usage: ${tagDeleteUsage}`);
    process.exit(1);
  }

  if (isNaN(Number(tagId))) {
    console.error(`Invalid tag ID: "${tagId}". Must be a number.`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();

  try {
    await del(`/workspaces/${wsId}/tags/${tagId}`);
    console.log(`Tag ${tagId} deleted.`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Tag ${tagId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
