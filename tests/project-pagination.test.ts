import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api-error.js';

vi.mock('../src/api.js', () => ({ get: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock('../src/config.js', () => ({
  config: { getWorkspaceId: vi.fn().mockResolvedValue(123) },
}));

import { del, get, put } from '../src/api.js';
import { projectDelete } from '../src/commands/project-delete.js';
import { projectList } from '../src/commands/project-list.js';
import { projectRestore } from '../src/commands/project-restore.js';
import { resolveProjectId } from '../src/projects.js';

const fullPage = Array.from({ length: 200 }, (_, i) => ({
  id: i + 1,
  name: `Project ${i + 1}`,
  active: true,
}));
const archived = { id: 201, name: 'Archived', active: false };
const mockedGet = vi.mocked(get);

describe('workspace project pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGet.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { args: [], active: 'true', last: { id: 201, name: 'Later', active: true } },
    { args: ['--all'], active: 'both', last: archived },
  ])('lists a partial last page with active=$active', async ({ args, active, last }) => {
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce([last]);

    await projectList(args);

    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Project 200'));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining(last.name));
    expect(mockedGet.mock.calls).toEqual([
      [`/workspaces/123/projects?active=${active}&page=1&per_page=200`],
      [`/workspaces/123/projects?active=${active}&page=2&per_page=200`],
    ]);
  });

  it('restores an archived project by name on a later page', async () => {
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce([archived]);
    vi.mocked(put).mockResolvedValueOnce(archived);

    await projectRestore(['archived']);

    expect(put).toHaveBeenCalledExactlyOnceWith('/workspaces/123/projects/201', { active: true });
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('checks for an empty page after an exact multiple, even with an early match', async () => {
    const secondPage = fullPage.map(({ id }) => ({ id: id + 200, name: `Project ${id + 200}` }));
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce(secondPage).mockResolvedValueOnce([]);

    await expect(resolveProjectId(123, 'Project 1')).resolves.toBe(1);

    expect(mockedGet).toHaveBeenCalledTimes(3);
    expect(mockedGet).toHaveBeenLastCalledWith('/workspaces/123/projects?active=both&page=3&per_page=200');
  });

  it('does not delete when another page contains the same name', async () => {
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce([{ ...archived, name: 'PROJECT 1' }]);

    await expect(projectDelete(['Project 1'])).rejects.toThrow('exit');

    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Multiple projects match'));
    expect(del).not.toHaveBeenCalled();
  });

  it('rejects a repeated page rather than continuing or returning partial results', async () => {
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce(fullPage);

    await expect(resolveProjectId(123, 'Project 1')).rejects.toThrow('repeated project ID');

    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('rejects overlap even on a short last page', async () => {
    mockedGet.mockResolvedValueOnce(fullPage).mockResolvedValueOnce([fullPage[199], archived]);

    await expect(resolveProjectId(123, 'Project 1')).rejects.toThrow('repeated project ID');
  });

  it('does not delete when a later page fails', async () => {
    const error = new ApiError(402, 'Quota exceeded');
    mockedGet.mockResolvedValueOnce(fullPage).mockRejectedValueOnce(error);

    await expect(projectDelete(['Project 1'])).rejects.toThrow('exit');

    expect(console.error).toHaveBeenCalledWith(error.message);
    expect(del).not.toHaveBeenCalled();
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });
});
