import { describe, it, expect } from 'vitest';

import { parseArgs } from '../src/commands/client-list.js';

const usage = 'Usage: tgp client-list [--status active|archived|both] [--name <filter>] [--json]';

describe('client-list parseArgs', () => {
  it('defaults to active clients', () => {
    expect(parseArgs([])).toEqual({ json: false, status: 'active' });
  });

  it('accepts active status', () => {
    expect(parseArgs(['--status', 'active'])).toEqual({ json: false, status: 'active' });
  });

  it('accepts archived status', () => {
    expect(parseArgs(['--status', 'archived'])).toEqual({ json: false, status: 'archived' });
  });

  it('accepts both status', () => {
    expect(parseArgs(['--status', 'both'])).toEqual({ json: false, status: 'both' });
  });

  it('accepts a name filter', () => {
    expect(parseArgs(['--name', 'Acme'])).toEqual({ json: false, status: 'active', name: 'Acme' });
  });

  it('accepts status and name in either order', () => {
    expect(parseArgs(['--status', 'both', '--name', 'Acme'])).toEqual({
      json: false,
      status: 'both',
      name: 'Acme',
    });
    expect(parseArgs(['--name', 'Acme', '--status', 'archived'])).toEqual({
      json: false,
      status: 'archived',
      name: 'Acme',
    });
  });

  it('reports a missing status value', () => {
    expect(() => parseArgs(['--status'])).toThrow('Missing value for --status.');
  });

  it('throws usage when status is invalid', () => {
    expect(() => parseArgs(['--status', 'deleted'])).toThrow(usage);
  });

  it('reports a missing name value', () => {
    expect(() => parseArgs(['--name'])).toThrow('Missing value for --name.');
  });

  it('rejects unknown flags with the valid ones', () => {
    expect(() => parseArgs(['--all'])).toThrow('Unknown flag: --all. Valid flags: --status, --name, --json');
  });

  it('throws usage on positional arguments', () => {
    expect(() => parseArgs(['Acme'])).toThrow(usage);
  });

  it('rejects a repeated option', () => {
    expect(() => parseArgs(['--name', 'Acme', '--name', 'Beta'])).toThrow('--name was given more than once.');
  });

  it('treats a flag in the value position as a missing value', () => {
    expect(() => parseArgs(['--name', '--status'])).toThrow('Missing value for --name.');
  });
});
