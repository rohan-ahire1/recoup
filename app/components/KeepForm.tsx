'use client';

import { unstable_rethrow } from 'next/navigation';
import { createContext, useContext, useState, useTransition } from 'react';
import { requestFormReset } from 'react-dom';
import { saveProblem } from '@/lib/connection';

const Problem = createContext<string | null>(null);

/**
 * Says why the form around it didn't save. Goes next to the save button, so it's in view when it appears.
 * Anything inside it (a "Saved" note) shows while there is no problem.
 */
export function SaveProblem({ children }: { children?: React.ReactNode }) {
  const problem = useContext(Problem);
  return problem ? <p role="alert" className="text-sm font-semibold text-rust">{problem}</p> : children;
}

/**
 * A form for things people type. When saving fails, a plain `<form action>` swaps the whole page for
 * the error screen and the text goes with it; this one stays put and says what happened in <SaveProblem>.
 */
export function KeepForm({
  action,
  onSaved,
  className,
  children,
}: {
  action: (form: FormData) => Promise<void>;
  onSaved?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      action={action} // still works before the page's JavaScript has loaded
      className={className}
      onSubmit={(e) => {
        // Handled here because React clears a form whenever its action finishes, even one that caught an error.
        e.preventDefault();
        if (pending) return;
        const form = e.currentTarget;
        const data = new FormData(form);
        setProblem(null);
        startTransition(async () => {
          try {
            await action(data);
          } catch (err) {
            unstable_rethrow(err); // redirects travel as errors
            startTransition(() => setProblem(saveProblem(err)));
            return;
          }
          startTransition(() => {
            requestFormReset(form);
            onSaved?.();
          });
        });
      }}
    >
      <Problem value={problem}>{children}</Problem>
    </form>
  );
}
