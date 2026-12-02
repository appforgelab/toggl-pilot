/** A non-2xx response from the Toggl API. The message keeps the historical `Toggl API <status>: <body>` form. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string
  ) {
    super(`Toggl API ${status}: ${body}`);
    this.name = 'ApiError';
  }
}

/** True when `e` is an API error with one of the given HTTP statuses. */
export function isApiStatus(e: unknown, ...statuses: number[]): boolean {
  return e instanceof ApiError && statuses.includes(e.status);
}
