/**
 * True when a request never got a usable answer: offline, dropped halfway, or something in between
 * replied for the app. Browsers each word a failed fetch differently; the last one is Next's own.
 */
export function isConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.message.startsWith('An unexpected response was received from the server')) return true;
  return err instanceof TypeError && /^(Failed to fetch|Load failed|NetworkError when attempting|network error)/i.test(err.message);
}

/** What to tell someone whose form didn't save. A dropped answer can hide a save that worked, so it doesn't promise either way. */
export function saveProblem(err: unknown): string {
  return isConnectionError(err)
    ? 'We couldn’t reach Recoup, so this may not be saved. What you typed is still here. Check your connection and try again.'
    : 'That didn’t save. What you typed is still here, so please try again.';
}
