import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { del } from '../api.js';
import { resolveTagId } from '../tags.js';

export const tagDeleteUsage = 'tgp tag-delete <tag>';

export async function tagDelete(args: string[]) {
  const tagInput = args[0];

  if (!tagInput) {
    console.error(`Usage: ${tagDeleteUsage}`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();
  const tagId = await resolveTagId(wsId, tagInput);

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
