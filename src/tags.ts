import { get } from './api.js';
import { resolveName } from './resolve-name.js';

interface Tag {
  id: number;
  name: string;
}

export async function resolveTagId(wsId: number, tagInput: string): Promise<string> {
  if (/^\d+$/.test(tagInput)) {
    return tagInput;
  }

  const tags = await get<Tag[]>(`/workspaces/${wsId}/tags`);
  return resolveName('Tag', tagInput, tags);
}
