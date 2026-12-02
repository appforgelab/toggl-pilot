import { afterEach } from 'vitest';

// Commands signal failure with `process.exitCode = 1`; reset it so one test's
// failure path can't leak into the next test's assertions (or vitest's own exit).
afterEach(() => {
  process.exitCode = undefined;
});
