import { config } from './config.js';

export function checkJsonId(id: number, kind: string): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error(`Unsafe ${kind} ID in response.`);
}

export function jsonId(id: number, kind: string): string {
  checkJsonId(id, kind);
  return String(id);
}

export async function getOutputWorkspaceId(json: boolean): Promise<number> {
  const id = await config.getWorkspaceId();
  // Check before using the default workspace from /me in a subsequent request.
  if (json) checkJsonId(id, 'workspace');
  return id;
}
