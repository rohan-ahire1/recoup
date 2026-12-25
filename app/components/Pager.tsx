import { PAGE_SIZE, type Page } from '@/lib/paging';
import { ButtonLink } from './ui';

const count = new Intl.NumberFormat('en-US');

/** Previous and next under a long list. Renders nothing when everything fits on one page. */
export function Pager({ page, path, query }: { page: Page<unknown>; path: string; query: string }) {
  if (page.pages === 1) return null;
  const href = (n: number) => {
    const params = new URLSearchParams(query);
    if (n > 1) params.set('page', String(n));
    return params.size ? `${path}?${params}` : path;
  };
  const first = (page.page - 1) * PAGE_SIZE + 1;
  return (
    <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <p className="num text-sm text-muted">
        {count.format(first)}–{count.format(first + page.rows.length - 1)} of {count.format(page.total)}
      </p>
      <div className="flex gap-2">
        {page.page > 1 && <ButtonLink href={href(page.page - 1)} variant="outline" icon="arrowLeft">Previous</ButtonLink>}
        {page.page < page.pages && <ButtonLink href={href(page.page + 1)} variant="outline">Next</ButtonLink>}
      </div>
    </nav>
  );
}
