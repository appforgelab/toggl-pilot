import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';
import { resolveTagId } from '../tags.js';

export const tagRenameUsage = 'tgp tag-rename <tag> "New Name"';

interface Tag {
  name: string;
}

export async function tagRename(args: string[]) {
  const tagInput = args[0];
  const newName = args[1];

  if (!tagInput || !newName) {
    console.error(`Usage: ${tagRenameUsage}`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();
  const tagId = await resolveTagId(wsId, tagInput);

  try {
    const updated = await put<Tag>(`/workspaces/${wsId}/tags/${tagId}`, {
      name: newName,
    });
    console.log(`Tag ${tagId} renamed to "${updated.name}"`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Tag ${tagId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
