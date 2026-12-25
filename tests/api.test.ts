import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api-error.js';
import { del, get, getWithToken, post, put } from '../src/api.js';
import { config } from '../src/config.js';

vi.mock('../src/config.js', () => ({
  config: {
    get apiToken() {
      return 'configured-test-token';
    },
  },
}));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

function sentRequest(method: string, path: string, token = config.apiToken): Request {
  expect(fetchMock.mock.calls.length).toBe(1);
  const request = new Request(...fetchMock.mock.calls[0]);
  expect(request.url).toBe(`https://api.track.toggl.com/api/v9${path}`);
  expect(request.method).toBe(method);
  expect(request.headers.get('content-type')).toBe('application/json');

  // Compare as a boolean so a failed assertion never prints the credentials.
  const expected = `Basic ${Buffer.from(`${token}:api_token`).toString('base64')}`;
  expect(request.headers.get('authorization') === expected, 'Incorrect Basic authorization').toBe(true);
  return request;
}

describe('API requests', () => {
  it('sends a configured GET with the query intact and returns parsed JSON', async () => {
    const path = '/workspaces/123/clients?status=active&name=Acme+%26+Sons';
    const clients = [{ id: 42, name: 'Acme & Sons' }];
    fetchMock.mockResolvedValueOnce(Response.json(clients));

    await expect(get(path)).resolves.toEqual(clients);
    expect(sentRequest('GET', path).body).toBeNull();
  });

  it('authenticates with the supplied token without reading a configured token', async () => {
    const readToken = vi.spyOn(config, 'apiToken', 'get');
    const token = 'explicit-test-token';
    fetchMock.mockResolvedValueOnce(Response.json({ id: 42 }));

    await expect(getWithToken('/me', token)).resolves.toEqual({ id: 42 });
    expect(readToken).not.toHaveBeenCalled();
    expect(sentRequest('GET', '/me', token).body).toBeNull();
  });

  it.each([
    ['POST', post, '/workspaces/123/time_entries', 201],
    ['PUT', put, '/workspaces/123/time_entries/42', 200],
  ] as const)('sends a configured %s with a JSON body', async (method, send, path, status) => {
    const body = { description: 'Review "draft"', project_id: null, tags: ['dev'] };
    fetchMock.mockResolvedValueOnce(Response.json({ id: 42 }, { status }));

    await expect(send(path, body)).resolves.toEqual({ id: 42 });
    expect(await sentRequest(method, path).text()).toBe(JSON.stringify(body));
  });

  it('sends a bodyless configured DELETE and returns undefined for 204', async () => {
    const path = '/workspaces/123/time_entries/42';
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(del(path)).resolves.toBeUndefined();
    expect(sentRequest('DELETE', path).body).toBeNull();
  });
});

describe('API responses', () => {
  it('preserves a JSON null for a missing running timer', async () => {
    fetchMock.mockResolvedValueOnce(Response.json(null));
    await expect(get('/me/time_entries/current')).resolves.toBeNull();
  });

  it('returns undefined for an empty successful response', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    await expect(get('/me')).resolves.toBeUndefined();
  });

  it('propagates malformed JSON as a syntax error', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not JSON'));
    await expect(get('/me')).rejects.toBeInstanceOf(SyntaxError);
  });

  it('propagates a rejected fetch unchanged', async () => {
    const failure = new TypeError('fetch failed');
    fetchMock.mockRejectedValueOnce(failure);
    await expect(get('/me')).rejects.toBe(failure);
  });

  it.each([
    [402, 'quota exceeded'],
    [404, '{"error":"not found"}'],
  ] as const)('preserves HTTP %i and the raw error body in ApiError', async (status, body) => {
    fetchMock.mockResolvedValueOnce(new Response(body, { status }));

    const result = get('/me/time_entries/42');
    await expect(result).rejects.toBeInstanceOf(ApiError);
    await expect(result).rejects.toMatchObject({ status, body });
  });

  it('retains the HTTP status when the error body cannot be read', async () => {
    const response = new Response(null, { status: 503 });
    vi.spyOn(response, 'text').mockRejectedValueOnce(new Error('stream failed'));
    fetchMock.mockResolvedValueOnce(response);

    const result = get('/me');
    await expect(result).rejects.toBeInstanceOf(ApiError);
    await expect(result).rejects.toMatchObject({ status: 503, body: '' });
  });
});
