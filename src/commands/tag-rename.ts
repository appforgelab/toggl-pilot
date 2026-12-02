import { isApiStatus } from '../api-error.js';
import { config } from '../config.js';
import { put } from '../api.js';

export const tagRenameUsage = 'tgp tag-rename <tag_id> "New Name"';

interface Tag {
  id: number;
  name: string;
}

export async function tagRename(args: string[]) {
  const tagId = args[0];
  const newName = args[1];

  if (args.length !== 2 || !tagId || !newName) {
    console.error(`Usage: ${tagRenameUsage}`);
    process.exit(1);
  }

  if (isNaN(Number(tagId))) {
    console.error(`Invalid tag ID: "${tagId}". Must be a number.`);
    process.exit(1);
  }

  const wsId = await config.getWorkspaceId();

  try {
    const updated = await put<Tag>(`/workspaces/${wsId}/tags/${tagId}`, {
      name: newName,
    });
    console.log(`Tag ${updated.id} renamed to "${updated.name}"`);
  } catch (e) {
    if (isApiStatus(e, 404)) {
      console.error(`Tag ${tagId} not found.`);
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}
