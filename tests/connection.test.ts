import { describe, expect, it } from 'vitest';
import { isConnectionError, saveProblem } from '../lib/connection';

describe('connection errors', () => {
  it('are recognised in every browser, and when a proxy answers for the app', () => {
    for (const message of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'network error'])
      expect(isConnectionError(new TypeError(message))).toBe(true);
    expect(isConnectionError(new Error('An unexpected response was received from the server.'))).toBe(true);
  });

  it('are not confused with failures on our side', () => {
    expect(isConnectionError(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false);
    expect(isConnectionError(new Error('An error occurred in the Server Components render.'))).toBe(false);
    expect(isConnectionError('Failed to fetch')).toBe(false);
  });

  it('never claim that a dropped save did or did not go through', () => {
    expect(saveProblem(new TypeError('Failed to fetch'))).toContain('may not be saved');
    expect(saveProblem(new Error('boom'))).toContain('didn’t save');
  });
});
