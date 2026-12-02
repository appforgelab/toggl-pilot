import { describe, it, expect } from 'vitest';
import { ApiError, isApiStatus } from '../src/api-error.js';

describe('ApiError', () => {
  it('keeps the historical message format', () => {
    const e = new ApiError(402, 'quota exceeded');
    expect(e.message).toBe('Toggl API 402: quota exceeded');
    expect(e.status).toBe(402);
    expect(e.body).toBe('quota exceeded');
    expect(e).toBeInstanceOf(Error);
  });
});

describe('isApiStatus', () => {
  it('matches only the status, never digits in the body', () => {
    const e = new ApiError(402, 'resets in 1400 seconds, request 9f404c7b');
    expect(isApiStatus(e, 400, 404)).toBe(false);
    expect(isApiStatus(e, 402)).toBe(true);
  });

  it('rejects plain errors even when the message looks like an API error', () => {
    expect(isApiStatus(new Error('Toggl API 404: Not Found'), 404)).toBe(false);
    expect(isApiStatus('Toggl API 404', 404)).toBe(false);
  });
});
