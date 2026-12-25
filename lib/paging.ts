/** Rows shown at once on list pages. */
export const PAGE_SIZE = 100;

export interface Page<T> {
  rows: T[];
  /** 1-based, and always a page that exists. */
  page: number;
  pages: number;
  total: number;
}

/** The slice of a list that `?page=` asks for. Anything unusable shows the nearest real page. */
export function paginate<T>(all: T[], asked: string | undefined, size = PAGE_SIZE): Page<T> {
  const pages = Math.max(1, Math.ceil(all.length / size));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(asked)) || 1));
  return { rows: all.slice((page - 1) * size, page * size), page, pages, total: all.length };
}

/** A list's filters as a query string, without the page: changing or exporting the list starts from the top. */
export function filterQuery(q: Record<string, string | undefined>): string {
  return new URLSearchParams(Object.entries(q).filter(([k, v]) => v && k !== 'page') as [string, string][]).toString();
}
