'use client';

import Link from 'next/link';
import { isConnectionError } from '@/lib/connection';
import { buttonClass } from './components/ui';

/** Shown when a page or button fails unexpectedly. Errors on our side are logged and alerted on the server. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const offline = isConnectionError(error);
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center px-4 py-16">
      <h1 className="display text-title font-bold">{offline ? 'Can’t reach Recoup' : 'Something went wrong'}</h1>
      <p className="mt-2 text-muted">
        {offline
          ? 'Your connection dropped, so your last change may not have gone through. Check your internet, then try again.'
          : 'That didn’t work on our side. If you were saving something, it may not have gone through. Try again, and if it keeps happening, let us know.'}
      </p>
      {error.digest && <p className="mt-2 text-sm text-faint">Reference: {error.digest}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className={buttonClass('primary')}>
          Try again
        </button>
        <Link href="/" className={buttonClass('ghost')}>
          Go home
        </Link>
      </div>
    </div>
  );
}
